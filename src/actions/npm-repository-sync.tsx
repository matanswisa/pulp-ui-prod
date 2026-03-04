import { msg, t } from '@lingui/core/macro';
import { Button, Modal } from '@patternfly/react-core';
import { useEffect, useState } from 'react';
import { NpmRepositoryAPI } from 'src/api';
import { Spinner } from 'src/components';
import {
  getNpmRepositoryRemotes,
  handleHttpError,
  parsePulpIDFromURL,
  taskAlert,
} from 'src/utilities';
import { Action } from './action';

interface SyncModalProps {
  closeAction: () => void;
  name: string;
  remotesCount: number;
  syncAction: () => Promise<void>;
}

interface SyncRepositoryTarget {
  name: string;
  pulp_href: string;
  remote?: string | null;
  pulp_labels?: Record<string, string>;
}

const SyncModal = ({
  closeAction,
  syncAction,
  name,
  remotesCount,
}: SyncModalProps) => {
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setPending(false);
  }, [name]);

  if (!name) {
    return null;
  }

  return (
    <Modal
      actions={[
        <Button
          key='sync'
          onClick={() => {
            setPending(true);
            syncAction()
              .then(closeAction)
              .finally(() => setPending(false));
          }}
          variant='primary'
          isDisabled={pending}
        >
          {t`Sync`}
          {pending && <Spinner size='sm' />}
        </Button>,
        <Button key='close' onClick={closeAction} variant='link'>
          {t`Close`}
        </Button>,
      ]}
      isOpen
      onClose={closeAction}
      title={t`Sync repository "${name}"`}
      variant='small'
    >
      {remotesCount > 1
        ? t`Sync will run once per configured remote and combine all packages into this repository.`
        : t`Sync will pull package metadata and content from the remote configured on this repository.`}
    </Modal>
  );
};

export const npmRepositorySyncAction = Action({
  title: msg`Sync`,
  modal: ({ addAlert, query, setState, state }) =>
    state.syncModalOpen ? (
      <SyncModal
        closeAction={() => setState({ syncModalOpen: null })}
        syncAction={() =>
          syncRepository(state.syncModalOpen, { addAlert, query })
        }
        name={state.syncModalOpen.name}
        remotesCount={getNpmRepositoryRemotes(state.syncModalOpen).length}
      />
    ) : null,
  onClick: ({ name, pulp_href, remote, pulp_labels }, { setState }) =>
    setState({ syncModalOpen: { name, pulp_href, remote, pulp_labels } }),
  disabled: ({ remote, pulp_labels, last_sync_task }) => {
    if (!getNpmRepositoryRemotes({ remote, pulp_labels }).length) {
      return t`There are no remotes associated with this repository.`;
    }

    if (
      last_sync_task &&
      ['running', 'waiting'].includes(last_sync_task.state)
    ) {
      return t`Sync task is already queued.`;
    }

    return null;
  },
});

function syncRepository(
  { name, pulp_href, remote, pulp_labels }: SyncRepositoryTarget,
  { addAlert, query },
) {
  const pulpId = parsePulpIDFromURL(pulp_href);
  const selectedRemotes = getNpmRepositoryRemotes({ remote, pulp_labels });

  const syncRemotes =
    selectedRemotes.length > 0 ? selectedRemotes : [undefined];

  return Promise.all(
    syncRemotes.map((remoteHref) =>
      NpmRepositoryAPI.sync(
        pulpId,
        remoteHref ? { remote: remoteHref } : {},
      ).then(({ data }) => {
        addAlert(taskAlert(data.task, t`Sync started for repository "${name}".`));
      }),
    ),
  )
    .then(() => {
      query();
    })
    .catch(
      handleHttpError(
        t`Failed to sync repository "${name}"`,
        () => null,
        addAlert,
      ),
    );
}
