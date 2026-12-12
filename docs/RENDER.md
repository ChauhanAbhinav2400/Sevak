# Deploy SEVAK as one Render web service

The Render web service runs the Next.js frontend, API gateway, and all eight backend handlers in one Node deployment. PostgreSQL stores application data and transactional events; Redis-compatible Key Value stores rate limits, geospatial cache entries, and notification jobs. The service does not require RabbitMQ or private application services. `render.yaml` describes only the web service; create the two datastores separately and connect their URLs.

## Create the datastores

In Render, create one **Postgres** database and one **Key Value** instance in Singapore. Choose the Free plan for a hackathon demo if it is available to your workspace. Copy the Postgres internal connection string and the Key Value internal connection string. Keep these values private.

The Free Postgres database is limited to 1 GB and expires 30 days after creation. Free Key Value is in-memory and loses its contents on restart. Free web services can sleep after 15 minutes without inbound traffic, may take about a minute to wake, and have 512 MB of RAM. These plans suit a short demo, not a production launch. See [Render's current free-plan limits](https://render.com/docs/free).

## Create the web service

Connect the `ChauhanAbhinav2400/Sevak` repository to Render and select `main`. Use the repository root as the Root Directory and set:

| Setting | Value |
| --- | --- |
| Runtime | Node |
| Region | Singapore |
| Instance type | Free for a demo |
| Build command | `pnpm install --frozen-lockfile && pnpm run build` |
| Start command | `pnpm run start:single` |
| Health check path | `/` |

The build generates the shared Prisma client and builds the frontend. At startup, the app applies all eight services' migrations to the same database, enables PostGIS, then starts the backend handlers, gateway, and frontend.

## Add environment variables

Add these in the web service's Environment page. Use the internal connection strings from the datastores created above.

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `SEVAK_DEMO_MODE` | `false` |
| `DATABASE_URL` | Internal URL for the single Render Postgres database |
| `REDIS_URL` | Internal URL for the Render Key Value instance |
| `CODE_SECRET` | Stable random secret of at least 32 characters; keep it unchanged across restarts |
| `FIREBASE_PROJECT_ID` | Your live Firebase project ID |
| `FIREBASE_CLIENT_EMAIL` | Firebase Admin service-account email |
| `FIREBASE_PRIVATE_KEY` | Matching Firebase Admin private key; preserve newlines or use `\n` escapes |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Firebase web app API key |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Same project ID as `FIREBASE_PROJECT_ID` |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Firebase web app auth domain |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase web app ID |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Firebase web app sender ID |
| `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | Firebase Web Push key; optional if push notifications are not used |
| `GEOAPIFY_API_KEY` | Geoapify server key |
| `NEXT_PUBLIC_GEOAPIFY_MAP_KEY` | Geoapify browser key, restricted to the Render HTTPS origin |
| `AWS_ACCESS_KEY_ID` | AWS key with access to the existing bucket |
| `AWS_SECRET_ACCESS_KEY` | Matching AWS secret |
| `S3_BUCKET` | `sheharmitra` |
| `S3_REGION` | `ap-south-1` |
| `NEXT_PUBLIC_DEMO_MODE` | `false` |

`render.yaml` generates `SERVICE_SECRET` and `CODE_SECRET` when applied as a Blueprint. For a manually created web service, set `CODE_SECRET` once in Render's Environment page and keep it stable so existing delivery codes remain readable after restarts. The app can generate a temporary `SERVICE_SECRET` if you omit it. The local `.env` remains for development; don't change it to production or commit provider secrets.

The project code does not currently read Shopify credentials, so Shopify values are not needed for this deployment. Keep all credentials in Render's Environment page and never paste them into source files or chat.

## Provider setup

After the first deploy, copy the exact `https://<service>.onrender.com` origin. Add its hostname to Firebase Authentication's authorized domains. Enable Firebase Phone sign-in and configure real SMS delivery and any required billing or quotas. Add the HTTPS origin to the S3 bucket's CORS configuration for the upload methods used by the app; keep S3 Block Public Access enabled because the app uses signed media URLs. Do not rename the existing `sheharmitra` bucket.

The startup script derives `WEB_ORIGIN` from Render's external hostname, so the old local `http://localhost:3000` value is not used by the hosted app. Render injects the public web port, and the frontend proxies `/api` to the local API gateway.

## Live check

1. Wait for the web service health check to pass and open its HTTPS URL.
2. Create a customer account using a real Firebase Phone OTP, then sign out and verify password login if password setup is enabled.
3. Create shopkeeper and driver accounts and exercise shop, product photo, trip, order, and delivery flows.
4. Verify image upload and signed image display against S3, and test maps and location permissions from the HTTPS page.
5. Grant administrator claims only to intended staff accounts. From a trusted environment with the live Firebase Admin credentials, run `pnpm admin:grant <firebase-uid>`, then sign out and back in to refresh the claim.

If deployment fails, check Render build and runtime logs for missing environment variable names and migration errors. The web, gateway, and backend processes share one instance, so a restart or sleep affects the entire app together. When you share the deployed URL, the live check can continue against the real services.
