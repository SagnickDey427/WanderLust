# It is a general guide doc to explain concepts in this project.

## How does passport helps in authentication
Passport works alongwith express-session . 
- User logs in , passport validates the user credentials.
- If they are ok, then passport adds the user mongoose objectId to the current session using .serialise() method.
- On next HTTP request, then passport reads the id from there and fetched the user details from db.
- Then saves the user doc as req.user using .deserialise() method.

# Implementing Booking system 🎟️
Here are some architechtural decisions.
- Separate booking schema design -- because booking is a separate entity , plus we want  to prevent it being dependent on other models for better query effic and less db load.
- listing deactivation and deletion two separates -- deactivation prevents future bookings , current pending bookings from being accepted, while confirmed and past bookings preserve , prevent users from searching it by seartch or by direct url. We will omplement these two separately.

## Booking schema :
- guestCount must be validated twice : once during booking request creation , and again before host confirms . ( because host might just change the maxGuests of that listing before confirming)
- some listing details might get aded later in the booking schema , just to preserve the details in case listing details change after booking or gets deleted, like listing Title, listing location etc.