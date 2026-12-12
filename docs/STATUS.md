# SEVAK (सेवक) implementation status

Verified on 12 December 2026. The local demo runs on Windows with the Firebase Auth Emulator, PostgreSQL 16 and PostGIS, RabbitMQ and Redis. It uses the Next.js production build with the demo flag enabled. No live deployment has been made.

## Working paths

- Customers can register by phone, use a password, reset it with a fresh OTP, change language and choose a village. Staff authorization uses a Firebase claim and a server-side account check.
- Shopkeepers can create, save, amend and submit listings for verification. Customers can filter verified shops, contact consenting merchants and request multiple items with notes and photos. Sellers can revise prices, quantities and alternatives. Only the latest quotation can be accepted.
- Shopkeepers can manage up to 12 featured products per shop with required photos. Published cards show a large photo, open an enlarged view and can be added to an order. Private and hidden product photos remain unavailable to shoppers.
- Current-location selection requests a fresh high-accuracy browser GPS fix, keeps its exact coordinates for distance and route use, and shows the device-reported accuracy. Reverse lookup uses a city-level name where available; the demo never assigns a distant sample stop.
- A seller can acknowledge payment made directly, prepare an order and mark it ready. That creates a linked delivery request. The customer declares its contents and size and selects a compatible ride. A sender can also request delivery independently.
- Drivers can submit vehicle documents, review a road route, publish departures, save a route, repeat a previous ride and change time or fares on an unreserved departure. Daily schedules create seven departures and weekly schedules create four. Each departure has its own capacity and cancellation state.
- The passenger workflow supports intermediate stops and seat reuse, driver confirmation, contact after confirmation, boarding and completion. Availability is calculated for the requested part of the road.
- Parcel handover uses separate pickup and delivery codes with role checks, expiry, attempt limits and regeneration. Drivers can withdraw before pickup. Ride cancellation releases reservations, invalidates the codes and returns uncollected parcels to matching.
- The admin dashboard includes shop review, vehicle eligibility, location creation, complaints, audit decisions and metrics. Delivery percentages use all recorded requests as the denominator. Time to match measures creation to first assignment. The average delivery fee includes delivered parcels only. Missing results display a dash.

## Checks executed

| Check                        | Result                                                                                                                                                                                                                                                               |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript and ESLint        | Backend, frontend and workspace checks passed                                                                                                                                                                                                                        |
| Build                        | Backend TypeScript compilation and Next.js optimized build passed                                                                                                                                                                                                    |
| Unit suite                   | Nine domain and migration checks passed, including PostGIS migration coverage                                                                                                                                                                                       |
| Database integration         | All service migrations ran on PGlite with PostGIS. The same spatial query selected the later pickup on a loop after driver progress advanced                                                                                                                         |
| Local database setup         | Applied checksummed migrations across all eight service databases and loaded fictional seed data                                                                                                                                                                     |
| HTTP and service integration | Five scenarios passed, including concurrent bookings, competing assignments, two parcels on a ride, cancellation and rematching, duplicate event handling, phone registration and reset, and a completed shop order through delivery and review                      |
| Browser                      | Sixteen checks passed across mobile and desktop Edge, including precise current-location selection and featured product photos. Both home layouts were inspected                                                                                                       |
| Gateway                      | The gateway and eight service health endpoints responded. Combined OpenAPI JSON was available                                                                                                                                                                        |
| Configuration                | Parsed both Compose files, the CI workflow, and the Render Blueprint YAML. Docker and Render CLI are not installed here, so container builds and Render schema validation remain unverified                                                                               |

The consumer recovery test forces a transaction failure, retries the same event and submits concurrent duplicates. It checks database rollback and idempotence. A live broker or container outage was not induced. The media authorization tests use the local demo adapter. They verify denial to an unrelated driver and anonymous requests, and seller access only after the image is attached to an order.

## Integration limits

- Live SMS and reCAPTCHA, Firebase Cloud Messaging, Geoapify routing and tiles, and the private AWS S3 upload and download path need provider credentials and a staging test. The existing bucket name is `sheharmitra`. It was not changed or accessed by the demo upload tests.
- The demo has a saved, forward road route with three named points. It does not model every nearby village or the reverse road. The map without a tile key shows the route geometry alone. Verify village names, aliases, boundaries, coverage and accepted detours with local operators before expansion.
- The demo uses fictional participants and sample trips. Its vehicle approval is suitable only for demonstrations. Commercial eligibility review and operational procedures need qualified local review before public use.
- Docker Compose, cloud infrastructure, monitoring, backups and restores, signed S3 permissions and notifications on physical devices have not been exercised end to end. The AWS files are deployment guidance and examples.
- The Render Blueprint creates the full private-service topology, generates application secrets and applies service migrations. Live provider credentials and a Render deployment are still required to validate production OTP, S3, Geoapify, service-to-service traffic and durable queues.

## Remaining product work

- Complete dashboard management for user accounts, existing location corrections, categories and prohibited-goods policy, and add more detailed staff investigation views. Current parcel eligibility uses a fixed category allowlist and a declaration. It cannot verify physical contents.
- Add optional parcel proof photos and more detailed return and dispute resolution tooling. Order and verification images are implemented. Seller and customer payment acknowledgements are self-reported. The platform never processes payments.
- Add support for more complex store schedules, route-specific service areas, richer driver reliability history and open-ended schedule maintenance. Today the opening-hours filter understands one daily interval in Indian time and the matching service evaluates a bounded candidate set.
- Complete localization and accessibility review with Hindi-speaking users, including assisted input, error wording and low-bandwidth tests on physical devices. The offline fallback does not submit orders without connectivity.
- Before rollout, run staging load, failure and recovery tests. Review internal service credentials, attachment lifecycle cleanup, document retention, event replay, admin audit coverage, and provider-specific rate limits. The OpenAPI index lists routes. Some request and response bodies still need detailed schema examples.
