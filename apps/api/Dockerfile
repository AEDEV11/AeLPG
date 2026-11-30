FROM node:22.23.1-bookworm-slim AS build

WORKDIR /workspace
RUN corepack enable && corepack prepare pnpm@12.23.0 --activate

COPY . .
RUN pnpm install --frozen-lockfile --filter @aelpg/api...
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
RUN pnpm db:generate
RUN pnpm --filter @aelpg/api... build
RUN pnpm --filter @aelpg/api deploy --prod --legacy /out

FROM node:22.23.1-bookworm-slim AS runtime

ENV NODE_ENV=production \
    API_DOCS_ENABLED=false
WORKDIR /app
COPY --from=build --chown=node:node /out ./
USER node
EXPOSE 4000
CMD ["node", "dist/main.js"]
