const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { sql, connectDB } = require('./config/db');

const {
    verifyToken,
    verifyAdmin
} = require('./middleware/auth');

const carsRoutes = require('./routes/cars');
const categoriesRoutes = require('./routes/categories');
const bookingsRoutes = require('./routes/bookings');
const paymentsRoutes = require('./routes/payments');
const reviewsRoutes = require('./routes/reviews');
const contactMessagesRoutes = require('./routes/contactMessages');
const authRoutes = require('./routes/auth');
const customerRoutes = require('./routes/customers');

const app = express();

// MIDDLEWARE
app.use(cors());
app.use(express.json());
app.use(express.static('public'));


// AUTH ROUTES
app.use('/api/auth', authRoutes);

// MAIN API ROUTES
app.use('/api/cars', carsRoutes);
app.use('/api/categories', categoriesRoutes);
app.use('/api/bookings', bookingsRoutes);
app.use('/api/payments', paymentsRoutes);
app.use('/api/reviews', reviewsRoutes);
app.use('/api/contact-messages', contactMessagesRoutes);
app.use('/api/customers', customerRoutes);
// ADMIN DASHBOARD
app.get(
    '/api/admin/dashboard',
    verifyToken,
    verifyAdmin,
    async (req, res) => {
        try {
            const result = await sql.query(`
                SELECT
                    (SELECT COUNT(*) FROM Users) AS TotalUsers,

                    (SELECT COUNT(*) FROM Cars) AS TotalCars,

                    (SELECT COUNT(*) FROM Cars
                     WHERE AvailabilityStatus = 'Available')
                    AS AvailableCars,

                    (SELECT COUNT(*) FROM Bookings)
                    AS TotalBookings,

                    (SELECT COUNT(*) FROM Bookings
                     WHERE BookingStatus = 'Pending')
                    AS PendingBookings,

                    (SELECT COUNT(*) FROM Bookings
                     WHERE BookingStatus = 'Confirmed')
                    AS ConfirmedBookings,

                    (SELECT COUNT(*) FROM Payments)
                    AS TotalPayments,

                    (SELECT ISNULL(SUM(Amount), 0)
                     FROM Payments
                     WHERE PaymentStatus = 'Paid')
                    AS TotalRevenue,

                    (SELECT COUNT(*) FROM Payments
                     WHERE PaymentStatus = 'Pending')
                    AS PendingPayments,

                    (SELECT COUNT(*) FROM Reviews)
                    AS TotalReviews,

                    (SELECT COUNT(*) FROM ContactMessages)
                    AS TotalMessages
            `);

            res.json({
                success: true,
                message: 'Admin Dashboard Statistics Retrieved Successfully!',
                admin: {
                    UserID: req.user.UserID,
                    UserRole: req.user.UserRole
                },
                dashboard: result.recordset[0]
            });

        } catch (error) {
            res.status(500).json({
                success: false,
                message: error.message
            });
        }
    }
);

// HOME ROUTE
app.get('/', (req, res) => {
    res.send('Welcome to DriveX Car Rental System!');
});

// SERVER START
const PORT = process.env.PORT || 5000;

const startServer = async () => {
    try {
        await connectDB();

        app.listen(PORT, () => {
            console.log("DriveX Server running at http://localhost:${PORT}");
        });

    } catch (error) {
        console.error(`Server Startup Failed: ${error.message}`);
        process.exit(1);
    }
};

startServer();