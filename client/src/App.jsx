import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Check,
  Clapperboard,
  Clock3,
  Film,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
  Users,
  X,
} from 'lucide-react';

import { apiRequest } from './services/api';
import './App.css';

const posterStyles = [
  'poster-one',
  'poster-two',
  'poster-three',
  'poster-four',
  'poster-five',
];

function App() {
  const [movies, setMovies] = useState([]);
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [seats, setSeats] = useState([]);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [userId, setUserId] = useState('1');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [seatLoading, setSeatLoading] = useState(false);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    loadMovies();
  }, []);

  async function loadMovies() {
    try {
      setLoading(true);
      const data = await apiRequest('/movies');
      setMovies(data.movies || []);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function selectMovie(movie) {
    setSelectedMovie(movie);
    setSelectedSeats([]);
    setSeats([]);
    setMessage('');
    setError('');
    setSeatLoading(true);

    try {
      const data = await apiRequest(`/movies/` + movie.movie_id + `/seats`);
      setSeats(data.seats || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setSeatLoading(false);
    }
  }

  function toggleSeat(seat) {
    if (seat.status !== 'AVAILABLE') return;

    setSelectedSeats((current) => {
      if (current.includes(seat.seat_id)) {
        return current.filter((id) => id !== seat.seat_id);
      }

      if (current.length >= 6) {
        setError('You can select a maximum of 6 seats.');
        return current;
      }

      setError('');
      return [...current, seat.seat_id];
    });
  }

  const ticketPrice = 150;
  const subtotal = selectedSeats.length * ticketPrice;
  const discount = selectedSeats.length >= 4 ? subtotal * 0.15 : 0;
  const total = subtotal - discount;

  async function bookSeats() {
    if (!selectedMovie || selectedSeats.length === 0 || !userId) return;

    try {
      setBookingLoading(true);
      setError('');
      setMessage('');

      const result = await apiRequest('/bookings', {
        method: 'POST',
        body: JSON.stringify({
          user_id: Number(userId),
          movie_id: selectedMovie.movie_id,
          seat_ids: selectedSeats,
        }),
      });

      setMessage(
        `Booking confirmed! Your booking ID is ${result.booking.booking_id}`
      );

      await selectMovie(selectedMovie);
      setSelectedSeats([]);
    } catch (err) {
      setError(err.message);
      await selectMovie(selectedMovie);
    } finally {
      setBookingLoading(false);
    }
  }

  const filteredMovies = movies.filter((movie) =>
    movie.movie_name.toLowerCase().includes(search.toLowerCase())
  );

  const availableCount = seats.filter(
    (seat) => seat.status === 'AVAILABLE'
  ).length;

  return (
    <div className="app-shell">
      <header className="navbar">
        <a href="#home" className="brand">
          <span className="brand-icon">
            <Clapperboard size={23} />
          </span>
          <span>CINE<span className="brand-highlight">BOOK</span></span>
        </a>

        <nav className="nav-links">
          <a href="#home" className="nav-active">Home</a>
          <a href="#movies">Movies</a>
          <a href="#booking">Book Tickets</a>
        </nav>

        <a href="#movies" className="nav-button">
          Explore Movies <ArrowRight size={16} />
        </a>
      </header>

      <main id="home">
        <section className="hero-section">
          <div className="hero-content">
            <div className="eyebrow">
              <Sparkles size={15} />
              YOUR CINEMA EXPERIENCE STARTS HERE
            </div>

            <h1>
              Every Movie.
              <br />
              Every Moment.
              <br />
              <span>Every Seat.</span>
            </h1>

            <p className="hero-description">
              Discover the movies you love and reserve your perfect
              seat for an unforgettable cinematic experience.
            </p>

            <div className="hero-actions">
              <a href="#movies" className="primary-button">
                Explore Movies <ArrowRight size={18} />
              </a>

              <a href="#booking" className="secondary-button">
                Book Your Seat
              </a>
            </div>

            <div className="hero-highlights">
              <div>
                <strong>20</strong>
                <span>Seats per show</span>
              </div>
              <div>
                <strong>6</strong>
                <span>Seats per booking</span>
              </div>
              <div>
                <strong>15%</strong>
                <span>Group discount</span>
              </div>
            </div>
          </div>

          <div className="hero-visual">
            <div className="hero-glow" />
            <div className="cinema-card">
              <div className="cinema-card-top">
                <span><Film size={15} /> THE CINEMA EXPERIENCE</span>
                <span className="live-dot">NOW SHOWING</span>
              </div>

              <div className="cinema-art">
                <Clapperboard size={90} strokeWidth={1} />
                <div className="cinema-art-text">YOUR NEXT<br />FAVOURITE FILM</div>
              </div>

              <div className="cinema-card-bottom">
                <div>
                  <span>YOUR SEAT IS WAITING</span>
                  <strong>Make it a movie night.</strong>
                </div>
                <Ticket size={32} />
              </div>
            </div>
          </div>
        </section>

        <section className="feature-strip">
          <div>
            <Ticket />
            <span>Easy online booking</span>
          </div>
          <div>
            <ShieldCheck />
            <span>Secure seat reservation</span>
          </div>
          <div>
            <Users />
            <span>Group booking discounts</span>
          </div>
        </section>

        <section id="movies" className="movies-section">
          <div className="section-heading">
            <div>
              <div className="section-eyebrow">FIND YOUR NEXT MOVIE</div>
              <h2>Now Showing</h2>
              <p>Choose a movie and get ready for the big screen.</p>
            </div>

            <div className="search-box">
              <Search size={18} />
              <input
                type="search"
                placeholder="Search movies..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </div>

          {loading && (
            <div className="empty-state">Loading movies...</div>
          )}

          {!loading && error && !selectedMovie && (
            <div className="alert error-alert">{error}</div>
          )}

          {!loading && !error && filteredMovies.length === 0 && (
            <div className="empty-state">No movies found.</div>
          )}

          <div className="movie-grid">
            {filteredMovies.map((movie, index) => {
              const active =
                selectedMovie?.movie_id === movie.movie_id;

              return (
                <article
                  className={`movie-card ${active ? 'movie-active' : ''}`}
                  key={movie.movie_id}
                >
                  <div className={`movie-poster ${posterStyles[index % posterStyles.length]}`}>
                    <span className="poster-label">CINEBOOK ORIGINAL</span>
                    <Film size={54} strokeWidth={1.1} />
                    <div className="poster-title">{movie.movie_name}</div>
                    <span className="poster-bottom">EXPERIENCE THE MAGIC</span>
                  </div>

                  <div className="movie-details">
                    <h3>{movie.movie_name}</h3>
                    <p className="movie-genre">{movie.genre || 'Cinema'} · {movie.duration} min</p>

                    <div className="movie-meta">
                      <span><CalendarDays size={14} /> {new Date(movie.show_time).toLocaleDateString()}</span>
                      <span><Clock3 size={14} /> {new Date(movie.show_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>

                    <div className="movie-card-footer">
                      <div className="movie-price">
                        <span>Ticket price</span>
                        <strong>₹150</strong>
                      </div>

                      <button
                        className={active ? 'selected-movie-button' : 'movie-button'}
                        onClick={() => selectMovie(movie)}
                      >
                        {active ? 'Selected' : 'Book Now'}
                        {active ? <Check size={16} /> : <ArrowRight size={16} />}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {selectedMovie && (
          <section id="booking" className="booking-section">
            <div className="section-heading booking-heading">
              <div>
                <div className="section-eyebrow">RESERVE YOUR EXPERIENCE</div>
                <h2>Select Your Seats</h2>
                <p>Choose your preferred seats for {selectedMovie.movie_name}.</p>
              </div>
              <button
                className="close-booking"
                onClick={() => {
                  setSelectedMovie(null);
                  setSeats([]);
                  setSelectedSeats([]);
                  setMessage('');
                  setError('');
                }}
              >
                <X size={18} /> Close
              </button>
            </div>

            {error && <div className="alert error-alert">{error}</div>}
            {message && <div className="alert success-alert">{message}</div>}

            <div className="booking-layout">
              <div className="seat-panel">
                <div className="selected-movie-info">
                  <div>
                    <span>SELECTED MOVIE</span>
                    <h3>{selectedMovie.movie_name}</h3>
                    <p>{selectedMovie.genre} · {selectedMovie.duration} minutes</p>
                  </div>
                  <div className="available-count">
                    <strong>{availableCount}</strong>
                    <span>Seats available</span>
                  </div>
                </div>

                <div className="screen-area">
                  <div className="screen-visual" />
                  <span>SCREEN THIS WAY</span>
                </div>

                <div className="seat-legend">
                  <span><i className="legend-available" /> Available</span>
                  <span><i className="legend-selected" /> Selected</span>
                  <span><i className="legend-booked" /> Booked</span>
                </div>

                {seatLoading ? (
                  <div className="empty-state">Loading seat layout...</div>
                ) : (
                  <div className="seat-grid">
                    {seats.map((seat) => {
                      const isSelected = selectedSeats.includes(seat.seat_id);

                      return (
                        <button
                          key={seat.seat_id}
                          className={`seat ${seat.status === 'BOOKED' ? 'seat-booked' : isSelected ? 'seat-selected' : 'seat-available'}`}
                          disabled={seat.status !== 'AVAILABLE'}
                          onClick={() => toggleSeat(seat)}
                          title={`${seat.seat_number} - ${seat.status}`}
                        >
                          {seat.seat_number}
                        </button>
                      );
                    })}
                  </div>
                )}

                <p className="seat-help">
                  Select up to 6 seats per booking.
                </p>
              </div>

              <aside className="summary-panel">
                <div className="summary-title">
                  <Ticket size={20} />
                  <h3>Booking Summary</h3>
                </div>

                <div className="summary-movie">
                  <span>MOVIE</span>
                  <strong>{selectedMovie.movie_name}</strong>
                </div>

                <div className="summary-movie">
                  <span>SELECTED SEATS</span>
                  <strong>{selectedSeats.length ? selectedSeats.map((id) => seats.find((seat) => seat.seat_id === id)?.seat_number).join(', ') : 'No seats selected'}</strong>
                </div>

                <div className="summary-divider" />

                <label className="user-field">
                  <span>User ID</span>
                  <input
                    type="number"
                    min="1"
                    value={userId}
                    onChange={(event) => setUserId(event.target.value)}
                    placeholder="Enter user ID"
                  />
                </label>

                <div className="price-row">
                  <span>Tickets ({selectedSeats.length})</span>
                  <strong>₹{subtotal.toFixed(2)}</strong>
                </div>

                <div className="price-row discount-row">
                  <span>Group discount</span>
                  <strong>- ₹{discount.toFixed(2)}</strong>
                </div>

                <div className="summary-divider" />

                <div className="total-row">
                  <span>Total amount</span>
                  <strong>₹{total.toFixed(2)}</strong>
                </div>

                {selectedSeats.length >= 4 && (
                  <div className="discount-note">
                    <Sparkles size={15} />
                    15% group discount applied!
                  </div>
                )}

                <button
                  className="confirm-button"
                  disabled={selectedSeats.length === 0 || !userId || bookingLoading || seatLoading}
                  onClick={bookSeats}
                >
                  {bookingLoading ? 'Processing...' : 'Confirm Booking'}
                  {!bookingLoading && <ArrowRight size={18} />}
                </button>

                <p className="secure-note">
                  <ShieldCheck size={15} />
                  Your seat reservation is processed securely.
                </p>
              </aside>
            </div>
          </section>
        )}

        <section className="offer-section">
          <div>
            <span className="section-eyebrow">MORE MOVIES, MORE MEMORIES</span>
            <h2>Bring your favourite people.</h2>
            <p>Book four or more seats and enjoy a 15% discount.</p>
          </div>
          <a href="#movies" className="offer-button">
            Find a Movie <ArrowRight size={17} />
          </a>
        </section>
      </main>

      <footer className="footer">
        <a href="#home" className="brand footer-brand">
          <span className="brand-icon"><Clapperboard size={20} /></span>
          CINE<span className="brand-highlight">BOOK</span>
        </a>
        <p>Making every movie night memorable.</p>
        <span>© {new Date().getFullYear()} CineBook. All rights reserved.</span>
      </footer>
    </div>
  );
}

export default App;