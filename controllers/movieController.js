const db = require('../config/db');

// =====================================
// 1. GET ALL MOVIES
// =====================================

const getAllMovies = async (req, res) => {
    try {
        const [movies] = await db.execute(
            `SELECT
                movie_id,
                movie_name,
                genre,
                duration,
                show_time,
                ticket_price
             FROM movies
             ORDER BY movie_id`
        );

        return res.status(200).json({
            success: true,
            count: movies.length,
            movies
        });

    } catch (error) {
        console.error('Error fetching movies:', error);

        return res.status(500).json({
            success: false,
            message: 'Unable to fetch movies'
        });
    }
};

// =====================================
// 2. GET SEATS BY MOVIE ID
// =====================================

const getMovieSeats = async (req, res) => {
    try {
        const movieId = Number(req.params.movieId);

        // Validate movie ID
        if (!Number.isSafeInteger(movieId) || movieId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid movie ID'
            });
        }

        // Check whether movie exists
        const [movies] = await db.execute(
            `SELECT
                movie_id,
                movie_name,
                genre,
                duration,
                show_time,
                ticket_price
             FROM movies
             WHERE movie_id = ?`,
            [movieId]
        );

        if (movies.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Movie not found'
            });
        }

        // Fetch all seats belonging to this movie
        const [seats] = await db.execute(
            `SELECT
                seat_id,
                movie_id,
                seat_number,
                status
             FROM seats
             WHERE movie_id = ?
             ORDER BY seat_number`,
            [movieId]
        );

        const availableSeats = seats.filter(
            seat => seat.status === 'AVAILABLE'
        );

        const bookedSeats = seats.filter(
            seat => seat.status === 'BOOKED'
        );

        return res.status(200).json({
            success: true,
            movie: movies[0],
            seatSummary: {
                totalSeats: seats.length,
                availableSeats: availableSeats.length,
                bookedSeats: bookedSeats.length
            },
            seats
        });

    } catch (error) {
        console.error('Error fetching movie seats:', error);

        return res.status(500).json({
            success: false,
            message: 'Unable to fetch movie seats'
        });
    }
};

module.exports = {
    getAllMovies,
    getMovieSeats
};