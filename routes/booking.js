const express = require("express");
const router = express.Router();
const wrapAsync = require("../utils/wrapAsync.js");
const { isLoggedIn } = require("../middlewares.js");
const bookingController = require("../controllers/bookings.js");

router.get("/", isLoggedIn, wrapAsync(bookingController.getBookingsForGuest));
router.get("/guest", isLoggedIn, wrapAsync(bookingController.getBookingsForGuest));
router.get("/host", isLoggedIn,wrapAsync(bookingController.getBookingsForHost));
router.get("/:id/guest", isLoggedIn, wrapAsync(bookingController.getBookingDetailsForGuest));
router.get("/:id/host", isLoggedIn, wrapAsync(bookingController.getBookingDetailsForHost));
router.post("/:id/accept", isLoggedIn, wrapAsync(bookingController.acceptBooking));
router.post("/:id/reject", isLoggedIn, wrapAsync(bookingController.rejectBooking));
router.post("/:id/cancel", isLoggedIn, wrapAsync(bookingController.cancelBooking));
router.put("/:id", isLoggedIn, wrapAsync(bookingController.editBooking));

module.exports = router;
