const mongoose = require("mongoose");
const User = require("../models/user.js");
const ExpressError = require("../utils/expressError.js");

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
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            throw new ExpressError(400, "Invalid listing ID");
        }
        await User.findByIdAndUpdate(
            req.user._id,
            {
                $addToSet: { liked: id }
            }
        );
        res.redirect(`/listings/${id}`);
    } catch (e) {
        req.flash("error", e.message);
        res.redirect(`/listings/${id}`);
    }
}