const mongoose  = require('mongoose');
const Schema = mongoose.Schema;

const bookingSchema = new Schema({
    listing:{
        type:Schema.Types.ObjectId,
        ref:"Listing",
        required:true
    },
    guest:{
        type:Schema.Types.ObjectId,
        ref:"User",
        required:true
    },
    host:{
        type:Schema.Types.ObjectId,
        ref:"User",
        required:true
    },
    checkIn:{
        type:Date,
        required:true
    },
    checkOut:{
        type:Date,
        required:true
    },
    guestCount:{
        type:Number,
        required:true,
        min:1, // max count must be verified in the creation controller, with Listings maxGuests
    },
    pricePerNight:{
        type:Number,
        required:true,
        min:1
    },
    status:{
        type:String,
        enum:['pending','confirmed','completed','cancelled','rejected','expired'],
        default:'pending'
    },
    totalPrice:{
        type:Number,
        required:true,
        min:1
    }
}, {timestamps:true});

const Booking = mongoose.model("Booking",bookingSchema);

module.exports = Booking;