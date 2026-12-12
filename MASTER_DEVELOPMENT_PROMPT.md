# MASTER DEVELOPMENT PROMPT — SEVAK (सेवक)

## 1. Your role

Act as a senior software architect, full-stack engineer, geospatial systems engineer, security engineer and mobile-first product designer.

Build a complete, functional, scalable, startup-quality application named **SEVAK (सेवक)**.

Use **SEVAK (सेवक)** in the UI, branding, documentation and user-visible application metadata. Use `sevak` for project identifiers in paths, packages and configuration. Retain the existing S3 bucket name specified in section 33.

Do not build a superficial hackathon prototype containing only attractive screens, mock APIs or hardcoded interactions. Build a functioning end-to-end platform with persistent databases, real authentication, real routing APIs, independently deployable microservices, secure business logic and a polished user experience.

This project will initially be presented at a hackathon but is intended to become a real startup. Architectural decisions must support long-term expansion without requiring a complete rewrite.

Before implementation, inspect the existing repository if one exists. Reuse compatible existing integrations. Create an implementation plan, document the architecture and then proceed with development. Do not stop after generating the plan.

## 2. Product vision

SEVAK (सेवक) is a rural commerce and shared mobility platform connecting villages to their nearby cities through existing transportation infrastructure.

Millions of rural residents must travel to nearby towns to purchase products unavailable in their villages. These journeys consume money and valuable time.

Meanwhile, e-rickshaws, auto-rickshaws, motorcycles, cars and other vehicles already travel between these cities and villages.

SEVAK (सेवक) connects these existing journeys with local purchasing, passenger transportation and parcel delivery requirements.

The platform consists of two independently useful but interconnected marketplaces:

1. Local Bazaar — local shop discovery and custom product ordering.
2. Ride & Delivery Network — shared passenger rides and affordable parcel transportation using existing trips.

The platform must create value for three stakeholders:

- Villagers save time and transportation expenses.
- Shopkeepers gain access to customers from surrounding villages.
- Transporters earn additional income from existing journeys.

Tagline: Bringing the city closer to your village.

Hindi tagline: शहर का सामान, गाँव तक आसान।

## 3. Initial geographical coverage

Launch the first service area around Najibabad, Bijnor district, Uttar Pradesh, India.

The founder estimates that approximately 100–200 villages surround this market. Treat this as an initial hypothesis, not verified geographical data.

Initial locations of interest include:

- Najibabad
- Raipur Sadat
- Jogrampuri
- Other surrounding villages within approximately 10 kilometres

The service radius must be configurable.

Do not hardcode geographical restrictions into application business logic.

Implement a geographical hierarchy:

Country → State → District → Market Hub → Village / Locality → Landmark / Pickup Point.

Support multiple market hubs, overlapping service areas, additional districts and future nationwide expansion.

Use real geocoding and routing data. Do not invent village coordinates, intermediate stops, distances or travel times.

Create an administrator interface for verifying villages, editing coordinates, adding aliases, registering landmarks and correcting inaccurate external map data.

## 4. Non-negotiable business requirements

- Registration is free for all users.
- Shop listings are free.
- Publishing rides is free.
- Platform commission is zero.
- No subscription charges.
- No payment gateway.
- No wallet.
- No escrow.
- No platform-controlled settlement.
- No payment processing or transaction custody.

Customers pay shopkeepers directly using mutually agreed methods such as UPI or cash.

Passengers and parcel customers pay transporters directly.

The platform may record agreed prices and user-reported payment acknowledgements, but it must never represent them as independently verified payments.

Keep future monetization extensible, but do not build a payment microservice or activate any charging mechanism in this version.

## 5. Technology stack

Use:

- Next.js with App Router and TypeScript.
- Tailwind CSS and shadcn/ui.
- Mobile-first Progressive Web App.
- next-intl for Hindi and English.
- NestJS and TypeScript for backend microservices.
- PostgreSQL as the primary database.
- PostGIS for geospatial processing.
- Prisma for conventional relational database operations.
- Parameterized spatial SQL for PostGIS operations unsupported by Prisma.
- Redis for caching, rate limiting and temporary state.
- BullMQ for background jobs.
- RabbitMQ for cross-service domain events.
- REST APIs for synchronous service communication.
- OpenAPI documentation.
- Firebase Authentication.
- Argon2id password hashing.
- AWS S3 for file storage.
- Geoapify for geocoding, autocomplete, routing and map tiles.
- MapLibre GL JS for interactive maps.
- Firebase Cloud Messaging for optional push notifications.
- TanStack Query for server state.
- React Hook Form and Zod for form handling.
- Docker and Docker Compose.
- GitHub Actions for CI.
- pnpm workspaces and Turborepo for monorepo management.
- OpenTelemetry and structured application logging.

Use compatible stable versions and commit a dependency lockfile.

Do not introduce MongoDB, Elasticsearch, Kubernetes, Kafka, Cloudflare TURN, additional paid mapping providers or external LLM services unless explicitly required and approved.

## 6. Microservices architecture

Implement a genuine microservices architecture within a monorepo.

Every backend service must have independent business logic, configuration, database ownership, Dockerfile, health endpoint and deployment capability.

Create the following services.

### API Gateway

Responsible for:

- Public API routing.
- Firebase authentication verification.
- Request validation.
- Rate limiting.
- Correlation IDs.
- API versioning.
- Standardized error responses.
- Aggregating frontend-facing responses where appropriate.

The gateway must not contain domain business logic.

### Identity Service

Responsible for:

- User registration.
- Firebase identity integration.
- Phone OTP verification.
- Phone number and password authentication.
- Password setup and reset.
- User profiles.
- Multiple user roles.
- Account suspension.
- Session management.
- Language and location preferences.

### Bazaar Service

Responsible for:

- Shop registration.
- Shop ownership.
- Shop categories.
- Shop profiles.
- Shop images.
- Search and filtering.
- Business contact details.
- Opening hours.
- Shop verification.
- Shop reviews.

### Order Service

Responsible for:

- Customer order requests.
- Custom item descriptions and quantities.
- Shopkeeper quotations.
- Quotation revisions.
- Customer confirmation.
- Payment acknowledgements.
- Order preparation.
- Order lifecycle.
- Cancellation requests.
- Order history.

### Ride Service

Responsible for:

- Vehicle registration.
- Transporter profiles.
- Ride creation.
- Ride schedules.
- Recurring ride templates.
- Intermediate stops.
- Passenger reservations.
- Parcel capacity reservations.
- Segment-based availability.
- Ride cancellation.
- Ride progression and completion.

The Ride Service is the authoritative owner of all passenger and parcel capacity reservations.

### Geospatial Service

Responsible for:

- Location autocomplete.
- Forward and reverse geocoding.
- Market hub management.
- Village discovery.
- Road route generation.
- Route geometry storage and indexing.
- Intermediate location matching.
- Pickup and drop-off matching.
- Detour calculations.
- Route ranking.
- Provider request caching within provider terms.
- Location aliases and map corrections.

### Delivery Service

Responsible for:

- Shop-order delivery requests.
- Independent parcel requests.
- Delivery matching.
- Transporter assignment.
- Agreed delivery prices.
- Pickup verification codes.
- Delivery verification codes.
- Parcel tracking.
- Failed deliveries.
- Returns.
- Delivery history.

### Notification Service

Responsible for:

- In-app notifications.
- Firebase push notifications.
- Unread notification counts.
- Notification preferences.
- Background event processing.
- Notification retry management.

### Trust and Safety Service

Responsible for:

- Shopkeeper and transporter verification.
- Vehicle document review.
- Reviews and ratings.
- Complaints.
- Disputes.
- Prohibited goods policies.
- User reporting.
- Administrative moderation.
- Audit history.
- Account and vehicle eligibility decisions.

Implement internal administrative APIs in the relevant owning services.

Do not permit services to directly modify another service's database.

For initial development, one PostgreSQL instance can host isolated service databases or schemas with separate credentials. Each service must exclusively own its respective data.

Design for future migration to separate database instances without rewriting business logic.

## 7. Repository structure

Use this approximate monorepo structure:

```text
sevak/
├── apps/
│   ├── web/
│   └── api-gateway/
├── services/
│   ├── identity/
│   ├── bazaar/
│   ├── order/
│   ├── ride/
│   ├── geospatial/
│   ├── delivery/
│   ├── notification/
│   └── trust-safety/
├── packages/
│   ├── shared-types/
│   ├── api-contracts/
│   ├── event-contracts/
│   ├── validation/
│   ├── i18n/
│   ├── config/
│   ├── observability/
│   └── testing/
├── infrastructure/
│   ├── docker/
│   ├── database/
│   └── aws/
├── scripts/
├── tests/
├── docs/
├── .github/workflows/
├── docker-compose.yml
├── pnpm-workspace.yaml
├── turbo.json
├── .env.example
└── README.md
```

Shared packages must contain reusable contracts and infrastructure utilities, not tightly coupled domain business logic.

## 8. User account model

A single account can act as:

- Customer.
- Shopkeeper.
- Passenger.
- Transporter.

Do not force users to create separate accounts or permanently select one role during registration.

Every registered user can become a shopkeeper by registering a shop.

Every eligible user can become a transporter by registering a vehicle and completing required verification.

Administrative privileges must never be self-assigned.

Allow unauthenticated visitors to browse shops and rides. Require authentication when creating orders, booking rides, requesting deliveries or publishing listings.

Limit public contact information to information explicitly authorized for publication. Protect personal customer addresses and private phone numbers.

## 9. Authentication implementation

Reuse Firebase Authentication.

### First-time registration

1. User enters Indian mobile number.
2. Firebase sends an OTP using its official web SDK and reCAPTCHA verification.
3. User verifies OTP.
4. Backend validates the Firebase ID token using Firebase Admin SDK.
5. User enters name, preferred village and password.
6. Identity Service creates the application user linked to the unique Firebase UID.

Keep onboarding short.

### Returning user login

Provide two options:

- Mobile number + password.
- Mobile number + OTP.

Firebase does not natively provide phone/password authentication.

Implement a secure custom authentication endpoint:

1. Normalize phone number to E.164 format.
2. Find the associated verified user.
3. Verify the stored Argon2id password hash.
4. Confirm the account is active.
5. Generate a Firebase custom token for the existing Firebase UID.
6. Frontend authenticates using signInWithCustomToken.

Do not create fake email addresses.

Never store plaintext passwords.

### Forgot password

Allow users to verify their phone through a fresh Firebase OTP session and then set a new password.

The password reset endpoint must verify:

- Firebase token signature and validity.
- Existing verified UID and phone number.
- Recent authentication time.
- Phone authentication provider.
- Single-use reset authorization bound to the verified account.

Invalidate previous sessions after password reset.

Implement account enumeration protection, generic error messages, rate limiting, progressive login throttling and secure password requirements.

Do not authorize password changes based merely on an old authenticated session.

Use the same Firebase UID for OTP and password authentication.

## 10. Mobile-first UI/UX

Design specifically for rural Indian users, including people with limited digital literacy.

The interface must be clean, trustworthy, lightweight and extremely easy to understand.

Use:

- Large, readable typography.
- Large touch targets.
- Familiar icons with accompanying text.
- High contrast.
- Clear Hindi translations.
- Minimal typing.
- Native mobile input modes.
- Simple validation messages.
- Progressive disclosure.
- Clear success and error states.
- Visible back navigation.
- Bottom navigation.
- Low-bandwidth optimizations.

Use a warm, professional visual identity with deep green, off-white and restrained accent colors.

Avoid excessive gradients, animations, decorative AI-generated dashboards and unnecessary visual complexity.

Every critical action should ideally be completed in two to four meaningful steps.

Do not hide primary actions inside complicated menus.

Provide Hindi and English switching from the homepage and profile.

Translate every user-facing label, error message, notification, navigation item, order status and confirmation message.

Support Hindi transliteration and alternative location spellings.

Use Indian Rupee formatting, Indian phone conventions and Asia/Kolkata timezone for display. Store timestamps in UTC.

## 11. Homepage

Create a simple mobile-first homepage containing four prominent actions:

1. Find Shops — दुकान खोजें
2. Find a Ride — सवारी खोजें
3. Get Delivery — सामान मंगवाएँ
4. Post a Ride — सवारी जोड़ें

Display:

- Selected village or locality.
- Language switch.
- Search.
- Nearby market hub.
- Shop registration action.
- Relevant available rides.
- Current orders and bookings.
- Notifications.

Use bottom navigation:

Home | Bazaar | Rides | Activity | Profile

The Activity section should show orders, deliveries and passenger bookings with simple tabs.

Do not create an administration-style dashboard for normal customers.

## 12. Local Bazaar

### Shop registration

Allow shopkeepers to register shops with:

- Shop name.
- Owner name.
- Primary category.
- Optional secondary categories.
- Description.
- Market hub.
- Full address.
- Map pin.
- Landmark.
- Contact number.
- Optional WhatsApp number.
- Opening hours.
- Shop photographs.
- Contact publication consent.

Shopkeepers must be able to edit their information.

Support draft, submitted, verified, rejected and suspended shop states.

Keep registration short. Collect additional verification information only when necessary.

### Shop discovery

Allow customers to search by:

- City or market hub.
- Shop name.
- Category.
- Product-related keywords contained in shop descriptions.
- Distance.
- Verified status.
- Opening hours.

Initial categories should include:

- Agricultural equipment and tractor parts.
- Hardware.
- Electrical supplies.
- Electronics.
- Furniture.
- Grocery.
- Clothing.
- Food and restaurants.
- Footwear.
- Stationery.
- Automotive parts.
- Medical stores.
- General merchandise.

Regulated or prohibited products must be restricted from delivery until compliant workflows are enabled.

Do not require shopkeepers to maintain detailed product catalogues.

### Shop details page

Display:

- Shop name.
- Photos.
- Category.
- Address and landmark.
- Verification status.
- Opening hours.
- Description.
- Ratings.
- Call button.
- WhatsApp button.
- Place Order button.

Use tel links for phone calls and properly encoded wa.me links for WhatsApp.

Do not implement in-app voice calling, video calling or WebRTC.

## 13. Customer order workflow

A customer should be able to call or message a shopkeeper, discuss availability and then submit an order request.

The order form must support:

- Item name or description.
- Quantity and unit.
- Multiple items.
- Optional product photograph.
- Optional handwritten list photograph.
- Delivery village.
- Delivery address or landmark.
- Optional notes.

Allow free-text ordering for users who do not know exact product names.

Shopkeepers can:

- Accept or reject requests.
- Confirm available quantities.
- Propose alternatives.
- Enter item prices.
- Send a quotation.
- Mark payment receipt acknowledged.
- Mark an order as preparing.
- Mark an order as ready for pickup.

Customers must explicitly accept the latest quotation before the order becomes confirmed.

Use versioned quotations so an accepted price cannot be silently changed.

Once accepted, the customer and seller coordinate payment directly outside the application.

The shopkeeper may share their UPI QR code through WhatsApp.

If prepayment is required, the shopkeeper must acknowledge receipt before permitting pickup. Support mutually agreed cash arrangements only where operationally and legally appropriate.

Do not require the transporter to purchase goods using their own money or collect product payments in the initial release.

Use integer paise for stored monetary amounts.

## 14. Vehicle and transporter registration

Support configurable vehicle categories:

- E-rickshaw.
- Auto-rickshaw.
- Motorcycle.
- Car.
- Pickup vehicle.
- Mini truck.
- Other eligible commercial vehicles.

Collect:

- Vehicle type.
- Vehicle registration number where applicable.
- Driver information.
- Permitted passenger capacity.
- Maximum parcel weight.
- Maximum parcel dimensions.
- Passenger and parcel eligibility.
- Required documents.
- Verification status.

Do not assume every privately owned vehicle is legally eligible for paid transportation.

Eligibility must be enforced by the backend.

Allow a demo environment with clearly labelled fictional verified drivers and vehicles.

For real commercial operation, require applicable permits, insurance, licensing and verification before allowing restricted transport activities.

## 15. Ride publishing

Transporters can publish a ride using a simple three-step workflow.

Step 1: Select origin and destination.

Step 2: Select departure time, vehicle, available seats and parcel availability.

Step 3: Review suggested route and publish.

Allow:

- Passenger-only rides.
- Parcel-only rides.
- Passenger and parcel rides.
- Flexible pickup locations.
- Flexible drop-off locations.
- Intermediate stopping points.
- Maximum acceptable detour.
- Suggested passenger fare.
- Suggested parcel delivery fee.

Prices are agreed directly between the parties and must comply with applicable rules.

Automatically generate actual road routes using Geoapify.

Allow transporters to inspect and modify routes using valid waypoints.

Provide:

- Repeat Last Ride.
- Saved route templates.
- Recurring daily or weekly rides.
- Quick publish.
- Ride history.
- Edit or cancel ride.

Prevent accidental duplicate publication of recurring ride instances.

## 16. Geospatial route matching engine

This is the most important technical feature of the application.

Do not implement ride discovery using only exact origin and destination matching.

Example:

A driver publishes a ride from Raipur Sadat to Najibabad.

A passenger wants to travel from Jogrampuri to Najibabad.

If the driver's actual road route passes through or sufficiently near Jogrampuri, the passenger must be able to discover and book that ride.

The same principle applies to parcels and intermediate drop-off locations.

### Route generation

Integrate Geoapify Routing API.

Retrieve:

- Actual road geometry.
- Route distance.
- Estimated travel duration.
- Route legs.
- Intermediate waypoints.
- Turn or segment information where useful.

Store route geometry using WGS84 / SRID 4326.

Normalize valid route geometries without losing segment ordering.

Store cumulative distance and cumulative estimated travel time along the route.

Use GeoJSON coordinate order consistently: longitude, latitude.

Convert explicitly where external APIs expect a different order.

### Candidate discovery

Use PostgreSQL and PostGIS.

Create GiST spatial indexes and appropriate time/status indexes.

Use ST_DWithin or equivalent indexed spatial queries to identify routes near requested pickup and drop-off points.

Use geography or an appropriate projected coordinate system for meter-based calculations. Never interpret latitude/longitude degrees as metres.

The matching engine must check:

- Pickup is close enough to the route.
- Drop-off is close enough to the route.
- Pickup occurs before drop-off.
- Departure time is compatible.
- Ride has not passed the requested pickup location.
- Passenger or parcel capacity is available for the requested route segment.
- Vehicle is eligible for the requested transport.
- Requested parcel fits the vehicle.
- Actual road detour remains acceptable.

Use ST_LineLocatePoint and cumulative segment positions to determine directional order.

Handle looped routes, repeated coordinates and ambiguous nearest points by evaluating ordered segment candidates rather than blindly selecting a single nearest point.

Use a configurable matching corridor.

Initial candidate-search tolerance can be approximately 1,000 metres for rural routes, but must be configurable by route, vehicle and driver preference.

A nearby straight-line distance is not sufficient proof of accessibility.

Validate actual road access and additional travel distance for shortlisted candidates.

### Route matching ranking

Rank suitable rides using:

- Estimated pickup time.
- Additional road detour.
- Available capacity.
- Agreed or suggested price.
- Transporter reliability.
- Route compatibility.

Avoid unnecessary external API calls.

Cache permitted routing results.

Perform expensive detour calculations only for shortlisted candidates.

Debounce location autocomplete and implement request cancellation.

### Rural location accuracy

External maps may have missing villages, incorrect spellings or incomplete roads.

Implement an internally maintained location registry containing:

- Canonical location name.
- Hindi name.
- English name.
- Alternative spellings.
- District and state.
- Latitude and longitude.
- Source.
- Provider place ID.
- Verification status.
- Landmarks.
- Pickup points.
- Last verification date.

Provide location selection by:

- Search.
- Suggested nearby villages.
- Map pin.
- Browser geolocation with explicit permission.
- Manually selected landmark.

Allow administrators to review missing or incorrectly located villages.

Do not fabricate road routes when the routing provider fails.

Use verified predefined routes and stops as a labelled fallback where available. Otherwise, clearly report that routing is unavailable.

### Market hub expansion

The same route engine must work for any future city or village.

Do not create Najibabad-specific route-matching logic.

## 17. Passenger booking

Allow users to search by:

- Pickup location.
- Destination.
- Preferred departure time.
- Number of passengers.

Display:

- Transporter name.
- Vehicle type.
- Departure time.
- Estimated pickup time.
- Route summary.
- Available seats.
- Suggested fare.
- Rating or reliability.
- Contact action.

Support request-based booking with transporter confirmation.

After the reservation becomes confirmed, display booking details and authorized contact information.

Provide boarding confirmation and trip completion.

### Segment-based seat availability

A vehicle's seats must not be treated as occupied for the entire trip when passengers travel only a portion of the route.

Example:

A vehicle has four seats.

All four are reserved from village A to village B.

Two passengers leave at village B.

Those two seats become available from village B onwards.

Track pickup and drop-off positions for every reservation.

Maintain capacity over overlapping route segments.

Use atomic database transactions, ride-level locking or another correctly implemented concurrency-control mechanism to prevent overbooking.

Reservations must have expiry rules.

Expired, rejected or cancelled reservations must release capacity.

Apply the same principles to parcel weight, volume and count reservations.

Never allow parcel capacity to compromise safe passenger capacity.

## 18. Parcel delivery marketplace

Support two types of delivery requests:

1. Deliver an order placed through Local Bazaar.
2. Send an independent parcel without placing a shop order.

Examples include ordinary spare parts, clothing, documents and packaged goods.

Collect:

- Pickup location.
- Drop-off location.
- Sender and receiver.
- Contact details.
- Parcel description.
- Parcel category.
- Approximate weight.
- Dimensions or size category.
- Handling requirements.
- Ready time.
- Preferred delivery deadline.
- Optional photographs.
- Suggested delivery fee.

Require sender declaration of parcel contents.

Enforce prohibited-goods restrictions.

### Automatic delivery matching

When a shopkeeper marks an order ready for pickup, automatically create or update its delivery requirement.

Search compatible existing rides.

Show the customer recommended transporters without requiring manual navigation to another section.

Also permit manual browsing and selection.

If no suitable ride exists, publish a delivery request that eligible transporters can discover.

Notify suitable transporters when new delivery requests match their routes.

Support direct customer-to-transporter calls after an authorized interaction.

### Assignment

The customer selects a suitable transporter or accepts a transporter offer.

The transporter accepts the parcel and agreed fee.

Reserve parcel capacity through the Ride Service.

Create a delivery assignment only after capacity reservation succeeds.

Prevent multiple active assignments for the same delivery request.

Use expiring reservations and compensating actions for partial failures.

Support multiple independent parcels in the same ride.

## 19. Pickup and delivery verification

Implement separate secure six-digit codes.

### Pickup code

Generate only after:

- The shop order is confirmed.
- The shopkeeper has marked it ready.
- Required payment acknowledgement is present.
- A transporter is assigned.
- Parcel capacity is reserved.

The assigned transporter receives the pickup code.

The shopkeeper verifies it in their authenticated interface before handing over the parcel.

After successful verification, atomically mark the parcel as picked up.

### Delivery code

Generate a different code for the receiver.

The receiver provides the code only after receiving and checking the parcel as reasonably possible.

The transporter enters the code in their authenticated interface.

After successful verification, mark delivery complete.

### Security

Codes must be:

- Generated with a cryptographically secure random generator.
- Bound to the delivery assignment.
- Bound to their specific verification purpose.
- Single-use.
- Time-limited.
- Rate-limited.
- Protected against repeated guessing.
- Stored as protected keyed hashes for verification.
- Never exposed in application logs.

If an authorized user must retrieve an existing code, store it separately using authenticated encryption or implement safe regeneration.

Code regeneration must invalidate older codes.

Reassignment must invalidate all previous assignment codes.

Enforce role-based authorization.

Only the authorized code holder can view the current code.

A successful pickup code must not be accepted as a delivery code.

A delivery code must not be usable before pickup.

Do not provide insecure administrator bypasses.

Document safe emergency resolution procedures with audit trails.

## 20. Order and delivery state machines

Implement explicit server-side state machines.

Order states should include:

- REQUESTED
- QUOTED
- CONFIRMED
- PREPARING
- READY_FOR_PICKUP
- FULFILLED
- REJECTED
- CANCELLED
- EXPIRED
- DISPUTED

Delivery states should include:

- REQUESTED
- MATCHING
- ASSIGNMENT_PENDING
- ASSIGNED
- PICKUP_PENDING
- PICKED_UP
- IN_TRANSIT
- DELIVERED
- CANCELLED
- FAILED
- RETURN_REQUESTED
- RETURN_IN_TRANSIT
- RETURNED
- DISPUTED

Keep order and delivery ownership separate.

The order's customer-facing status can aggregate delivery progress, but the Order Service must not directly overwrite Delivery Service state.

Enforce valid transitions at the backend.

Record actor, timestamp, previous status, new status and reason.

Use optimistic concurrency or transactional locking.

## 21. Cancellation policies

Before order confirmation, either customer or shopkeeper can cancel.

After order confirmation, cancellation requires coordination with the shopkeeper.

After preparation or ready-for-pickup status, use a cancellation request requiring shopkeeper acknowledgement.

If a transporter is assigned, notify all affected parties and release capacity only after cancellation is accepted or otherwise valid under policy.

Once a parcel has been picked up, ordinary cancellation is prohibited.

Support exceptional return, failed delivery and dispute workflows.

If a transporter cancels before pickup, invalidate pickup codes, release capacity and return the delivery request to matching.

If a ride is cancelled before departure, notify affected passengers and delivery customers.

Do not leave reserved capacity permanently locked.

No automatic monetary fines, refunds or platform payment settlements.

Any direct payment refund must be coordinated between the original payer and recipient.

Record reliability-related events without automatically punishing users for legitimate emergencies.

## 22. Notifications

Implement persistent in-app notifications.

Support events including:

- Order received.
- Quotation received.
- Order confirmed.
- Order ready for pickup.
- Matching ride available.
- Passenger booking requested.
- Booking accepted.
- Transporter assigned.
- Pickup confirmed.
- Parcel delivered.
- Cancellation requested.
- Ride cancelled.
- Dispute updated.

Use Firebase Cloud Messaging for optional web push.

Request push permission contextually.

The application must remain fully functional if push notifications are denied or unavailable.

Provide localized Hindi and English notification messages.

Avoid sending duplicate notifications during event retries.

## 23. AWS S3 integration

Reuse existing AWS S3 credentials.

Support:

- Shop photographs.
- Item photographs.
- Packing proof.
- Delivery evidence.
- Authorized verification documents.

Keep the S3 bucket private.

Use presigned upload and download mechanisms with short expiry durations.

Enforce MIME type, file size, file count and object ownership restrictions.

Use unique object keys.

Verify uploaded content before accepting it as a valid attachment.

Strip unnecessary image metadata where possible.

Never expose AWS secret credentials to the browser.

Use AWS SDK credential-chain authentication.

Allow IAM roles in production.

Support separate storage prefixes and access policies for public-facing shop media and sensitive verification documents.

Do not make identity documents publicly accessible.

## 24. Administration dashboard

Create a protected administrative dashboard.

Include:

- Market hub management.
- Village and landmark management.
- Geographical service-area configuration.
- Location correction.
- Shop approval.
- Transporter approval.
- Vehicle eligibility.
- Category management.
- Prohibited parcel policies.
- User management.
- Ride monitoring.
- Order and delivery monitoring.
- Complaints and disputes.
- Cancellation analytics.
- Audit logs.
- Platform usage analytics.

Display metrics such as:

- Active villages.
- Registered shops.
- Active transporters.
- Published rides.
- Passenger bookings.
- Delivery requests.
- Match success rate.
- Completed deliveries.
- Cancellation rate.
- Average delivery fee.
- Average matching time.

Do not fabricate metrics.

Estimated customer savings must be clearly labelled and calculated from documented assumptions.

## 25. Database design

Create normalized schemas for relevant domains.

Major entities:

- User
- UserCredential
- UserRole
- MarketHub
- ServiceArea
- Location
- LocationAlias
- Landmark
- Shop
- ShopCategory
- ShopImage
- ShopVerification
- Order
- OrderItem
- Quotation
- QuotationItem
- OrderStatusHistory
- Vehicle
- TransporterProfile
- Ride
- RideRoute
- RideStop
- RecurringRideTemplate
- RideBooking
- CapacityReservation
- DeliveryRequest
- DeliveryOffer
- DeliveryAssignment
- VerificationCode
- Notification
- DeviceToken
- Review
- Complaint
- Dispute
- AuditLog
- OutboxEvent
- ProcessedEvent

Use appropriate UUID identifiers, unique constraints, indexes, timestamps and ownership fields.

Cross-service identifiers are logical references rather than cross-service database foreign keys.

Generate reproducible migrations.

Never rely on automatically synchronizing production schemas.

## 26. Distributed communication and consistency

Use REST for synchronous operations requiring immediate responses.

Use RabbitMQ for asynchronous domain events.

Implement a transactional outbox pattern.

Each event must contain:

- Unique event ID.
- Event type.
- Schema version.
- Aggregate ID.
- Timestamp.
- Correlation ID.
- Payload.

Support at-least-once delivery with idempotent consumers.

Implement:

- Retry policies.
- Exponential backoff.
- Dead-letter queues.
- Event deduplication.
- Transactional inbox or processed-event records.
- Reconciliation jobs.
- Reservation expiry.
- Compensating transactions.

For distributed workflows, use explicit saga orchestration where necessary.

Example:

Order ready for pickup → delivery request created → matching candidates discovered → transporter selected → parcel capacity reserved → assignment confirmed → pickup code issued.

Handle failures at every stage without losing orders or permanently locking capacity.

The system must not assume that a message is delivered exactly once.

## 27. Security requirements

Implement:

- Firebase token verification.
- Role-based access control.
- Resource ownership checks.
- Object-level authorization.
- Input validation.
- Rate limiting.
- SQL injection protection.
- XSS protection.
- Appropriate CSRF protection.
- CORS restrictions.
- Secure session handling.
- Private S3 storage.
- Service-to-service authentication.
- Secure secret management.
- Sensitive-data redaction.
- Administrative audit logs.

Do not trust identity, roles, prices, capacities or status values supplied by the frontend.

Recheck authorization in the owning service.

Never expose internal services directly to the public internet.

Never include production secrets in Git commits, frontend bundles, Docker images, test fixtures or application logs.

Implement privacy controls for location information and phone numbers.

Collect the minimum required personal data.

Include account deletion and appropriate data retention mechanisms.

## 28. PWA and performance

Make the web application installable.

Provide:

- Web app manifest.
- Application icons.
- Service worker.
- Responsive layouts.
- Offline fallback page.
- Cached non-sensitive static assets.
- Draft recovery for appropriate forms.
- Image compression.
- Lazy loading.
- Pagination.
- Optimized search.
- Network retry indicators.

Do not cache private API responses, authentication credentials, verification codes or sensitive personal documents through the service worker.

Never show a booking or order as successfully confirmed until the backend confirms it.

The application must remain usable on slow mobile connections and lower-end Android devices.

Maps should be loaded on demand rather than blocking the homepage.

## 29. Development environment and demo

Create Docker Compose configuration for:

- PostgreSQL with PostGIS.
- Redis.
- RabbitMQ.
- All backend microservices.
- API Gateway.
- Frontend, where appropriate.

Provide reproducible database initialization and migration commands.

Include .env.example files containing placeholders only.

Implement clearly separated development, test and production configurations.

Support Firebase Auth Emulator or documented Firebase test phone numbers.

Create deterministic mock mapping responses only for automated tests and explicitly labelled demo mode.

Production mode must use real provider integrations.

Seed a realistic demo environment featuring:

- Najibabad market hub.
- Verified geographical locations where available.
- Fictional shops across multiple categories.
- Fictional transporters.
- Multiple rides.
- Intermediate ride stops.
- Pending and completed orders.
- Passenger reservations.
- Delivery requests.

Clearly distinguish fictional business and user data from real geographical data.

Do not contact real businesses or individuals automatically.

Provide an end-to-end demo scenario:

1. Customer registers and logs in.
2. Customer discovers a tractor parts shop.
3. Customer places an order.
4. Seller sends a quotation.
5. Customer accepts.
6. Seller acknowledges direct payment.
7. Seller marks order ready.
8. Transporter publishes a compatible ride.
9. System discovers the ride.
10. Customer selects the transporter.
11. Transporter accepts.
12. Shopkeeper verifies pickup code.
13. Parcel moves to in-transit status.
14. Customer receives the parcel.
15. Transporter verifies delivery code.
16. Order completes.
17. Customer submits a review.

Also demonstrate:

- Passenger booking from an intermediate village.
- Rejection of reverse-direction matching.
- Reuse of seats after intermediate drop-off.
- Multiple parcels on the same ride.
- Ride cancellation and rematching.

## 30. Testing requirements

Write comprehensive unit, integration and end-to-end tests.

Mandatory tests include:

- OTP registration.
- Password login.
- Password reset authorization.
- Expired authentication sessions.
- Unauthorized resource access.
- Shop registration.
- Order quotation revisions.
- Invalid order state transitions.
- Intermediate village matching.
- Opposite-direction rejection.
- Off-route location rejection.
- Incorrect coordinate order.
- Looped route matching.
- Simultaneous passenger bookings.
- Segment-based seat reuse.
- Parcel capacity limits.
- Simultaneous delivery assignment attempts.
- Reservation expiry.
- Pickup code validation.
- Wrong-role verification attempts.
- Expired code rejection.
- Replayed code rejection.
- Delivery verification before pickup.
- Cancellation after pickup.
- Ride cancellation and delivery rematching.
- Duplicate event processing.
- Microservice failure recovery.
- Unauthorized S3 attachment access.
- Hindi and English interface coverage.
- Mobile viewport usability.

Run type checking, linting, unit tests, integration tests and production builds.

Do not claim tests have passed unless they have actually been executed.

## 31. Deployment strategy

Design services to be independently deployable.

For initial development and hackathon demonstrations, Docker Compose is sufficient.

For eventual AWS production deployment, prepare a documented path using:

- ECS/Fargate for independently scalable backend containers.
- ECR for container images.
- Application Load Balancer.
- RDS PostgreSQL with PostGIS.
- ElastiCache for Redis or compatible managed cache.
- Managed RabbitMQ or Amazon MQ.
- S3.
- Secrets Manager.
- CloudWatch and OpenTelemetry.
- Private networking and appropriate security groups.

Do not provision paid AWS infrastructure without explicit approval.

Provide infrastructure configuration or deployment documentation.

Use the ap-south-1 AWS region unless configured otherwise.

Keep services stateless where possible to support horizontal scaling.

## 32. Implementation priority

Build in the following order.

Phase 1: Foundation

- Monorepo.
- Microservice configuration.
- Database migrations.
- Gateway.
- Authentication.
- Localization.
- Mobile application shell.

Phase 2: Local Bazaar

- Shop registration.
- Shop discovery.
- Shop details.
- Order requests.
- Quotations.
- Order confirmation.

Phase 3: Ride Network

- Vehicles.
- Ride publishing.
- Geoapify integration.
- PostGIS matching.
- Intermediate stops.
- Passenger bookings.
- Segment-based capacity.

Phase 4: Delivery Network

- Parcel requests.
- Automatic matching.
- Transporter assignment.
- Pickup and delivery codes.
- Order and delivery integration.
- Cancellation handling.

Phase 5: Reliability and operations

- Notifications.
- Admin dashboard.
- Trust and safety.
- Automated tests.
- PWA.
- Demo seed.
- Deployment documentation.

Implement complete vertical workflows early instead of building many disconnected screens.

If any non-core feature cannot be completed, explicitly document its status. Do not hide missing functionality behind fake success messages.

## 33. Required environment configuration

Reuse these existing variables:

```env
S3_REGION=ap-south-1
S3_BUCKET=sheharmitra
S3_ENDPOINT=
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=

GEOCODING_PROVIDER=geoapify
GEOAPIFY_API_KEY=

FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY=
```

Add required Firebase frontend configuration, database connection URLs, RabbitMQ, Redis, service authentication, verification-code protection and deployment settings.

Use a separately restricted public Geoapify map key.

Cloudflare TURN is not required.

Implement environment validation at startup.

Clearly distinguish:

- Mandatory variables.
- Optional variables.
- Public frontend variables.
- Sensitive backend variables.
- Automatically generated local credentials.
- Production-only variables.

At the end of implementation, provide a complete credential setup guide with exact dashboard navigation, required services, configuration instructions and example environment files.

## 34. Final delivery requirements

Deliver a working application rather than just source-code suggestions.

Include:

1. Complete repository.
2. Database migrations.
3. Independent microservices.
4. Responsive frontend.
5. Hindi and English localization.
6. Real Firebase authentication.
7. Real Geoapify routing.
8. Real S3 integration.
9. Geospatial matching.
10. Passenger and parcel booking.
11. Secure pickup and delivery verification.
12. Admin dashboard.
13. Docker Compose.
14. Environment templates.
15. Test suite.
16. Swagger/OpenAPI documentation.
17. Architecture documentation.
18. Database entity relationship documentation.
19. Sequence diagrams for critical workflows.
20. Deployment guide.
21. Demo credentials and demo instructions.
22. Known limitations and unfinished work report.

The README must explain precisely how to install dependencies, populate environment variables, start infrastructure, run migrations, seed data, start the application and run tests.

Before declaring the application complete, verify the end-to-end flow and inspect the mobile interface.

The most important requirement is that the two marketplaces work independently and together.

Do not compromise route-matching accuracy, security, ease of use or transactional consistency for superficial features.

Build SEVAK (सेवक) as the digital infrastructure connecting villages to nearby cities.