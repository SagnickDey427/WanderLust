const Booking = require("../models/booking.js");
const Listing = require("../models/listing.js");
const ExpressError = require("../utils/expressError.js");
const calculateTotalPrice = require("../utils/calculateTotalPrice.js");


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