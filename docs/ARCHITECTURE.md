# SEVAK (सेवक)

## Implementation plan

1. Establish the pnpm workspace, service boundaries, migrations and local infrastructure.
2. Connect phone identity, shop discovery and versioned orders through the public gateway.
3. Connect verified vehicles, provider routes and segment reservations.
4. Coordinate parcel assignment, handover, delivery and cancellation.
5. Exercise these workflows, check the mobile interface and document deployment and open items.

## System design

The browser talks to the Next.js application and the versioned API gateway. Eight private NestJS services own separate PostgreSQL databases and credentials. Public requests carry a Firebase ID token. The gateway verifies it and signs the user context for the specific internal request. Owning services check the actor, resource and allowed state change. Application roles on a new account do not grant staff privileges.

| Service | Owns |
| --- | --- |
| Identity | Verified phone, credentials, language, village and account status |
| Bazaar | Shops, categories, listings and public contact consent |
| Order | Requests, line items, quotations, payment acknowledgements and order history |
| Ride | Vehicles, trips and capacity holds for overlapping route segments |
| Geospatial | Market hubs, locations, road geometry and ordered route segments |
| Delivery | Parcel requests, offers, assignments, pickup and delivery codes |
| Notification | Inbox, read state and push preferences |
| Trust and safety | Eligibility decisions, complaints, moderation and audit records |

Domain writes and their outbox events share a transaction. Consumers deduplicate by event ID. Capacity reservations serialize on the trip row. Monetary amounts use integer paise. All timestamps use UTC. Infrastructure credentials, private documents and verification codes stay outside the browser except when disclosure is specifically authorized.

```mermaid
sequenceDiagram
  participant Customer
  participant Order
  participant Delivery
  participant Ride
  Customer->>Order: Accept current quotation
  Order-->>Delivery: Order ready with pickup and destination
  Customer->>Delivery: Choose transporter offer
  Delivery->>Ride: Reserve parcel capacity for assignment
  Ride-->>Delivery: Hold confirmed
  Delivery-->>Customer: Assignment confirmed
  Delivery->>Delivery: Verify seller pickup and receiver handoff
  Delivery-->>Order: Delivery completed
```
