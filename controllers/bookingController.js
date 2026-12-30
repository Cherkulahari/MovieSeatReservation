const db = require('../config/db');

// =============================================
// BOOKING CONFIGURATION
// =============================================

const SEAT_PRICE = 150;
const DISCOUNT_RATE = 0.15;
const MIN_SEATS_FOR_DISCOUNT = 4;
const MAX_SEATS_PER_BOOKING = 6;

// =============================================
// CUSTOM HTTP ERROR
// =============================================

class HttpError extends Error {
    constructor(status, message, extra = {}) {
        super(message);
        this.status = status;
        this.extra = extra;
    }
}

// =============================================
// HELPER: ROLLBACK TRANSACTION
// =============================================

const rollbackTransaction = async (connection, started) => {
    if (connection && started) {
        await connection.rollback();
    }
};

// =============================================
// HELPER: GET BOOKING DETAILS
// =============================================

const getBookingDetails = async (executor, bookingId) => {
    const [rows] = await executor.execute(
        `SELECT
            b.booking_id,
            b.user_id,
            u.user_name,
            u.email,
            b.booking_date,
            b.total_seats,
            b.total_amount,
            b.discount,
            b.final_amount,
            b.status,
            m.movie_id,
            m.movie_name,
            m.show_time,
            GROUP_CONCAT(
                s.seat_number
                ORDER BY s.seat_number
            ) AS seats
         FROM bookings b
         JOIN users u
            ON b.user_id = u.user_id
         JOIN booking_seats bs
            ON b.booking_id = bs.booking_id
         JOIN seats s
            ON bs.seat_id = s.seat_id
         JOIN movies m
            ON s.movie_id = m.movie_id
         WHERE b.booking_id = ?
         GROUP BY
            b.booking_id,
            b.user_id,
            u.user_name,
            u.email,
            b.booking_date,
            b.total_seats,
            b.total_amount,
            b.discount,
            b.final_amount,
            b.status,
            m.movie_id,
            m.movie_name,
            m.show_time`,
        [bookingId]
    );

    if (rows.length === 0) {
        return null;
    }

    return {
        ...rows[0],
        seats: rows[0].seats
            ? rows[0].seats.split(',')
            : []
    };
};

// =============================================
// HELPER: FIND EXISTING BOOKING
// =============================================

const findExistingBooking = async (idempotencyKey) => {
    const [rows] = await db.execute(
        `SELECT booking_id
         FROM bookings
         WHERE idempotency_key = ?
         LIMIT 1`,
        [idempotencyKey]
    );

    if (rows.length === 0) {
        return null;
    }

    return getBookingDetails(db, rows[0].booking_id);
};

// =============================================
// 1. CREATE BOOKING
// =============================================

const createBooking = async (req, res) => {
    let connection;
    let transactionStarted = false;

    const rawKey = req.get('Idempotency-Key');

    const idempotencyKey =
        typeof rawKey === 'string' ? rawKey.trim() : '';

    try {

        // Validate idempotency key

        if (!idempotencyKey || idempotencyKey.length > 100) {
            throw new HttpError(
                400,
                'A valid Idempotency-Key header is required.'
            );
        }

        // Check previously processed booking

        const existingBooking =
            await findExistingBooking(idempotencyKey);

        if (existingBooking) {
            return res.status(200).json({
                success: true,
                message: 'This booking request was already processed.',
                booking: existingBooking
            });
        }

        // Validate request body

        if (!req.body || typeof req.body !== 'object') {
            throw new HttpError(400, 'Request body is required.');
        }

        const { user_id, movie_id, seat_ids } = req.body;

        const userId = Number(user_id);
        const movieId = Number(movie_id);

        if (
            !Number.isSafeInteger(userId) ||
            userId <= 0 ||
            !Number.isSafeInteger(movieId) ||
            movieId <= 0 ||
            !Array.isArray(seat_ids)
        ) {
            throw new HttpError(
                400,
                'Valid user_id, movie_id and seat_ids are required.'
            );
        }

        if (
            seat_ids.length === 0 ||
            seat_ids.length > MAX_SEATS_PER_BOOKING
        ) {
            throw new HttpError(
                400,
                'You can book between 1 and 6 seats.'
            );
        }

        const validSeatIds = seat_ids.map(Number);

        if (
            validSeatIds.some(
                id => !Number.isSafeInteger(id) || id <= 0
            ) ||
            new Set(validSeatIds).size !== validSeatIds.length
        ) {
            throw new HttpError(
                400,
                'Seat IDs must be valid and unique.'
            );
        }

        // Start transaction

        connection = await db.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;

        // Check user

        const [users] = await connection.execute(
            `SELECT user_id
             FROM users
             WHERE user_id = ?`,
            [userId]
        );

        if (users.length === 0) {
            throw new HttpError(404, 'User not found.');
        }

        // Lock movie row

        const [movies] = await connection.execute(
            `SELECT movie_id, movie_name, show_time
             FROM movies
             WHERE movie_id = ?
             FOR UPDATE`,
            [movieId]
        );

        if (movies.length === 0) {
            throw new HttpError(404, 'Movie not found.');
        }

        // Validate showtime

        const [showtimeCheck] = await connection.execute(
            `SELECT (show_time > NOW()) AS booking_allowed
             FROM movies
             WHERE movie_id = ?`,
            [movieId]
        );

        if (!showtimeCheck[0].booking_allowed) {
            throw new HttpError(
                400,
                'Booking is closed because the movie showtime has started.'
            );
        }

        // Lock selected seats

        const placeholders = validSeatIds
            .map(() => '?')
            .join(',');

        const [seats] = await connection.execute(
            `SELECT
                seat_id,
                seat_number,
                status
             FROM seats
             WHERE movie_id = ?
               AND seat_id IN (${placeholders})
             ORDER BY seat_id
             FOR UPDATE`,
            [movieId, ...validSeatIds]
        );

        if (seats.length !== validSeatIds.length) {
            throw new HttpError(
                400,
                'One or more selected seats do not belong to this movie.'
            );
        }

        const unavailableSeats = seats.filter(
            seat => seat.status !== 'AVAILABLE'
        );

        if (unavailableSeats.length > 0) {
            throw new HttpError(
                409,
                'Some selected seats are already booked.',
                {
                    unavailableSeats: unavailableSeats.map(
                        seat => seat.seat_number
                    )
                }
            );
        }

        // Calculate booking amount

        const totalSeats = seats.length;

        const totalAmount = totalSeats * SEAT_PRICE;

        const discount =
            totalSeats >= MIN_SEATS_FOR_DISCOUNT
                ? totalAmount * DISCOUNT_RATE
                : 0;

        const finalAmount = totalAmount - discount;

        // Insert booking

        const [bookingResult] = await connection.execute(
            `INSERT INTO bookings (
                user_id,
                total_seats,
                total_amount,
                discount,
                final_amount,
                status,
                idempotency_key
            )
            VALUES (?, ?, ?, ?, ?, 'CONFIRMED', ?)`,
            [
                userId,
                totalSeats,
                totalAmount,
                discount,
                finalAmount,
                idempotencyKey
            ]
        );

        const bookingId = bookingResult.insertId;

        // Insert booking seats

        for (const seat of seats) {
            await connection.execute(
                `INSERT INTO booking_seats (
                    booking_id,
                    seat_id
                )
                VALUES (?, ?)`,
                [bookingId, seat.seat_id]
            );
        }

        // Update seat availability

        const [updateResult] = await connection.execute(
            `UPDATE seats
             SET status = 'BOOKED'
             WHERE movie_id = ?
               AND seat_id IN (${placeholders})
               AND status = 'AVAILABLE'`,
            [movieId, ...validSeatIds]
        );

        if (updateResult.affectedRows !== totalSeats) {
            throw new Error(
                'Seat availability changed during booking.'
            );
        }

        // Commit transaction

        await connection.commit();
        transactionStarted = false;

        return res.status(201).json({
            success: true,
            message: 'Booking confirmed successfully.',
            booking: {
                booking_id: bookingId,
                user_id: userId,
                movie_id: movieId,
                movie_name: movies[0].movie_name,
                seats: seats.map(seat => seat.seat_number),
                total_seats: totalSeats,
                total_amount: totalAmount,
                discount,
                final_amount: finalAmount,
                status: 'CONFIRMED'
            }
        });

    } catch (error) {

        // Rollback failed transaction

        if (connection && transactionStarted) {
            try {
                await rollbackTransaction(connection, true);
                transactionStarted = false;
            } catch (rollbackError) {
                console.error('Rollback failed:', rollbackError);
            }
        }

        // Handle duplicate idempotency key

        if (error.code === 'ER_DUP_ENTRY' && idempotencyKey) {
            try {
                const booking =
                    await findExistingBooking(idempotencyKey);

                if (booking) {
                    return res.status(200).json({
                        success: true,
                        message: 'This booking request was already processed.',
                        booking
                    });
                }
            } catch (lookupError) {
                console.error('Existing booking lookup failed:', lookupError);
            }
        }

        if (error instanceof HttpError) {
            return res.status(error.status).json({
                success: false,
                message: error.message,
                ...error.extra
            });
        }

        console.error('Error creating booking:', error);

        return res.status(500).json({
            success: false,
            message: 'Unable to create booking. Please try again.'
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
};

// =============================================
// 2. GET BOOKING BY ID
// =============================================

const getBookingById = async (req, res) => {
    try {

        const bookingId = Number(req.params.id);

        if (
            !Number.isSafeInteger(bookingId) ||
            bookingId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid booking ID.'
            });
        }

        const booking = await getBookingDetails(db, bookingId);

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found.'
            });
        }

        return res.status(200).json({
            success: true,
            booking
        });

    } catch (error) {

        console.error('Error retrieving booking:', error);

        return res.status(500).json({
            success: false,
            message: 'Unable to retrieve booking.'
        });
    }
};

// =============================================
// 3. CANCEL BOOKING
// =============================================

const cancelBooking = async (req, res) => {
    let connection;
    let transactionStarted = false;

    try {

        const bookingId = Number(req.params.id);

        if (
            !Number.isSafeInteger(bookingId) ||
            bookingId <= 0
        ) {
            throw new HttpError(400, 'Invalid booking ID.');
        }

        connection = await db.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;

        // Lock booking row

        const [bookings] = await connection.execute(
            `SELECT booking_id, status
             FROM bookings
             WHERE booking_id = ?
             FOR UPDATE`,
            [bookingId]
        );

        if (bookings.length === 0) {
            throw new HttpError(404, 'Booking not found.');
        }

        if (bookings[0].status === 'CANCELLED') {
            throw new HttpError(
                409,
                'This booking has already been cancelled.'
            );
        }

        // Lock seats associated with booking

        const [seats] = await connection.execute(
            `SELECT s.seat_id
             FROM booking_seats bs
             JOIN seats s
                ON bs.seat_id = s.seat_id
             WHERE bs.booking_id = ?
             ORDER BY s.seat_id
             FOR UPDATE`,
            [bookingId]
        );

        // Release seats

        if (seats.length > 0) {

            const seatIds = seats.map(seat => seat.seat_id);

            const placeholders = seatIds
                .map(() => '?')
                .join(',');

            await connection.execute(
                `UPDATE seats
                 SET status = 'AVAILABLE'
                 WHERE seat_id IN (${placeholders})
                   AND status = 'BOOKED'`,
                seatIds
            );
        }

        // Update booking status

        await connection.execute(
            `UPDATE bookings
             SET status = 'CANCELLED'
             WHERE booking_id = ?`,
            [bookingId]
        );

        // Commit transaction

        await connection.commit();
        transactionStarted = false;

        return res.status(200).json({
            success: true,
            message: 'Booking cancelled successfully.',
            booking_id: bookingId,
            status: 'CANCELLED',
            released_seats: seats.length
        });

    } catch (error) {

        if (connection && transactionStarted) {
            try {
                await rollbackTransaction(connection, true);
                transactionStarted = false;
            } catch (rollbackError) {
                console.error('Rollback failed:', rollbackError);
            }
        }

        if (error instanceof HttpError) {
            return res.status(error.status).json({
                success: false,
                message: error.message
            });
        }

        console.error('Error cancelling booking:', error);

        return res.status(500).json({
            success: false,
            message: 'Unable to cancel booking.'
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
};

// =============================================
// 4. GET ALL BOOKINGS BY USER
// =============================================

const getBookingsByUser = async (req, res) => {
    try {

        const userId = Number(req.params.id);

        if (
            !Number.isSafeInteger(userId) ||
            userId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid user ID.'
            });
        }

        // Check user

        const [users] = await db.execute(
            `SELECT user_id
             FROM users
             WHERE user_id = ?`,
            [userId]
        );

        if (users.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'User not found.'
            });
        }

        // Fetch bookings

        const [rows] = await db.execute(
            `SELECT
                b.booking_id,
                b.user_id,
                u.user_name,
                u.email,
                b.booking_date,
                b.total_seats,
                b.total_amount,
                b.discount,
                b.final_amount,
                b.status,
                m.movie_id,
                m.movie_name,
                m.show_time,
                GROUP_CONCAT(
                    s.seat_number
                    ORDER BY s.seat_number
                ) AS seats
             FROM bookings b
             JOIN users u
                ON b.user_id = u.user_id
             JOIN booking_seats bs
                ON b.booking_id = bs.booking_id
             JOIN seats s
                ON bs.seat_id = s.seat_id
             JOIN movies m
                ON s.movie_id = m.movie_id
             WHERE b.user_id = ?
             GROUP BY
                b.booking_id,
                b.user_id,
                u.user_name,
                u.email,
                b.booking_date,
                b.total_seats,
                b.total_amount,
                b.discount,
                b.final_amount,
                b.status,
                m.movie_id,
                m.movie_name,
                m.show_time
             ORDER BY b.booking_date DESC`,
            [userId]
        );

        const bookings = rows.map(row => ({
            ...row,
            seats: row.seats
                ? row.seats.split(',')
                : []
        }));

        return res.status(200).json({
            success: true,
            count: bookings.length,
            bookings
        });

    } catch (error) {

        console.error('Error retrieving user bookings:', error);

        return res.status(500).json({
            success: false,
            message: 'Unable to retrieve user bookings.'
        });
    }
};

// =============================================
// EXPORT CONTROLLER FUNCTIONS
// =============================================

module.exports = {
    createBooking,
    getBookingById,
    cancelBooking,
    getBookingsByUser
};