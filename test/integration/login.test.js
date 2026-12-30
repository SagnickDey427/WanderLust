// Set a test-only session secret before creating the app.
process.env.SECRET = "test-session-secret";

const { after, before, beforeEach, test } = require("node:test");
const mongoose = require("mongoose");
const request = require("supertest");
const { MongoMemoryServer } = require("mongodb-memory-server");

const createApp = require("../../app.js");
const User = require("../../models/user.js");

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
  await User.deleteMany({});
  await User.register(
    new User({ username, email: "login-test@example.test" }),
    password
  );
});

after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

test("valid username and password log in", async () => {
  const agent = request.agent(app);

  await agent
    .post("/login")
    .type("form")
    .send({ username, password })
    .expect(302)
    .expect("Location", "/listings");

  // This page requires authentication. The agent should retain the session cookie.
  await agent
    .get("/listings/new")
    .expect(200);
});

test("wrong password does not log the user in", async () => {
  const agent = request.agent(app);

  await agent
    .post("/login")
    .type("form")
    .send({ username, password: "wrong-password" })
    .expect(302)
    .expect("Location", "/login");

  await agent
    .get("/listings/new")
    .expect(302)
    .expect("Location", "/login");
});

test("unknown username is rejected", async () => {
  await request(app)
    .post("/login")
    .type("form")
    .send({ username: "no-such-user", password })
    .expect(302)
    .expect("Location", "/login");
});

test("missing username or password is rejected", async () => {
  for (const credentials of [
    { password },
    { username }
  ]) {
    await request(app)
      .post("/login")
      .type("form")
      .send(credentials)
      .expect(302)
      .expect("Location", "/login");
  }
});

test("returns to a protected page after login", async () => {
  const agent = request.agent(app);

  await agent
    .get("/listings/new")
    .expect(302)
    .expect("Location", "/login");

  await agent
    .post("/login")
    .type("form")
    .send({ username, password })
    .expect(302)
    .expect("Location", "/listings/new");

  await agent
    .get("/listings/new")
    .expect(200);
});