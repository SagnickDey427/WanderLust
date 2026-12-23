const express = require("express");
const router = express.Router();

const wishlistController = require("../controllers/wishlist.js");
const wrapAsync = require("../utils/wrapAsync.js");
const { isLoggedIn } = require("../middlewares");

router.get("/",isLoggedIn,wrapAsync(wishlistController.index));

router
    .route("/:id")
    .post(isLoggedIn,wrapAsync(wishlistController.addToWishlist))
    .delete(isLoggedIn,wrapAsync(wishlistController.removeFromWishlist));

module.exports = router;

