const mongoose = require("mongoose");
const Booking = require("../models/booking.js");
const Listing = require("../models/listing.js");
const ExpressError = require("../utils/expressError.js");
const calculateTotalPrice = require("../utils/calculateTotalPrice.js");

const ACTIVE_BOOKING_STATUSES = ["pending", "confirmed"];

const getBookingId = (req) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new ExpressError(400, "Invalid booking ID");
    }
    return id;
};

const loadBooking = async (id) => {
    const booking = await Booking.findById(id);
    if (!booking) {
        throw new ExpressError(404, "Booking not found");
    }
    return booking;
};

const requireParticipant = (booking, userId, participant) => {
    if (!booking[participant].equals(userId)) {
        throw new ExpressError(403, "You are not authorized to manage this booking");
    }
};

const parseDate = (value) => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return null;
    }
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value
        ? null
        : date;
};

const parseGuestCount = (value) => {
    const normalizedValue = typeof value === "string" ? value.trim() : value;
    if (
        (typeof normalizedValue !== "number" && typeof normalizedValue !== "string") ||
        (typeof normalizedValue === "string" && !/^\d+$/.test(normalizedValue))
    ) {
        return NaN;
    }
    const guestCount = Number(normalizedValue);
    return Number.isSafeInteger(guestCount) ? guestCount : NaN;
};

const ensureBookingCanChange = (booking) => {
    if (booking.status !== "pending") {
        throw new ExpressError(409, "Only pending bookings can be changed");
    }
};

const ensureDecisionWindowOpen = (booking) => {
    if (new Date() >= booking.checkIn) {
        throw new ExpressError(409, "The booking decision window has expired");
    }
};

const redirectToListing = (req, res, booking, message) => {
    req.flash("success", message);
    res.redirect(`/listings/${booking.listing}`);
};

module.exports.getBookingsForHost = async (req,res)=>{
    const bookings = await Booking.find({ host: req.user._id })
        .sort({ createdAt: -1 })
        .populate("listing", "title location country image")
        .populate("guest", "username");
    res.render("bookings/host/index.ejs", { bookings });
};

module.exports.getBookingsForGuest = async (req,res)=>{
    const bookings = await Booking.find({ guest: req.user._id })
        .sort({ createdAt: -1 })
        .populate("listing", "title location country image")
        .populate("host", "username");
    res.render("bookings/guest/index.ejs", { bookings });
};

module.exports.getBookingDetailsForGuest = async (req,res)=>{
    const id = getBookingId(req);
    const booking = await Booking.findById(id)
        .populate("listing", "title location country image")
        .populate("guest", "username")
        .populate("host", "username");
    if (!booking) {
        throw new ExpressError(404, "Booking not found");
    }
    requireParticipant(booking, req.user._id, "guest");
    res.render("bookings/guest/show.ejs", { booking });
};

module.exports.getBookingDetailsForHost = async (req,res)=>{
    const id = getBookingId(req);
    const booking = await Booking.findById(id)
        .populate("listing", "title location country image")
        .populate("guest", "username")
        .populate("host", "username");
    if (!booking) {
        throw new ExpressError(404, "Booking not found");
    }
    requireParticipant(booking, req.user._id, "host");
    res.render("bookings/host/show.ejs", { booking });
};

module.exports.acceptBooking = async (req,res)=>{
    const id = getBookingId(req);
    const session = await mongoose.startSession();
    let updatedBooking;

    try {
        await session.withTransaction(async () => {
            const booking = await Booking.findById(id).session(session);
            if (!booking) {
                throw new ExpressError(404, "Booking not found");
            }
            const listing = await Listing.findById(booking.listing).session(session);
            if (!listing) {
                throw new ExpressError(404, "Listing not found");
            }

            requireParticipant(booking, req.user._id, "host");
            ensureBookingCanChange(booking);
            ensureDecisionWindowOpen(booking);

            const updatedListing = await Listing.findOneAndUpdate(
                { _id: listing._id },
                { $inc: { acceptanceVersion: 1 } },
                { new: true, session }
            );
            if (!updatedListing) {
                throw new ExpressError(404, "Listing not found");
            }

            const conflictingBooking = await Booking.findOne({
                _id: { $ne: booking._id },
                listing: booking.listing,
                status: "confirmed",
                checkIn: { $lt: booking.checkOut },
                checkOut: { $gt: booking.checkIn }
            }).session(session);
            if (conflictingBooking) {
                throw new ExpressError(409, "The booking dates conflict with another active booking");
            }

            updatedBooking = await Booking.findOneAndUpdate(
                { _id: booking._id, host: req.user._id, status: "pending" },
                { $set: { status: "confirmed" } },
                { new: true, session }
            );
            if (!updatedBooking) {
                throw new ExpressError(409, "Booking status changed; reload and try again");
            }
        });
    } catch (error) {
        if (session.inTransaction()) {
            await session.abortTransaction();
        }
        throw error;
    } finally {
        await session.endSession();
    }

    redirectToListing(req, res, updatedBooking, "Booking accepted successfully");
}

module.exports.rejectBooking = async(req,res)=>{
    const id = getBookingId(req);
    const booking = await loadBooking(id);
    requireParticipant(booking, req.user._id, "host");
    ensureBookingCanChange(booking);
    ensureDecisionWindowOpen(booking);

    const updatedBooking = await Booking.findOneAndUpdate(
        { _id: booking._id, host: req.user._id, status: "pending" },
        { $set: { status: "rejected" } },
        { new: true }
    );
    if (!updatedBooking) {
        throw new ExpressError(409, "Booking status changed; reload and try again");
    }
    redirectToListing(req, res, updatedBooking, "Booking rejected");
}

module.exports.cancelBooking = async(req,res)=>{
    const id = getBookingId(req);
    const booking = await loadBooking(id);
    requireParticipant(booking, req.user._id, "guest");
    ensureBookingCanChange(booking);

    const updatedBooking = await Booking.findOneAndUpdate(
        { _id: booking._id, guest: req.user._id, status: "pending" },
        { $set: { status: "cancelled" } },
        { new: true }
    );
    if (!updatedBooking) {
        throw new ExpressError(409, "Booking status changed; reload and try again");
    }
    redirectToListing(req, res, updatedBooking, "Booking cancelled");
}

module.exports.editBooking = async (req,res)=>{
    const id = getBookingId(req);
    const booking = await loadBooking(id);
    requireParticipant(booking, req.user._id, "guest");
    ensureBookingCanChange(booking);

    const {checkIn,checkOut,guestCount} = req.body || {};
    const checkInDate = parseDate(checkIn);
    const checkOutDate = parseDate(checkOut);
    if (!checkInDate || !checkOutDate) {
        throw new ExpressError(400, "Check-in and check-out must be valid dates in YYYY-MM-DD format");
    }
    if (checkInDate <= new Date()) {
        throw new ExpressError(400, "Check-in must be in the future");
    }
    if (checkOutDate <= checkInDate) {
        throw new ExpressError(400, "Check-out must be after check-in");
    }

    const listing = await Listing.findById(booking.listing);
    if (!listing) {
        throw new ExpressError(404, "Listing not found");
    }

    const parsedGuestCount = parseGuestCount(guestCount);
    if (!Number.isInteger(parsedGuestCount) || parsedGuestCount < 1 || parsedGuestCount > listing.maxGuests) {
        throw new ExpressError(400, "Guest count must be a valid integer within the listing's guest limit");
    }

    const conflictingBooking = await Booking.findOne({
        _id: { $ne: booking._id },
        listing: booking.listing,
        status: { $in: ACTIVE_BOOKING_STATUSES },
        checkIn: { $lt: checkOutDate },
        checkOut: { $gt: checkInDate }
    });
    if (conflictingBooking) {
        throw new ExpressError(409, "The requested dates conflict with an existing booking");
    }

    const updatedBooking = await Booking.findOneAndUpdate(
        { _id: booking._id, guest: req.user._id, status: "pending" },
        {
            $set: {
                checkIn: checkInDate,
                checkOut: checkOutDate,
                guestCount: parsedGuestCount,
                totalPrice: calculateTotalPrice(checkInDate, checkOutDate, booking.pricePerNight)
            }
        },
        { new: true, runValidators: true }
    );
    if (!updatedBooking) {
        throw new ExpressError(409, "Booking status changed; reload and try again");
    }
    redirectToListing(req, res, updatedBooking, "Booking updated successfully");
}

module.exports.createBooking = async (req, res) => {
    const { id } = req.params;
    const { guestCount, checkIn, checkOut } = req.body || {};

    // check : does listing exist
    const listing = await Listing.findById(id);
    if (!listing) {
        throw new ExpressError(404, "Listing not found");
    }
    // listing active 
    const isListingActive = listing.isActive;
    if (!isListingActive) {
        throw new ExpressError(404, "Listing not available");
    }
    // guest is owner or not
    const guest_id = req.user._id;
    if (listing.owner?.equals(guest_id)) {
        throw new ExpressError(403, "Host cannot request booking");
    }
    // guest count valid integer and within 'maxGuests'
    const parsedGuestCount = typeof guestCount === "number"
        ? guestCount
        : typeof guestCount === "string" && /^\d+$/.test(guestCount.trim())
            ? Number(guestCount.trim())
            : NaN;
    if (!Number.isInteger(parsedGuestCount) || parsedGuestCount < 1 || parsedGuestCount > listing.maxGuests) {
        throw new ExpressError(400, "Guest count must be a valid integer within the listing's guest limit");
    }

    //checkIn and checkOut are valid or not and conflicting or not
    const isValidDateInput = (value) => {
        if (typeof value !== "string" || value.trim() === "") {
            return false;
        }
        const normalizedValue = value.trim();
        const parsedDate = new Date(normalizedValue);
        if (Number.isNaN(parsedDate.getTime())) {
            return false;
        }
        return !/^\d{4}-\d{2}-\d{2}$/.test(normalizedValue) || parsedDate.toISOString().slice(0, 10) === normalizedValue;
    };
    if (!isValidDateInput(checkIn) || !isValidDateInput(checkOut)) {
        throw new ExpressError(400, "Check-in and check-out must be valid dates");
    }

    const checkInDate = new Date(checkIn);
    const checkOutDate = new Date(checkOut);
    if (checkOutDate <= checkInDate) {
        throw new ExpressError(400, "Check-out must be after check-in");
    }

    const conflictingBooking = await Booking.findOne({
        listing: listing._id,
        status: "confirmed",
        checkIn: { $lt: checkOutDate },
        checkOut: { $gt: checkInDate }
    });
    if (conflictingBooking) {
        throw new ExpressError(400, "The requested dates conflict with an existing booking");
    }

    const totalPrice = calculateTotalPrice(checkInDate, checkOutDate, listing.price);
    const booking = new Booking({
        listing: listing._id,
        guest: guest_id,
        host: listing.owner,
        checkIn: checkInDate,
        checkOut: checkOutDate,
        guestCount: parsedGuestCount,
        pricePerNight: listing.price,
        totalPrice,
        status: "pending"
    });
    await booking.save();

    req.flash("success", "Booking request submitted successfully!");
    res.redirect(`/listings/${id}`);
};