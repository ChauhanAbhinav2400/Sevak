# SEVAK (सेवक)

SEVAK connects shoppers, passengers and parcel customers with shops and transporters serving the villages around Najibabad. The application records quotes and acknowledgements. Customers, shopkeepers and drivers arrange payment directly.

This pnpm workspace contains a Next.js web app, a NestJS gateway, eight services with separate PostgreSQL databases, PostGIS route matching, RabbitMQ, Redis, Firebase authentication and private S3 media. The existing bucket is `sheharmitra`.

## Deploy on Render

The root [`render.yaml`](render.yaml) and Dockerfiles describe the live Render deployment. Review the paid-service and credential requirements in [the Render deployment guide](docs/RENDER.md) before creating its Blueprint.

## Open the local demo

Visit [SEVAK](http://localhost:3000), choose a language and open Profile → Password. These accounts work only in the seeded Firebase Auth Emulator.

| Account | Indian mobile number | Password |
| --- | --- | --- |
| Customer | 9000000101 | SevakDemo2026! |
| Shopkeeper | 9000000102 | SevakDemo2026! |
| Transporter | 9000000103 | SevakDemo2026! |
| Administrator | 9000000104 | SevakDemo2026! |

For OTP sign-in, use a fictional Indian-format mobile number. The emulator terminal displays the code. Use a different browser profile for each participant. Follow [the order, passenger and parcel walkthrough](docs/DEMO.md).

The demo displays fictional people, businesses, trips and parcels. It uses a saved road route between Najibabad and Jalalabad through Najibabad Junction. Local image uploads are stored in the demo database after validation. They never use live S3.

## Install dependencies

Use Node.js 22.13 or newer and Corepack with pnpm 10.32.1. Run commands from the repository root. The examples use PowerShell.

```powershell
corepack enable
corepack pnpm install --frozen-lockfile
corepack pnpm generate
```

The included Windows workspace also has a cached pnpm installation. If Corepack is unavailable here, replace `corepack pnpm` in these commands with `node .local/corepack/v1/pnpm/10.32.1/bin/pnpm.cjs`.

## Start a fresh demo with Docker Compose v2

Use one local stack at a time. The host and container versions share ports. The demo has an independent Compose project and volumes. The setup script generates random local passwords and signing keys from the template, preserves an existing `.env.demo` and leaves `.env` alone.

```powershell
corepack pnpm demo:setup
$demo = @('--env-file', '.env.demo', '-f', 'docker-compose.yml', '-f', 'docker-compose.demo.yml')
docker compose @demo up --build -d
docker compose @demo ps
```

Each backend container applies its own migrations. Once the [combined API schema](http://localhost:4000/openapi.json) is available and the auth emulator has started, run the seed inside the private Compose network.

```powershell
docker compose @demo run --build --rm demo-seed
```

Run the seed again whenever the emulator restarts. To stop this stack without dropping its data, run `docker compose @demo down`.

## Restart the existing Windows and WSL demo

This workspace was tested with Windows Node.js and PostgreSQL 16 with PostGIS, Redis and RabbitMQ in WSL. It uses the existing ignored `.env.demo` and `.local/redis.conf`. Those machine-specific files are intentionally excluded from Git. For a fresh checkout use the Compose procedure above.

Start the WSL dependencies after a reboot. PostgreSQL uses 5432, RabbitMQ uses 5672 and this Redis instance uses 6385.

```powershell
wsl.exe -u root -- service postgresql start
wsl.exe -u root -- service rabbitmq-server start
wsl.exe -u root -- redis-server .local/redis.conf
```

In the first terminal, leave the emulator running.

```powershell
corepack pnpm exec firebase emulators:start --only auth --project demo-sevak
```

In a second terminal, load the demo configuration and start the services. Migration checksums protect applied SQL files against accidental changes.

```powershell
$env:DOTENV_CONFIG_PATH='.env.demo'
corepack pnpm migrate
corepack pnpm run dev --services-only
```

In a third terminal, wait for [the gateway](http://localhost:4000/health) and the service ports 4101–4108 to respond. Then seed the databases, build and serve the web app.

```powershell
$env:DOTENV_CONFIG_PATH='.env.demo'
corepack pnpm seed
corepack pnpm run build
corepack pnpm web:start
```

Use `corepack pnpm web:dev` for development with hot reload. Stop an existing frontend before rebuilding in the same directory.

## Development with real integrations

Run `corepack pnpm run setup` to create an ignored `.env` with independent database passwords, signing keys and the default bucket name. Follow the [credential guide](docs/CREDENTIALS.md) for Firebase Admin, the Firebase web app, Geoapify routing and map keys, push and AWS access. Keep production values out of the template. Restart services and rebuild Next.js after changing public settings.

```powershell
Remove-Item Env:DOTENV_CONFIG_PATH -ErrorAction SilentlyContinue
docker compose up -d postgres redis rabbitmq
corepack pnpm migrate
corepack pnpm dev
```

Alternatively run `docker compose up --build -d` to run all services in containers. The gateway serves [Swagger UI](http://localhost:4000/docs) and [OpenAPI JSON](http://localhost:4000/openapi.json). The [deployment guide](docs/DEPLOYMENT.md) covers the AWS deployment path.

## Verify a change

```powershell
corepack pnpm typecheck
corepack pnpm lint
corepack pnpm test
corepack pnpm integration
```

Run the HTTP suite against the seeded **host demo** only. It creates fictional test accounts, orders, bookings and trips. Some tests use private service endpoints and local database connections to check expiry, duplicate events and recovery. Allow the sign-in rate limit to reset between repeated runs.

```powershell
$env:DOTENV_CONFIG_PATH='.env.demo'
corepack pnpm run test:http
```

Run browser tests against a running frontend. The default browser is Edge. To use Chromium instead, run `corepack pnpm exec playwright install chromium` and set `$env:PLAYWRIGHT_CHANNEL='chromium'`. Omit `E2E_DEMO` to run only the public navigation and offline checks.

```powershell
$env:E2E_BASE_URL='http://localhost:3000'
$env:E2E_DEMO='true'
corepack pnpm e2e --workers=1
```

## Project references

- [Master development prompt](MASTER_DEVELOPMENT_PROMPT.md)
- [Implementation status and remaining work](docs/STATUS.md)
- [Service architecture](docs/ARCHITECTURE.md)
- [Database relationships](docs/DATA_MODEL.md)
- [Workflow sequences](docs/SEQUENCES.md)
- [Demo instructions](docs/DEMO.md)
- [Credentials](docs/CREDENTIALS.md)
- [Deployment and operations](docs/DEPLOYMENT.md)
