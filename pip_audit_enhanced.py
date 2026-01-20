#!/usr/bin/env python3
"""
Run pip‑audit against a requirements.txt and enrich the resulting markdown
report with severity and CVE/OSV links using the OSV API.

This script performs the following steps:

1. Invokes pip‑audit with the given flags to generate a Markdown report.  The
   flags mirror environment variables supported by pip‑audit.  By default, it
   uses the OSV vulnerability service, outputs Markdown, includes
   vulnerability descriptions, disables the progress spinner and writes the
   report to ``./vuln-tests/report.md``.  You can override the location by
   setting the ``OUTPUT_PATH`` environment variable before running.

2. Parses the generated Markdown report and extracts the advisory IDs from
   the vulnerability table.  pip‑audit emits a simple table with columns for
   name, version, ID, fix versions and description.  The ID column contains
   identifiers such as ``GHSA-…`` or ``PYSEC-…``.

3. For each advisory ID, queries the OSV API (``https://api.osv.dev/v1/vulns/<id>``)
   to obtain additional metadata.  Specifically, it tries to extract:

   - The CVSS severity score (if available).  The OSV schema stores this in
     the ``severity`` list.  If multiple severities are present, the script
     selects the first entry.  If no severity exists, it checks the
     ``database_specific.severity`` field as a fallback.  When nothing is
     available, ``N/A`` is used.

   - An alias starting with ``CVE-``.  If the ``aliases`` list in the OSV
     record contains one or more CVE identifiers, the first such alias is
     used.  Otherwise this field is empty.

   - A link to the OSV vulnerability page (``https://osv.dev/vulnerability/<id>``),
     which provides a human‑readable summary and references.

4. Writes a new Markdown report alongside the original.  The enriched report
   includes additional columns for ``Severity`` and ``Reference`` (a link to
   the OSV page or CVE).  Rows are sorted in the same order as the original
   table.

Usage:
    python pip_audit_enhanced.py

Environment variables:
    REQUIREMENTS_FILE  Path to requirements.txt (default: 'requirements.txt')
    OUTPUT_PATH        Directory where the pip‑audit report will be written
                       (default: './vuln-tests/report.md').  The enriched
                       report will be created at the same location with
                       suffix '_enriched.md'.

This script assumes that ``pip-audit`` is installed and available on the
``PATH``.  It must be executed in an environment with internet access for
querying the OSV API.
"""

import os
import re
import subprocess
import sys
from pathlib import Path
from typing import Dict, List, Optional

try:
    import json
    import requests
except ImportError:
    print("The 'requests' library is required. Please install it via 'pip install requests'.")
    sys.exit(1)


def run_pip_audit(requirements: Path, output_path: Path) -> None:
    """Execute pip‑audit to produce a markdown report at the given path."""
    # Construct the command using explicit flags.  Environment variables can
    # override these if pip‑audit reads them, but passing flags ensures
    # predictable behaviour.
    cmd = [
        "pip-audit",
        "-r",
        str(requirements),
        "--format",
        "markdown",
        "--vulnerability-service",
        "osv",
        "--desc",
        "on",
        "--progress-spinner",
        "off",
        "--output",
        str(output_path),
    ]
    try:
        # Allow non-zero exit codes: pip-audit returns 1 when it finds
        # vulnerabilities. We still want to proceed in that case.
        # Remove PIP_AUDIT_OUTPUT from the environment to ensure our --output
        # argument takes effect. Other pip-audit environment variables are
        # left untouched.
        env = os.environ.copy()
        env.pop("PIP_AUDIT_OUTPUT", None)
        # Execute pip-audit with the modified environment
        result = subprocess.run(cmd, check=False, env=env)
        # If pip-audit returns an exit code greater than 1, treat it as an error.
        if result.returncode not in (0, 1):
            raise subprocess.CalledProcessError(result.returncode, cmd)
    except FileNotFoundError:
        print(
            "Error: pip-audit was not found. Make sure it is installed and on your PATH.",
            file=sys.stderr,
        )
        sys.exit(1)
    except subprocess.CalledProcessError as e:
        print(f"pip-audit execution failed with exit code {e.returncode}", file=sys.stderr)
        sys.exit(e.returncode)


def parse_report(markdown_path: Path) -> List[Dict[str, str]]:
    """
    Parse a pip‑audit Markdown report and return a list of vulnerability rows.

    Each returned dictionary contains the keys:

    ``package`` – the package name
    ``version`` – the installed version reported by pip‑audit
    ``id`` – the advisory identifier (GHSA, PYSEC, CVE)

    This function attempts to handle both pipe‑delimited tables and
    whitespace‑separated tables.  If the report format is unrecognised, it
    falls back to a regex search for advisory IDs without associating them
    with package names or versions.
    """
    try:
        content = markdown_path.read_text(encoding="utf-8")
    except FileNotFoundError:
        return []
    rows: List[Dict[str, str]] = []
    lines = content.splitlines()
    # Track whether we have found at least one table row to avoid adding
    # duplicate regex fallback entries
    found_table_row = False
    for line in lines:
        stripped = line.strip()
        # Skip blank lines and separators
        if not stripped or stripped.startswith("| ---") or stripped.startswith("Name"):
            continue
        if "|" in stripped:
            # Pipe‑delimited row
            parts = [c.strip() for c in stripped.split("|") if c.strip()]
            # Expect at least Name, Version, ID
            if len(parts) >= 3:
                pkg, ver, adv = parts[0], parts[1], parts[2]
                if adv.upper().startswith(("GHSA-", "PYSEC-", "CVE-")):
                    rows.append({"package": pkg, "version": ver, "id": adv})
                    found_table_row = True
        else:
            # Whitespace‑separated row: split on two or more spaces or tabs
            # This avoids splitting package names that contain single spaces
            tokens = re.split(r"\s{2,}|\t+", stripped)
            if len(tokens) >= 3:
                pkg, ver, adv = tokens[0], tokens[1], tokens[2]
                if adv.upper().startswith(("GHSA-", "PYSEC-", "CVE-")):
                    rows.append({"package": pkg, "version": ver, "id": adv})
                    found_table_row = True
    # Fallback: if we didn't parse any table rows, still extract IDs without
    # package/version information
    if not rows:
        pattern = r"(?i)(?:GHSA|PYSEC|CVE)-[A-Za-z0-9_.-]+"
        for match in re.findall(pattern, content):
            rows.append({"package": "Unknown", "version": "?", "id": match})
    return rows

def parse_requirements(requirements_path: Path) -> Dict[str, str]:
    """Parse requirements.txt and return a mapping of package names to versions."""
    mapping: Dict[str, str] = {}
    if not requirements_path.exists():
        return mapping
    for line in requirements_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        # Expect format name==version or name>=version etc.  Split on known separators
        for sep in ["==", ">=", "<=", ">", "<", "~="]:
            if sep in line:
                name, version = line.split(sep, 1)
                mapping[name.strip().lower()] = version.strip()
                break
    return mapping


def fetch_osv_metadata(advisory_id: str) -> Dict[str, Optional[str]]:
    """Query the OSV API for a given advisory ID and extract severity and CVE alias."""
    url = f"https://api.osv.dev/v1/vulns/{advisory_id}"
    try:
        response = requests.get(url, timeout=10)
        response.raise_for_status()
    except requests.RequestException:
        return {
            "severity": None,
            "cve": None,
            "osv_url": f"https://osv.dev/vulnerability/{advisory_id}",
            "package": None,
            "fixed_versions": None,
            "summary": None,
        }
    data = response.json()
    # Extract and normalise severity.  OSV returns a list of severity
    # entries, each with a ``type`` and ``score``.  For CVSS v3 or v4
    # vectors, convert the vector into a numeric base score and qualitative
    # rating (e.g. "7.5 (High)").  Otherwise fall back to the raw
    # ``score`` string or database-specific severity like "MODERATE".
    sev: Optional[str] = None
    severity_list = data.get("severity", [])
    # Helper to compute CVSS v3 base score from a vector string
    def _cvss_v3_score(vector: str) -> Optional[float]:
        import math
        # Accept vectors like "CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:H/I:N/A:N"
        # Remove the leading prefix if present
        if vector.upper().startswith("CVSS:"):
            parts = vector.split("/", 1)
            if len(parts) == 2:
                vector = parts[1]
        metrics = {}
        for token in vector.split('/'):
            if ':' in token:
                k, v = token.split(':', 1)
                metrics[k] = v
        # Required metrics for CVSS v3
        AV = metrics.get('AV')
        AC = metrics.get('AC')
        PR = metrics.get('PR')
        UI = metrics.get('UI')
        S = metrics.get('S')
        C = metrics.get('C')
        I = metrics.get('I')
        A_impact = metrics.get('A')  # Availability
        if not all([AV, AC, PR, UI, S, C, I, A_impact]):
            return None
        # Numeric mappings for CVSS v3.1
        av_map = {'N': 0.85, 'A': 0.62, 'L': 0.55, 'P': 0.2}
        ac_map = {'L': 0.77, 'H': 0.44}
        ui_map = {'N': 0.85, 'R': 0.62}
        cia_map = {'N': 0.0, 'L': 0.22, 'H': 0.56}
        # Privilege Required depends on scope
        pr_map_u = {'N': 0.85, 'L': 0.62, 'H': 0.27}
        pr_map_c = {'N': 0.85, 'L': 0.68, 'H': 0.5}
        try:
            av = av_map[AV]
            ac_val = ac_map[AC]
            pr = pr_map_c[PR] if S == 'C' else pr_map_u[PR]
            ui_val = ui_map[UI]
            c_val = cia_map[C]
            i_val = cia_map[I]
            a_val = cia_map[A_impact]
        except KeyError:
            return None
        # Compute impact
        impact_sub = 1 - ((1 - c_val) * (1 - i_val) * (1 - a_val))
        if S == 'U':
            impact = 6.42 * impact_sub
        else:
            impact = 7.52 * (impact_sub - 0.029) - 3.25 * pow((impact_sub - 0.02), 15)
        # Exploitability
        exploitability = 8.22 * av * ac_val * pr * ui_val
        # Base score before rounding
        if impact <= 0:
            base = 0.0
        else:
            if S == 'U':
                base = impact + exploitability
            else:
                base = 1.08 * (impact + exploitability)
        base = min(base, 10.0)
        # Round up to one decimal
        return math.ceil(base * 10) / 10

    def _qualitative_rating(score: float) -> str:
        if score < 0.1:
            return "None"
        elif score < 4.0:
            return "Low"
        elif score < 7.0:
            return "Medium"
        elif score < 9.0:
            return "High"
        else:
            return "Critical"
    # Attempt to compute severity from the first CVSS entry
    for entry in severity_list:
        vtype = (entry.get("type") or "").upper()
        score_str = entry.get("score")
        if not score_str:
            continue
        # Handle plain numeric score (e.g. "7.5")
        try:
            numeric = float(score_str)
            sev = f"{numeric} ({_qualitative_rating(numeric)})"
            break
        except ValueError:
            pass
        # Handle CVSS vectors for v3.x or v4
        if vtype.startswith("CVSS") or score_str.upper().startswith("CVSS:"):
            numeric = _cvss_v3_score(score_str)
            if numeric is not None:
                sev = f"{numeric} ({_qualitative_rating(numeric)})"
                break
    if not sev:
        # Fallback to database_specific.severity (GitHub uses strings like 'MODERATE', 'HIGH')
        db_specific = data.get("database_specific", {})
        sev_db = db_specific.get("severity")
        if isinstance(sev_db, str):
            sev = sev_db.capitalize()
    # Extract CVE alias
    cve = None
    aliases = data.get("aliases", [])
    for alias in aliases:
        if alias.upper().startswith("CVE-"):
            cve = alias
            break
    # Extract package name and fixed versions from affected section
    package = None
    fixed_versions = None
    affected = data.get("affected", [])
    if isinstance(affected, list) and affected:
        pkg_info = affected[0].get("package", {})
        package = pkg_info.get("name")
        # Determine fixed versions by looking at ranges events
        ranges = affected[0].get("ranges", [])
        for r in ranges:
            events = r.get("events", [])
            for event in events:
                if "fixed" in event:
                    fixed_versions = event["fixed"]
                    break
            if fixed_versions:
                break
    # Extract a short summary; OSV may include 'summary' or 'details'.
    summary = data.get("summary") or data.get("details")
    if summary:
        # Limit summary to first line to avoid extremely long cells
        summary = summary.strip().split("\n")[0]
    return {
        "severity": sev,
        "cve": cve,
        "osv_url": f"https://osv.dev/vulnerability/{advisory_id}",
        "package": package,
        "fixed_versions": fixed_versions,
        "summary": summary,
    }


def enrich_markdown(original_path: Path, enriched_path: Path, vulnerabilities: List[Dict[str, str]]) -> None:
    """Create an enriched markdown report with severity and reference links."""
    raise NotImplementedError("enrich_markdown is not used in the updated flow")


def generate_enriched_report(enriched_path: Path, vuln_rows: List[Dict[str, str]], requirements_map: Dict[str, str]) -> None:
    """
    Create an enriched Markdown report using parsed vulnerability rows and requirement info.

    ``vuln_rows`` should be a list of dictionaries with keys ``package``, ``version`` and
    ``id`` extracted from the pip‑audit report.  For each entry, the script
    queries OSV to obtain additional metadata such as severity, fixed version and
    reference URLs.  The resulting table includes:

    * Package – name of the vulnerable package
    * Installed Version – the version reported by pip‑audit (falls back to the
      version from the requirements map if missing)
    * Advisory ID – the vulnerability identifier (GHSA, PYSEC, CVE), linking to
      the OSV page for convenience
    * Severity – numeric base score and qualitative rating if available
    * Fixed Version – the version where the vulnerability is fixed, if known
    * Reference – a link to an authoritative source (preferably an NVD page for
      CVEs, otherwise the OSV entry)
    * Summary – a short description of the vulnerability
    """
    enriched_rows: List[Dict[str, str]] = []

    # Attempt to compute which top‑level requirements depend on each vulnerable
    # package.  This uses pkg_resources to inspect installed distributions.  If
    # pkg_resources is not available or packages are not installed, the
    # dependency information will be omitted.
    dependers_map: Dict[str, List[str]] = {}
    try:
        import pkg_resources  # type: ignore

        # Build a mapping of distribution key to its direct dependency names
        dep_map: Dict[str, List[str]] = {}
        for dist in pkg_resources.working_set:
            dep_map[dist.key] = [req.name.lower() for req in dist.requires()]

        top_level = [pkg.lower() for pkg in requirements_map.keys()]

        def depends_on(pkg: str, target: str, visited: set[str]) -> bool:
            if pkg in visited:
                return False
            visited.add(pkg)
            for dep in dep_map.get(pkg, []):
                if dep == target or depends_on(dep, target, visited):
                    return True
            return False

        for row in vuln_rows:
            vuln_pkg = row.get("package", "").lower()
            if vuln_pkg:
                dependers: List[str] = []
                for top in top_level:
                    if depends_on(top, vuln_pkg, set()):
                        dependers.append(top)
                dependers_map[vuln_pkg] = dependers
    except Exception:
        # Leave dependers_map empty if dependency resolution fails
        dependers_map = {}
    for row in vuln_rows:
        adv_id = row.get("id")
        pkg_from_report = row.get("package", "Unknown")
        ver_from_report = row.get("version", "?")
        meta = fetch_osv_metadata(adv_id)
        # Determine package name: prefer the one from pip‑audit report, fall back to OSV
        package = pkg_from_report or (meta.get("package") or "Unknown")
        # Determine installed version: prefer the one from pip‑audit report; if it's
        # missing or unknown, look up the version in the requirements map (case‑insensitive)
        installed_version = ver_from_report if ver_from_report not in (None, "", "?") else requirements_map.get(package.lower(), "?")
        # Severity string from metadata (e.g. "7.5 (High)")
        severity = meta.get("severity") or "N/A"
        fixed_version = meta.get("fixed_versions") or "N/A"
        # Build reference: if a CVE is present, link to NVD; otherwise link to OSV
        cve = meta.get("cve")
        osv_url = meta.get("osv_url")
        if cve:
            ref_text = cve
            ref_url = f"https://nvd.nist.gov/vuln/detail/{cve}"
        else:
            # Use the advisory ID as link text if no CVE
            ref_text = adv_id
            ref_url = osv_url
        # Build row dictionary
        required_by = ", ".join(sorted(dependers_map.get(package.lower(), []))) if dependers_map else ""
        enriched_rows.append(
            {
                "package": package,
                "version": installed_version,
                "id": adv_id,
                "severity": severity,
                "fixed": fixed_version,
                "ref_text": ref_text,
                "ref_url": ref_url,
                "summary": meta.get("summary") or "",
                "required_by": required_by,
            }
        )
    # Write the enriched report with an additional "Required By" column if available
    with enriched_path.open("w", encoding="utf-8") as out:
        out.write("| Package | Installed Version | Advisory ID | Severity | Fixed Version | Reference | Required By | Summary |\n")
        out.write("| --- | --- | --- | --- | --- | --- | --- | --- |\n")
        for row in enriched_rows:
            id_link = f"[{row['id']}]({row['ref_url']})"
            ref_link = f"[{row['ref_text']}]({row['ref_url']})"
            out.write(
                f"| {row['package']} | {row['version']} | {id_link} | {row['severity']} | {row['fixed']} | {ref_link} | {row['required_by']} | {row['summary']} |\n"
            )


def main() -> None:
    requirements_path = Path(os.getenv("REQUIREMENTS_FILE", "requirements.txt"))
    # Determine the base output path.  If the PIP_AUDIT_OUTPUT environment
    # variable is set, use it as the base; otherwise fall back to OUTPUT_PATH
    # or the default ./vuln-tests/report.md.  When the path refers to a
    # directory, append 'report.md'.
    base_output = os.getenv("PIP_AUDIT_OUTPUT") or os.getenv("OUTPUT_PATH") or "./vuln-tests/report.md"
    base_output_path = Path(base_output)
    if base_output_path.is_dir() or (base_output_path.suffix == "" and not base_output_path.name.count(".")):
        # If it's a directory or lacks a suffix, treat it as a directory
        output_report = base_output_path / "report.md"
    else:
        output_report = base_output_path
    # Ensure the output directory exists
    output_report.parent.mkdir(parents=True, exist_ok=True)
    # Run pip‑audit to generate the report
    run_pip_audit(requirements_path, output_report)
    # Parse the advisories from the report
    if not output_report.exists():
        print(f"Report file {output_report} does not exist; pip-audit may have failed.")
        return
    vuln_rows = parse_report(output_report)
    if not vuln_rows:
        print(
            "No vulnerabilities were found or the report format could not be parsed; nothing to enrich."
        )
        return
    # Parse the requirements file to get installed versions
    req_map = parse_requirements(requirements_path)
    # Create enriched report
    enriched_path = output_report.with_name(output_report.stem + "_enriched.md")
    generate_enriched_report(enriched_path, vuln_rows, req_map)
    print(f"Enriched report written to {enriched_path}")


if __name__ == "__main__":
    main()