const express = require('express');

const router = express.Router();

const {
    getAllMovies,
    getMovieSeats
} = require('../controllers/movieController');

// GET all movies
router.get('/', getAllMovies);

// GET seats for a particular movie
router.get('/:movieId/seats', getMovieSeats);

module.exports = router;