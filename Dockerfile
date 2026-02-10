# build stage
FROM node:22-bookworm-slim AS build
WORKDIR /app

# consume args (optional but nice)
ARG VERSION=unknown
ARG COMMIT=unknown
ARG BUILD_DATE=unknown
ENV PULP_UI_COMMIT=${COMMIT}
LABEL org.opencontainers.image.title="Pulp UI" \
      org.opencontainers.image.description="Pulp UI is a web-based user interface for managing Pulp content." \
      org.opencontainers.image.vendor="Cyber SBS" \
      org.opencontainers.image.version=$VERSION \
      org.opencontainers.image.revision=$COMMIT \
      org.opencontainers.image.created=$BUILD_DATE

COPY package*.json ./
RUN npm ci --include=dev --no-audit --no-fund --legacy-peer-deps
COPY . .
RUN npm run build

# serve stage
FROM nginx:1.27-alpine
ARG VERSION=unknown
ARG COMMIT=unknown
ARG BUILD_DATE=unknown
LABEL org.opencontainers.image.version=$VERSION \
      org.opencontainers.image.revision=$COMMIT \
      org.opencontainers.image.created=$BUILD_DATE

COPY nginx/default.conf /etc/nginx/conf.d/default.conf

# Production build expects assets under /static/pulp_ui/ (see config/build.config.js).
COPY --from=build /app/dist/ /usr/share/nginx/html/static/pulp_ui/

# Runtime config is fetched from origin root: /pulp-ui-config.json
COPY --from=build /app/dist/pulp-ui-config.json /usr/share/nginx/html/pulp-ui-config.json
