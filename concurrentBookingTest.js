const axios = require('axios');

const API_URL = 'http://localhost:5000/api/bookings';

// Both users attempt to reserve the same seat: C1 (seat ID 19)
const requestA = {
    user_id: 1,
    movie_id: 1,
    seat_ids: [19]
};

const requestB = {
    user_id: 2,
    movie_id: 1,
    seat_ids: [19]
};

async function sendBooking(user, body, key) {
    try {
        const response = await axios.post(API_URL, body, {
            headers: {
                'Content-Type': 'application/json',
                'Idempotency-Key': key
            }
        });

        return {
            user,
            httpStatus: response.status,
            response: response.data
        };
    } catch (error) {
        return {
            user,
            httpStatus: error.response?.status || 'Connection error',
            response: error.response?.data || error.message
        };
    }
}

async function runTest() {
    console.log('Starting simultaneous booking requests...');
    console.log('Both users are attempting to book seat ID 19.');

    const results = await Promise.all([
        sendBooking('User 1', requestA, 'concurrent-user-1-test'),
        sendBooking('User 2', requestB, 'concurrent-user-2-test')
    ]);

    console.log('\n--- CONCURRENT BOOKING RESULTS ---');

    results.forEach(result => {
        console.log(`\n${result.user}`);
        console.log('HTTP Status:', result.httpStatus);
        console.log('Response:', JSON.stringify(result.response, null, 2));
    });
}

runTest();