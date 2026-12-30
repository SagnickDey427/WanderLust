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