# Database ownership

Each row belongs to a single service database. References across services use UUIDs. The migration files enforce local foreign keys and uniqueness.

```mermaid
erDiagram
  Profile ||--|| Credential : owns
  Purchase ||--|{ PurchaseItem : contains
  Purchase ||--o{ Quote : versions
  Purchase ||--o{ StateChange : records
  Vehicle ||--o{ Trip : carries
  Trip ||--o{ Reservation : allocates
  Trip ||--o| RouteTemplate : saved
  Road ||--o{ Trip : reused
  Attachment ||--o| DemoMedia : emulator_only
  Road ||--|{ road_segment : indexes
  Parcel ||--o{ Offer : receives
  Offer ||--o{ Assignment : selects
  Assignment ||--|{ Code : protects
  Parcel ||--o{ ParcelChange : records
```

A reservation stores normalized start and end positions along a route. Capacity checks include only overlapping intervals and valid pending, confirmed or boarded reservations. Ride-level advisory locks serialize capacity changes.

A quotation records its revision, immutable lines, total in paise and prepayment requirement. Accepting a quotation requires its current revision. State-change rows record the actor, previous state, next state, reason and timestamp.

The delivery database enforces one active assignment per parcel. Pickup and delivery codes are separate keyed hashes. The encrypted copy permits authorized retrieval. Each code stores its purpose, expiry, attempt counter and single-use state.

Each service has an Outbox and Processed table. An outbox write commits with its domain changes. Consumers insert the event ID and apply their local changes in one transaction.
