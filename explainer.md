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
- POST listings/:id/bookings  to create a new booking 
- Viewers can only see listings which are active ( isActive is true) 
- Disactivated 

## Booking schema :
- guestCount must be validated twice : once during booking request creation , and again before host confirms . ( because host might just change the maxGuests of that listing before confirming)
- some listing details might get aded later in the booking schema , just to preserve the details in case listing details change after booking or gets deleted, like listing Title, listing location etc.

## Routes : 
POST /listings/:id/bookings : To create a new booking

GET /bookings/host : get all bookings in host listings
GET /bookings/:id/host : Show the host a particular booking
POST bookings/:id/accept(OR reject) : to accept or reject the booking

GET /bookings/guest : get all bookings done by me
GET /bookings/:id/guest : Show the guest a particular bookingup
POST /bookings/:id/cancel: to cancel a booking
PUT /bookings/:id : edit a booking 



# Testing 🧪 
- All tests are in ` test/ ` folder .  uses : node-js built-in tester, Supertest : agent that sends http requests , mongo in-memory server : temp in-memory db for our testing
- Testing login route : We will use mongo in-memory db instead of real cloud db and supertest agent to preserve the login session. Use a test-only SECRET for login testing.
- Backend-generated html resp is tested by .expect(/.../) where different parts of the html resp goes in the expect()
- For browser-based ui testing , we can use playwright/ cyprus
 |-- before() : Initialise the mongo memory server (locally) , connect with it , initialise the app ( but do not start the server , or connect to the prod db)
 |-- beforeEach() : before each test running, clear the User model , register the username , password first , then only we can try login.
 |-- after() : after all tests are executed , disconnect and stop the server.
- booking.test.js : 
In `booking.test.js`, I added three integration tests:

- **Host decisions:** verifies only the host can accept/reject; overlapping active bookings block acceptance; acceptance and rejection update status; confirmed bookings can’t be rejected; and hosts can’t decide after check-in.
- **Guest edits and cancellation:** checks conflict detection, invalid calendar dates, checkout-before-checkin, and guest-limit validation; verifies another user can’t edit the booking; confirms a valid edit updates the guest count and total price; and verifies cancellation works only once while pending.
- **Role-specific lists and details:** verifies guest and host lists render separately, both guest-list URLs work, the navbar links appear, each participant can view their own detail page, and the other role is denied access.

**Refactor decisions:** I added `loginAgent` to reuse real authenticated sessions and `createPendingBooking` to seed known booking states directly. This keeps the tests focused on the lifecycle behavior rather than repeating setup or depending on unrelated booking-creation behavior. The tests assert HTTP responses as well as persisted database state. All 13 tests pass.



# One architechtural point : - I have designed the accept controllers such that if there are conflicting bookings , then neither can be accepted  i.e. for 10 conflicting bookings , we will have to reject 9 first only then accepting 1 is possible.