const mongoose = require("mongoose");
const User = require("../models/user.js");
const Listing = require("../models/listing.js");
const ExpressError = require("../utils/expressError.js");

const getReturnTo = (value) => {
    if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
        return "/listings";
    }

    const destination = new URL(value, "http://localhost");
    if (destination.origin !== "http://localhost") {
        return "/listings";
    }

    return `${destination.pathname}${destination.search}${destination.hash}`;
}

// Show all wishlists
module.exports.index = async (req, res) => {
    try {

        const user_info = await req.user.populate("liked");

        res.render("listings/wishlist.ejs", { listings: user_info.liked });
    } catch (e) {
        req.flash("error", e.message);
        req.redirect("/listings");
    }
}

//add a new wishlist
module.exports.addToWishlist = async (req, res) => {
    const { id } = req.params;
    const returnTo = getReturnTo(req.body.returnTo);
    try {
        if (!mongoose.Types.ObjectId.isValid(id)) {
            throw new ExpressError(400, "Invalid listing ID");
        }
        const existingListing = await Listing.findById(id);
        if (!existingListing) {
            throw new ExpressError(404, "Listing does not exist");
        }
        await User.findByIdAndUpdate(
            req.user._id,
            {
                $addToSet: { liked: id }
            }
        );
        res.redirect(returnTo);
    } catch (e) {
        req.flash("error", e.message);
        res.redirect(returnTo);
    }
}

// delete the listing from wishlist
module.exports.removeFromWishlist = async (req, res) => {
    const { id } = req.params;
    const returnTo = getReturnTo(req.body.returnTo);
    try {
        if (!mongoose.Types.ObjectId.isValid(id)) {
            throw new ExpressError(400, "Invalid listing ID");
        }
        const existingListing = await Listing.findById(id);
        if (!existingListing) {
            throw new ExpressError(404, "Listing does not exist");
        }
        await User.findByIdAndUpdate(
            req.user._id,
            {
                $pull: { liked: id }
            }
        );
        res.redirect(returnTo);
    } catch (e) {
        req.flash("error", e.message);
        res.redirect(returnTo);
    }
}