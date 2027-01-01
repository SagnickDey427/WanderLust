const express = require('express');
const path = require("path");
const methodOverride = require("method-override");
const ejsMate = require('ejs-mate');
const ExpressError = require("./utils/expressError.js");

const listingRouter = require("./routes/listing.js");
const reviewRouter = require("./routes/review.js");
const userRouter = require("./routes/user.js");
const wishlistRouter = require("./routes/wishlist.js");
const bookingRouter = require("./routes/booking.js");

const session = require("express-session");
const flash = require("connect-flash");
const passport = require("passport");
const LocalStrategy = require("passport-local");
const User = require("./models/user.js");

passport.use(new LocalStrategy(User.authenticate()));
passport.serializeUser(User.serializeUser());
passport.deserializeUser(User.deserializeUser());

function createApp({ sessionStore } = {}) {
    const app = express();

    app.set("view engine", "ejs");
    app.set("views", path.join(__dirname, "/views"));
    app.use(express.urlencoded({ extended: true }));
    app.use(express.json());
    app.use(methodOverride("_method"));
    app.engine("ejs", ejsMate);
    app.use(express.static(path.join(__dirname, "/public/styles")));
    app.use(express.static(path.join(__dirname, "/public/scripts")));

    app.get("/", (req, res) => {
        res.redirect("/listings");
    });

    app.use(session({
        store: sessionStore,
        secret: process.env.SECRET,
        resave: false,
        saveUninitialized: true,
        cookie: {
            expires: Date.now() + 7 * 24 * 60 * 60 * 1000,
            maxAge: 7 * 24 * 60 * 60 * 1000,
            httpOnly: true
        }
    }));

    app.use(flash());
    app.use(passport.initialize());
    app.use(passport.session());

    app.use((req, res, next) => {
        res.locals.success = req.flash("success");
        res.locals.error = req.flash("error");
        res.locals.currUser = req.user;
        next();
    });

    app.use("/wishlist", wishlistRouter);
    app.use("/bookings", bookingRouter);
    app.use("/listings", listingRouter);
    app.use("/listings/:id/reviews", reviewRouter);
    app.use("/", userRouter);

    app.get('/favicon.ico', (req, res) => res.status(204).end());
    app.get("/.well-known/appspecific/com.chrome.devtools.json", (req, res) => {
        res.status(204).end();
    });

    app.all("{*any}", (req, res, next) => {
        console.log("404 triggered by:", req.originalUrl);
        next(new ExpressError(404, "Page not found :( "));
    });

    app.use((err, req, res, next) => {
        const { status = 500 } = err;
        console.log(err);
        res.status(status).render("listings/error.ejs", { err });
    });

    return app;
}

module.exports = createApp;
