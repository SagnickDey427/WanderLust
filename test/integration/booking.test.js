process.env.SECRET = "test-session-secret";

const { after, before, beforeEach, test } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const request = require("supertest");
const { MongoMemoryServer } = require("mongodb-memory-server");

const createApp = require("../../app.js");
const User = require("../../models/user.js");
const Listing = require("../../models/listing.js");
const Booking = require("../../models/booking.js");

const username = "login-test-user";
const password = "test-password-123";

let mongo;
let app;

before(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    app = createApp(); // No sessionStore means Express uses its in-memory store.
});

beforeEach(async () => {
    await Booking.deleteMany({});
    await Listing.deleteMany({});
    await User.deleteMany({});
});

after(async () => {
    await mongoose.disconnect();
    await mongo.stop();
});

async function createUser({
    username = "test-user",
    email = `${username}@example.test`,
    password = "test-password-123"
} = {}) {
    const user = await User.register(
        new User({ username, email }),
        password
    );

    return { user, password };
}

async function createListing({
    owner,
    price = 100,
    maxGuests = 4,
    isActive = true
}) {
    return await Listing.create({
        title: "Test Beach House",
        description: "A place for integration testing",
        price,
        location: "Test Location",
        country: "Test Country",
        owner: owner._id,
        maxGuests,
        isActive,
        geometry: {
            type: "Point",
            coordinates: [88.3639, 22.5726]
        }
    });
}

async function loginAgent(username, password) {
    const agent = request.agent(app);
    await agent
        .post("/login")
        .type("form")
        .send({ username, password })
        .expect(302)
        .expect("Location", "/listings");
    return agent;
}

async function createPendingBooking({ listing, guest, host, checkIn, checkOut }) {
    return await Booking.create({
        listing: listing._id,
        guest: guest._id,
        host: host._id,
        checkIn: new Date(checkIn),
        checkOut: new Date(checkOut),
        guestCount: 2,
        pricePerNight: listing.price,
        totalPrice: listing.price * (
            (new Date(checkOut) - new Date(checkIn)) / (1000 * 60 * 60 * 24)
        ),
        status: "pending"
    });
}

test("authenticated user creates booking", async () => {
    await createUser({
        username,
        email: "login-test@example.test",
        password
    });

    const { user: host } = await createUser({
        username: "booking-host",
        email: "booking-host@example.test",
        password: "host-password-123"
    });

    const listing = await createListing({ owner: host });

    const agent = request.agent(app);
    await agent
        .post("/login")
        .type("form")
        .send({ username, password })
        .expect(302)
        .expect("Location", "/listings");

    await agent
        .post(`/listings/${listing._id}/bookings`)
        .type("form")
        .send({
            guestCount: "2",
            checkIn: "2027-01-10",
            checkOut: "2027-01-13"
        })
        .expect(302)
        .expect("Location", `/listings/${listing._id}`);

    const booking = await Booking.findOne({ listing: listing._id });
    assert.ok(booking);
    assert.equal(booking.guest.toString(), (await User.findOne({ username }))._id.toString());
    assert.equal(booking.host.toString(), host._id.toString());
    assert.equal(booking.guestCount, 2);
    assert.equal(booking.pricePerNight, 100);
    assert.equal(booking.totalPrice, 300);
    assert.equal(booking.status, "pending");
});

test("Unauthorised user tries to book", async () => {
    const { user: host } = await createUser({
        username: "booking-host",
        email: "booking-host@example.test",
        password: "host-password-123"
    });

    const listing = await createListing({ owner: host });

    const agent = request.agent(app);
    await agent
        .post(`/listings/${listing._id}/bookings`)
        .type("form")
        .send({
            guestCount: "2",
            checkIn: "2027-01-10",
            checkOut: "2027-01-13"
        })
        .expect(302)
        .expect("Location", `/login`);

});

test("conflicting booking dates are rejected", async () => {
    await createUser({
        username,
        email: "login-test@example.test",
        password
    });

    const { user: host } = await createUser({
        username: "booking-host",
        email: "booking-host@example.test",
        password: "host-password-123"
    });

    const listing = await createListing({ owner: host });

    const agent = request.agent(app);
    await agent
        .post("/login")
        .type("form")
        .send({ username, password })
        .expect(302)
        .expect("Location", "/listings");

    await agent
        .post(`/listings/${listing._id}/bookings`)
        .type("form")
        .send({
            guestCount: "2",
            checkIn: "2027-01-10",
            checkOut: "2027-01-13"
        })
        .expect(302)
        .expect("Location", `/listings/${listing._id}`);

    const booking = await Booking.findOne({ listing: listing._id });
    assert.ok(booking);
    assert.equal(booking.guest.toString(), (await User.findOne({ username }))._id.toString());
    assert.equal(booking.host.toString(), host._id.toString());
    assert.equal(booking.guestCount, 2);
    assert.equal(booking.pricePerNight, 100);
    assert.equal(booking.totalPrice, 300);
    assert.equal(booking.status, "pending");

    await agent
        .post(`/listings/${listing._id}/bookings`)
        .type("form")
        .send({
            guestCount: "2",
            checkIn: "2027-01-12",
            checkOut: "2027-01-14"
        })
        .expect(400)
        .expect(/The requested dates conflict with an existing booking/);

    assert.equal(await Booking.countDocuments({ listing: listing._id }), 1);
});

test("adjacent booking dates are allowed", async () => {
    await createUser({
        username,
        email: "login-test@example.test",
        password
    });

    const { user: host } = await createUser({
        username: "booking-host",
        email: "booking-host@example.test",
        password: "host-password-123"
    });

    const listing = await createListing({ owner: host });

    const agent = request.agent(app);
    await agent
        .post("/login")
        .type("form")
        .send({ username, password })
        .expect(302)
        .expect("Location", "/listings");

    await agent
        .post(`/listings/${listing._id}/bookings`)
        .type("form")
        .send({
            guestCount: "2",
            checkIn: "2027-01-10",
            checkOut: "2027-01-13"
        })
        .expect(302)
        .expect("Location", `/listings/${listing._id}`);

    await agent
        .post(`/listings/${listing._id}/bookings`)
        .type("form")
        .send({
            guestCount: "2",
            checkIn: "2027-01-13",
            checkOut: "2027-01-15"
        })
        .expect(302)
        .expect("Location", `/listings/${listing._id}`);

    assert.equal(await Booking.countDocuments({ listing: listing._id }), 2);
});

test("no of guests exceed max allowed guests", async () =>{
    await createUser({
        username,
        email: "login-test@example.test",
        password
    });

    const { user: host } = await createUser({
        username: "booking-host",
        email: "booking-host@example.test",
        password: "host-password-123"
    });

    const listing = await createListing({ owner: host });

    const agent = request.agent(app);
    await agent
        .post("/login")
        .type("form")
        .send({ username, password })
        .expect(302)
        .expect("Location", "/listings");

    await agent
        .post(`/listings/${listing._id}/bookings`)
        .type("form")
        .send({
            guestCount: "6",
            checkIn: "2027-01-10",
            checkOut: "2027-01-13"
        })
        .expect(400)
        .expect(/Guest count must be a valid integer within the listing&#39;s guest limit/)
    assert.equal(await Booking.countDocuments({ listing: listing._id }), 0);
});

test("host decisions enforce ownership, pending state, cutoff, and date conflicts", async () => {
    const { user: guest } = await createUser({ username: "decision-guest" });
    const { user: host } = await createUser({ username: "decision-host" });
    const { user: otherUser } = await createUser({ username: "decision-other" });
    const listing = await createListing({ owner: host });
    const booking = await createPendingBooking({
        listing,
        guest,
        host,
        checkIn: "2099-05-10",
        checkOut: "2099-05-12"
    });
    const conflictingBooking = await createPendingBooking({
        listing,
        guest: otherUser,
        host,
        checkIn: "2099-05-11",
        checkOut: "2099-05-13"
    });

    const guestAgent = await loginAgent("decision-guest", "test-password-123");
    await guestAgent
        .post(`/bookings/${booking._id}/accept`)
        .expect(403);

    const hostAgent = await loginAgent("decision-host", "test-password-123");
    await hostAgent
        .post(`/bookings/${booking._id}/accept`)
        .expect(409)
        .expect(/conflict with another active booking/);
    assert.equal((await Booking.findById(booking._id)).status, "pending");

    await Booking.findByIdAndDelete(conflictingBooking._id);
    await hostAgent
        .post(`/bookings/${booking._id}/accept`)
        .expect(302)
        .expect("Location", `/listings/${listing._id}`);
    assert.equal((await Booking.findById(booking._id)).status, "confirmed");
    await hostAgent
        .post(`/bookings/${booking._id}/reject`)
        .expect(409);

    const rejectedBooking = await createPendingBooking({
        listing,
        guest,
        host,
        checkIn: "2099-06-10",
        checkOut: "2099-06-12"
    });
    await hostAgent
        .post(`/bookings/${rejectedBooking._id}/reject`)
        .expect(302);
    assert.equal((await Booking.findById(rejectedBooking._id)).status, "rejected");

    const expiredBooking = await createPendingBooking({
        listing,
        guest,
        host,
        checkIn: "2020-06-10",
        checkOut: "2020-06-12"
    });
    await hostAgent
        .post(`/bookings/${expiredBooking._id}/accept`)
        .expect(409)
        .expect(/decision window has expired/);
    assert.equal((await Booking.findById(expiredBooking._id)).status, "pending");
});

test("guest edits pending booking safely and can only cancel it while pending", async () => {
    const { user: guest } = await createUser({ username: "edit-guest" });
    const { user: host } = await createUser({ username: "edit-host" });
    const { user: otherUser } = await createUser({ username: "edit-other" });
    const listing = await createListing({ owner: host, price: 125, maxGuests: 4 });
    const booking = await createPendingBooking({
        listing,
        guest,
        host,
        checkIn: "2099-07-10",
        checkOut: "2099-07-12"
    });
    const conflictingBooking = await createPendingBooking({
        listing,
        guest: otherUser,
        host,
        checkIn: "2099-07-20",
        checkOut: "2099-07-22"
    });

    const guestAgent = await loginAgent("edit-guest", "test-password-123");
    await guestAgent
        .put(`/bookings/${booking._id}`)
        .type("form")
        .send({ checkIn: "2099-07-19", checkOut: "2099-07-21", guestCount: "3" })
        .expect(409);
    await guestAgent
        .put(`/bookings/${booking._id}`)
        .type("form")
        .send({ checkIn: "2099-02-30", checkOut: "2099-07-25", guestCount: "3" })
        .expect(400);
    await guestAgent
        .put(`/bookings/${booking._id}`)
        .type("form")
        .send({ checkIn: "2099-07-10", checkOut: "2099-07-10", guestCount: "3" })
        .expect(400);
    await guestAgent
        .put(`/bookings/${booking._id}`)
        .type("form")
        .send({ checkIn: "2099-07-10", checkOut: "2099-07-13", guestCount: "5" })
        .expect(400);

    const otherAgent = await loginAgent("edit-other", "test-password-123");
    await otherAgent
        .put(`/bookings/${booking._id}`)
        .type("form")
        .send({ checkIn: "2099-07-10", checkOut: "2099-07-13", guestCount: "3" })
        .expect(403);

    await guestAgent
        .put(`/bookings/${booking._id}`)
        .type("form")
        .send({ checkIn: "2099-07-10", checkOut: "2099-07-13", guestCount: "3" })
        .expect(302)
        .expect("Location", `/listings/${listing._id}`);
    const updatedBooking = await Booking.findById(booking._id);
    assert.equal(updatedBooking.guestCount, 3);
    assert.equal(updatedBooking.totalPrice, 375);

    await guestAgent
        .post(`/bookings/${booking._id}/cancel`)
        .expect(302);
    assert.equal((await Booking.findById(booking._id)).status, "cancelled");
    await guestAgent
        .post(`/bookings/${booking._id}/cancel`)
        .expect(409);
    assert.ok(await Booking.findById(conflictingBooking._id));
});

test("guests and hosts see separate booking lists and authorized detail pages", async () => {
    const { user: guest } = await createUser({ username: "details-guest" });
    const { user: host } = await createUser({ username: "details-host" });
    const listing = await createListing({ owner: host });
    const booking = await createPendingBooking({
        listing,
        guest,
        host,
        checkIn: "2099-08-10",
        checkOut: "2099-08-12"
    });
    const guestAgent = await loginAgent("details-guest", "test-password-123");
    const hostAgent = await loginAgent("details-host", "test-password-123");

    await guestAgent
        .get("/bookings")
        .expect(200)
        .expect(/Your bookings/)
        .expect(/Test Beach House/)
        .expect(/href="\/bookings\/guest"/)
        .expect(/href="\/bookings\/host"/);
    await guestAgent
        .get("/bookings/guest")
        .expect(200)
        .expect(/Your bookings/);
    await hostAgent
        .get("/bookings/host")
        .expect(200)
        .expect(/Guest booking requests/)
        .expect(/details-guest/);
    await guestAgent
        .get(`/bookings/${booking._id}/guest`)
        .expect(200)
        .expect(/details-host/)
        .expect(/Update your request/);
    await hostAgent
        .get(`/bookings/${booking._id}/host`)
        .expect(200)
        .expect(/details-guest/)
        .expect(/Accept booking/);
    await guestAgent
        .get(`/bookings/${booking._id}/host`)
        .expect(403);
    await hostAgent
        .get(`/bookings/${booking._id}/guest`)
        .expect(403);
});