# Critical workflows

## Phone and password authentication

```mermaid
sequenceDiagram
  participant Browser
  participant Firebase
  participant Gateway
  participant Identity
  Browser->>Firebase: Phone verification with reCAPTCHA
  Firebase-->>Browser: ID token
  Browser->>Gateway: Registration with ID token
  Gateway->>Firebase: Verify token and account state
  Gateway->>Identity: Signed actor context
  Identity->>Identity: Persist profile and Argon2id hash
  Browser->>Identity: Password login through gateway
  Identity->>Firebase: Create custom token for existing UID
  Identity-->>Browser: Custom token
  Browser->>Firebase: Sign in with custom token
```

## Capacity and retry

```mermaid
sequenceDiagram
  participant Delivery
  participant Ride
  participant PostgreSQL
  Delivery->>Ride: Reserve with assignment ID as request key
  Ride->>PostgreSQL: Lock trip and inspect overlapping reservations
  PostgreSQL-->>Ride: Available capacity
  Ride->>PostgreSQL: Insert reservation with unique request key
  Ride-->>Delivery: Reservation ID
  Delivery->>Delivery: Persist assignment and codes
  Note over Delivery,Ride: A retry with the same key retrieves the reservation
```

## Cancellation before handover

```mermaid
sequenceDiagram
  participant Customer
  participant Order
  participant Seller
  participant Delivery
  participant Ride
  Customer->>Order: Request cancellation
  Order-->>Seller: Await acknowledgement
  Seller->>Order: Approve cancellation
  Order->>Delivery: Cancel linked parcel
  Delivery->>Ride: Release reservation
  Ride-->>Delivery: Released or rejected after handover
  Delivery->>Delivery: Invalidate assignment codes
  Delivery-->>Order: Cancellation accepted
  Order-->>Customer: Cancelled
```
