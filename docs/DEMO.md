# Demo walkthrough

Open separate browser profiles for the customer, shopkeeper and driver. Sign in using the emulator credentials in the README. All businesses and users are fictional.

1. As the customer, open Local Bazaar and the demo tractor-parts shop. Request a fan belt and select Jalalabad as the destination.
2. As the seller, open Activity → Orders, enter a unit price and send a quotation.
3. As the customer, accept the latest quotation. Coordinate direct payment with the seller.
4. As the seller, acknowledge receipt if prepayment was requested, start preparation and mark the order ready.
5. As the driver, open Post a ride. Choose Najibabad as the origin, Jalalabad as the destination and add Najibabad Junction as an intermediate stop. Choose the fictional verified vehicle and a departure later today in Indian time. Include at least one parcel and enough weight and space. Inspect the route and publish. You can also use a seeded departure.
6. As the customer, open the ready order or Activity → Deliveries, declare the contents and dimensions, and select a matching ride.
7. As the driver, accept the parcel and agreed fee. The service reserves parcel capacity before issuing the pickup code.
8. As the driver, show the pickup code to the seller. As the seller, verify it before handing over the goods.
9. As the driver, start delivery. As the customer, retrieve the delivery code after pickup and provide it after receiving the goods.
10. As the driver, verify the delivery code. The order becomes fulfilled through the delivery event. The customer can review the shop.

For passenger bookings, search from Najibabad Junction to Jalalabad, select a ride and request a seat. The driver accepts it in Activity → Bookings. Reservations cover the requested part of the route.

Test reverse-direction rejection by swapping origin and destination. The saved demo fixture contains the forward route. Test cancellation before pickup through the order cancellation request and seller approval, or by cancelling the trip before departure.

The fixture uses public locations and road geometry from OpenStreetMap through OSRM. The fixture includes the source URL and attribution. Live routing uses Geoapify. [OpenStreetMap attribution](https://www.openstreetmap.org/copyright).
