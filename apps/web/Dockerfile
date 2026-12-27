# syntax=docker/dockerfile:1
# Build context: the repository root (the app is built from the pnpm workspace packages).
#   docker build -f apps/web/Dockerfile .
FROM node:22-alpine AS build
RUN npm install -g pnpm@12.30.1
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/api-client/package.json packages/api-client/
COPY packages/charts/package.json packages/charts/
COPY packages/config/package.json packages/config/
COPY packages/live-stream/package.json packages/live-stream/
COPY packages/strategy-spec/package.json packages/strategy-spec/
COPY packages/ui-kit/package.json packages/ui-kit/
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store pnpm install --frozen-lockfile
COPY packages packages
COPY apps/web apps/web
RUN pnpm --filter web build

FROM nginx:1.27-alpine
COPY apps/web/nginx.conf.template /etc/nginx/templates/default.conf.template
ENV BACKEND_URL=http://host.docker.internal:8000 \
    NGINX_ENVSUBST_FILTER=^BACKEND_URL$
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 80
