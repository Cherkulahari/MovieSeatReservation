const express = require('express');
const cors = require('cors');
require('dotenv').config();

const db = require('./config/db');
const movieRoutes = require('./routes/movieRoutes');
const bookingRoutes = require('./routes/bookingRoutes');

const app = express();

// =====================================
// MIDDLEWARE
// =====================================

app.use(cors());
app.use(express.json());

// API ROUTES
app.use('/api/movies', movieRoutes);
app.use('/api/bookings', bookingRoutes);

// =====================================
// HOME API
// =====================================

app.get('/', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Movie Seat Reservation API is running!'
    });
});

// =====================================
// DATABASE CONNECTION TEST API
// =====================================

app.get('/test-db', async (req, res) => {
    let connection;

    try {
        connection = await db.getConnection();

        const [rows] = await connection.query(
            'SELECT DATABASE() AS db, VERSION() AS version'
        );

        res.status(200).json({
            success: true,
            message: 'MySQL Database Connected Successfully!',
            database: rows[0].db,
            version: rows[0].version
        });

    } catch (err) {
        console.error('Database connection failed:', err);

        res.status(500).json({
            success: false,
            message: 'Database connection failed'
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
});

// =====================================
// MOVIE ROUTES
// =====================================

// All movie-related APIs start with /api/movies
app.use('/api/movies', movieRoutes);

// =====================================
// INVALID API HANDLER
// =====================================

app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: 'API endpoint not found'
    });
});

// =====================================
// ERROR HANDLER
// =====================================

app.use((err, req, res, next) => {
    console.error('Server error:', err);

    res.status(500).json({
        success: false,
        message: 'Internal server error'
    });
});

// =====================================
// START SERVER
// =====================================

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});