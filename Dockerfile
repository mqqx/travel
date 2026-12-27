# Build stage on the machine's own platform: the output is plain JavaScript, so an
# amd64 image built on an arm64 laptop only emulates the small runtime stage
FROM --platform=$BUILDPLATFORM node:26.15.1-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
# Stamped into the page by vite.config.ts; ops/release.sh passes them
ARG APP_VERSION=dev
ARG APP_REVISION=
RUN npm run build && npm prune --omit=dev

FROM node:26.15.1-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33
# The node image lags behind Alpine's security fixes (openssl, busybox), so take them at
# build time. APK_REFRESH changes daily (set by infra/bin/release) so this layer is never
# served stale from cache
ARG APK_REFRESH
RUN apk upgrade --no-cache
WORKDIR /app
ENV NODE_ENV=production \
    DATA_DIR=/data \
    PORT=3000 \
    # Keeps the heap well inside the container's memory limit
    NODE_OPTIONS="--max-old-space-size=128 --disable-warning=ExperimentalWarning"
COPY --from=build /app/build build
COPY --from=build /app/node_modules node_modules
COPY package.json .
# The app never calls npm at runtime, and the copy bundled with the base image
# carries its own CVEs (brace-expansion, undici, http-cache-semantics)
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx \
 && mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000
# Every probe starts a process in the container: at 30 s they were nearly all the CPU time the idle app used.
# While it starts, every 2 s, so a deploy sees it ready at once
HEALTHCHECK --interval=2m --timeout=5s --start-period=60s --start-interval=2s \
  CMD wget -qO /dev/null http://127.0.0.1:3000/healthz || exit 1
CMD ["node", "build"]
