# Deploy SEVAK on Render

The repository root `render.yaml` defines the public Next.js site, private API gateway, eight private backend services, a private PostGIS database, durable RabbitMQ, and Render Key Value for Redis. All application images build from the root Docker context so the shared pnpm workspace and lockfile are available. The services are placed in Singapore to keep the app and its data in one Render region.

## Before creating the Blueprint

Have these provider accounts and values ready:

- **Firebase:** a live project, Web App configuration, and an Admin SDK service account. Enable Phone sign-in, billing/SMS as required for real OTP delivery, and add the Render web hostname to Firebase Authentication's authorized domains. The Blueprint asks for web values once and for server credentials on the identity, gateway and notification services. The `FIREBASE_PRIVATE_KEY` value can be pasted with its newlines or as escaped `\n` characters.
- **Geoapify:** a server key for `GEOAPIFY_API_KEY` and a separate browser map key for `NEXT_PUBLIC_GEOAPIFY_MAP_KEY`. Restrict the browser key to the Render site origin.
- **AWS S3:** access key ID and secret access key with least-privilege access to the existing `sheharmitra` bucket in `ap-south-1`. Keep Block Public Access enabled and configure bucket CORS for the Render web origin. The application continues to use signed downloads; the bucket name is intentionally unchanged.
- **Render:** a workspace with paid private-service and persistent-disk support. The eight application services, gateway, database and broker are separate containers. PostGIS and RabbitMQ data disks, and a persistent Redis plan, are included. This architecture does not fit entirely on Render's Free tier; inspect the Blueprint's plan and storage choices before confirming resource creation.

Do not set `SEVAK_DEMO_MODE=true`, either Firebase Auth emulator variable, or a demo Firebase project. The Blueprint explicitly uses production mode and does not configure the emulator. Render generates the database passwords, service-signing secret, broker password and delivery-code secret; keep them in Render and preserve them across deploys.

## Deploy

1. Push the repository to GitHub and confirm `render.yaml` is at the repository root.
2. In Render, create a **Blueprint** from the `ChauhanAbhinav2400/Sevak` repository and select the intended branch. Review the listed paid services and persistent disks before applying the Blueprint.
3. Paste the requested live Firebase, Geoapify and AWS values into Render's secret prompts. The Firebase server credential prompts repeat across three private services; use the same project ID, client email and matching private key for each. Never commit these values or put them in a chat message.
4. Let the first deploy build and start the private database and broker, then the eight services, gateway and web app. Each backend applies its own checksummed SQL migrations and retries while the database starts. The geospatial database initializes PostGIS.
5. Copy the web service's `onrender.com` URL from Render. If it differs from the generated hostname in the gateway's `WEB_ORIGIN`, update `WEB_ORIGIN` on `sevak-api-gateway` to the exact `https://` web origin and redeploy it. Add that same hostname to Firebase's authorized domains and AWS bucket CORS.
6. Visit the web URL and create real test accounts using Phone OTP. Set a password for each account to verify password sign-in. Firebase test numbers can be used during setup, but they do not exercise real SMS delivery.

All internal services are private. The browser talks to the public web app, whose `/api` route proxies requests through the private gateway. The gateway's HTTP health check verifies Redis; each backend health check verifies its own database. Render's private services receive TCP health checks.

## Roles and live verification

Customers, shopkeepers and drivers can register through the application and complete their profile or submit the required shop/vehicle details. Administrative access is deliberately not self-service: create the intended staff account through Firebase Phone OTP, obtain its Firebase UID, then grant the admin custom claim through the existing administrator provisioning command from a trusted environment with the live Firebase Admin credentials:

```powershell
corepack pnpm admin:grant <firebase-uid>
```

Ask the staff member to sign out and back in so Firebase issues a token containing the new claim. Never grant this claim to judges' general-purpose test accounts. Live SMS, the authorized web domain, image upload to S3, map tiles and real road lookup all need a live provider check after deploy; local emulator tests cannot verify those third-party paths.

## Operations

- Keep Postgres and RabbitMQ disks attached and back them up before risky changes. The included Postgres container creates eight databases and roles, then enables PostGIS for geospatial data.
- Render Key Value runs with persistence enabled. It holds rate-limit counters and the notification BullMQ queue; it is not a substitute for Postgres or RabbitMQ.
- The sample resource plans are small starting points for a hackathon workload. Monitor memory, connection use, queue backlog, S3 access, SMS quotas and Render usage during the role-by-role demo. Scale services if health checks restart them or work queues fall behind.
- Render Blueprint changes can affect live services and storage. Review the resource diff before applying each sync.

Render's current guidance covers [Blueprint configuration](https://render.com/docs/blueprint-spec), [Docker services](https://render.com/docs/docker), [private services](https://render.com/docs/private-services), [persistent disks](https://render.com/docs/disks) and [free-tier limits](https://render.com/docs/free).
