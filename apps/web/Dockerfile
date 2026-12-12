FROM node:22-bookworm-slim
WORKDIR /app
ENV COREPACK_HOME=/home/node/.cache/node/corepack
RUN mkdir -p "$COREPACK_HOME" && chown -R node:node "$COREPACK_HOME" && corepack enable && corepack prepare pnpm@10.32.1 --activate
COPY . .
ARG NEXT_PUBLIC_FIREBASE_API_KEY
ARG NEXT_PUBLIC_FIREBASE_PROJECT_ID
ARG NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
ARG NEXT_PUBLIC_FIREBASE_APP_ID
ARG NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
ARG NEXT_PUBLIC_FIREBASE_VAPID_KEY
ARG NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL
ARG NEXT_PUBLIC_GEOAPIFY_MAP_KEY
ARG NEXT_PUBLIC_DEMO_MODE
RUN pnpm install --frozen-lockfile && pnpm --filter @sevak/web build && chown -R node:node apps/web/.next
USER node
EXPOSE 10000
CMD ["pnpm","--filter","@sevak/web","start"]
