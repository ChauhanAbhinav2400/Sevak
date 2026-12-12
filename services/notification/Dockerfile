FROM node:22-bookworm-slim
WORKDIR /app
ENV COREPACK_HOME=/home/node/.cache/node/corepack
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/* && mkdir -p "$COREPACK_HOME" && chown -R node:node "$COREPACK_HOME" && corepack enable && corepack prepare pnpm@10.32.1 --activate
COPY . .
RUN pnpm install --frozen-lockfile && pnpm generate
USER node
EXPOSE 4107
CMD ["pnpm","--filter","@sevak/notification","start"]
