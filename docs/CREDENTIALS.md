# Credentials and environment

## Firebase

Create or select a project in Firebase Console. Under Project settings → General, add a Web app. Copy the web configuration into the corresponding `NEXT_PUBLIC_FIREBASE_*` variables. These values identify the frontend application.

Under Build → Authentication → Sign-in method, enable Phone. Under Authentication → Settings → Authorized domains, add the development and production hostnames. The frontend uses Firebase's reCAPTCHA verifier for OTP authentication.

Under Project settings → Service accounts → Firebase Admin SDK, generate a private key for server development. Populate `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` in the ignored environment file. Use quoted escaped newlines for the private key. Production can use Application Default Credentials and workload identity.

For staff access, use the administrator provisioning script with a known Firebase UID. The application registration endpoints never grant staff claims.

For optional push notifications, open Project settings → Cloud Messaging → Web configuration and generate a Web Push certificate. Set `NEXT_PUBLIC_FIREBASE_VAPID_KEY` and the messaging sender ID. Push permission is requested from the profile screen.

The SDK integration follows Firebase's phone authentication and emulator guidance. [Phone authentication](https://firebase.google.com/docs/auth/web/phone-auth), [Authentication emulator](https://firebase.google.com/docs/emulator-suite/connect_auth), [Custom claims](https://firebase.google.com/docs/auth/admin/custom-claims).

## Geoapify

In Geoapify My Projects, create a project and obtain an API key. Set `GEOAPIFY_API_KEY` for the geospatial service. Create a separate key for browser map tiles, restrict it to the application origins, and set `NEXT_PUBLIC_GEOAPIFY_MAP_KEY`.

The service uses autocomplete, forward and reverse geocoding and road routing. The browser's **Use current location** control requests a fresh high-accuracy device position and displays the reported accuracy and coordinates; reverse geocoding supplies a city label and never replaces those coordinates. Device hardware and signal conditions determine the accuracy available. Live city names and routing require `GEOAPIFY_API_KEY`. `GEO_CACHE_SECONDS` defaults to zero. Set a cache duration only after checking the terms applicable to your account. The offline demo fixture is explicitly gated by `SEVAK_DEMO_MODE` and a `demo-` project ID. [Geoapify routing documentation](https://apidocs.geoapify.com/docs/routing/).

## AWS S3

Use the existing `sheharmitra` bucket and region `ap-south-1`. In the S3 console, open the bucket → Permissions and keep Block Public Access enabled. Configure CORS to permit POST uploads from your application origin. Downloads use signed URLs.

The backend uses the AWS SDK credential chain. Local credentials can be configured through the environment or an AWS profile. Grant the production task role access to the required `sevak/` prefixes. Restrict sensitive verification documents to authorized owners and administrators.

Set `S3_ENDPOINT` only for an explicitly configured compatible development service. Uploaded images pass through a staging prefix, size and MIME checks, image decoding and metadata removal before becoming usable attachments. Configure a lifecycle rule to expire abandoned `sevak/staging/` objects.

Use the example policy and CORS files under `infrastructure/aws` as a starting point, replacing the origin and role identifiers for the deployment. [S3 presigned URL documentation](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html).

## Variable groups

| Group                       | Variables                                                                        |
| --------------------------- | -------------------------------------------------------------------------------- |
| Required backend            | Per-service DATABASE_URL, SERVICE_SECRET, REDIS_URL, RABBITMQ_URL                |
| Identity and gateway        | FIREBASE_PROJECT_ID and a working Admin SDK credential source                    |
| Delivery                    | CODE_SECRET                                                                      |
| Geospatial                  | GEOAPIFY_API_KEY in live mode                                                    |
| Media                       | S3_BUCKET, S3_REGION and an AWS credential source                                |
| Public frontend             | NEXT_PUBLIC_FIREBASE_*, NEXT_PUBLIC_GEOAPIFY_MAP_KEY                             |
| Optional                    | Push VAPID key, tracing endpoint, explicit cache duration                        |
| Local generated credentials | Database passwords, broker password, Redis password, SERVICE_SECRET, CODE_SECRET |
| Demo only                   | SEVAK_DEMO_MODE, Firebase emulator host and URL                                  |

Frontend public values are read at build time. Rebuild the web application after changing them. Keep both signing and code-encryption secrets stable across restarts. Losing CODE_SECRET prevents existing codes from being decrypted.
