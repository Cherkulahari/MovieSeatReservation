const express = require('express');

const router = express.Router();

const {
    createBooking,
    getBookingById,
    cancelBooking,
    getBookingsByUser
} = require('../controllers/bookingController');

// Create booking
router.post('/', createBooking);

// Get booking by ID
router.get('/:id', getBookingById);

// Cancel booking
router.put('/:id/cancel', cancelBooking);

// Get all bookings for a user
router.get('/user/:id/bookings', getBookingsByUser);

module.exports = router;