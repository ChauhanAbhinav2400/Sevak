# SEVAK (सेवक)

SEVAK connects villages with nearby shops and transporters. This initial development batch contains shared validation and transport logic for the application.

It includes segment-based passenger and parcel capacity, departure scheduling, secure pickup and delivery codes, Indian phone and location validation, and seven domain checks for these modules.

Use Node.js 22.13 or newer and the pnpm version pinned in the package manifest.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
```

This batch is 14 of the full project's 144 tracked files, about 10% by file count. The web app, service APIs, databases, and deployment configuration will be published in subsequent batches. The AWS bucket setting stays `sheharmitra`; the environment template contains empty integration placeholders.
