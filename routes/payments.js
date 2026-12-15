const express = require('express');
const router = express.Router();

const { sql } = require('../config/db');
const {
    verifyToken,
    verifyAdmin
} = require('../middleware/auth');

// 1. GET ALL PAYMENTS
// Admin: All payments
// Customer: Own payments only

router.get('/', verifyToken, async (req, res) => {
    try {
        const request = new sql.Request();

        let query = `
            SELECT
                P.*,
                B.UserID,
                B.CarID,
                U.FullName,
                C.CarName
            FROM Payments P
            INNER JOIN Bookings B ON P.BookingID = B.BookingID
            INNER JOIN Users U ON B.UserID = U.UserID
            INNER JOIN Cars C ON B.CarID = C.CarID
        `;

        if (req.user.UserRole !== 'Admin') {
            request.input('UserID', sql.Int, req.user.UserID);
            query += ` WHERE B.UserID = @UserID`;
        }

        query += ` ORDER BY P.PaymentID DESC`;

        const result = await request.query(query);

        res.status(200).json({
            success: true,
            totalPayments: result.recordset.length,
            payments: result.recordset
        });

    } catch (error) {
        console.error('Get Payments Error:', error.message);

        res.status(500).json({
            success: false,
            message: 'Failed to fetch payments.'
        });
    }
});

// 2. GET SINGLE PAYMENT
// Admin or Payment Owner

router.get('/:id', verifyToken, async (req, res) => {
    try {
        const id = parseInt(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Payment ID.'
            });
        }

        const request = new sql.Request();

        request.input('PaymentID', sql.Int, id);

        const result = await request.query(`
            SELECT
                P.*,
                B.UserID,
                B.CarID,
                U.FullName,
                C.CarName
            FROM Payments P
            INNER JOIN Bookings B ON P.BookingID = B.BookingID
            INNER JOIN Users U ON B.UserID = U.UserID
            INNER JOIN Cars C ON B.CarID = C.CarID
            WHERE P.PaymentID = @PaymentID
        `);

        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Payment not found.'
            });
        }

        const payment = result.recordset[0];

        if (
            req.user.UserRole !== 'Admin' &&
            payment.UserID !== req.user.UserID
        ) {
            return res.status(403).json({
                success: false,
                message: 'Access denied. You can only view your own payments.'
            });
        }

        res.status(200).json({
            success: true,
            payment
        });

    } catch (error) {
        console.error('Single Payment Error:', error.message);

        res.status(500).json({
            success: false,
            message: 'Failed to fetch payment.'
        });
    }
});

// 3. ADD NEW CASH PAYMENT
// Admin Only

router.post('/', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const { BookingID, Amount } = req.body;

        const bookingID = Number(BookingID);
        const numericAmount = Number(Amount);

        if (
            !Number.isInteger(bookingID) ||
            bookingID <= 0 ||
            Amount === undefined ||
            Amount === null ||
            Amount === ''
        ) {
            return res.status(400).json({
                success: false,
                message: 'Valid BookingID and Amount are required.'
            });
        }

        if (!Number.isFinite(numericAmount) || numericAmount < 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid payment amount.'
            });
        }

        const bookingRequest = new sql.Request();

        bookingRequest.input('BookingID', sql.Int, bookingID);

        const bookingResult = await bookingRequest.query(`
            SELECT BookingID, TotalAmount, BookingStatus
            FROM Bookings
            WHERE BookingID = @BookingID
        `);

        if (bookingResult.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found.'
            });
        }

        const booking = bookingResult.recordset[0];

        if (booking.BookingStatus === 'Cancelled') {
            return res.status(400).json({
                success: false,
                message: 'Cannot add payment for a cancelled booking.'
            });
        }

        if (numericAmount !== Number(booking.TotalAmount)) {
            return res.status(400).json({
                success: false,
                message: 'Payment amount must match booking total.'
            });
        }

        const insertRequest = new sql.Request();

        insertRequest.input('BookingID', sql.Int, bookingID);
        insertRequest.input('Amount', sql.Decimal(10, 2), numericAmount);

        const result = await insertRequest.query(`
            INSERT INTO Payments
            (
                BookingID,
                Amount,
                PaymentMethod,
                PaymentStatus
            )
            OUTPUT INSERTED.PaymentID
            VALUES
            (
                @BookingID,
                @Amount,
                'Cash',
                'Pending'
            )
        `);

        res.status(201).json({
            success: true,
            message: 'Cash payment record created successfully!',
            PaymentID: result.recordset[0].PaymentID
        });

    } catch (error) {
        console.error('Add Payment Error:', error.message);

        if (error.number === 2601 || error.number === 2627) {
            return res.status(409).json({
                success: false,
                message: 'Payment record already exists for this booking.'
            });
        }

        res.status(500).json({
            success: false,
            message: 'Failed to create payment.'
        });
    }
});

// 4. UPDATE PAYMENT STATUS
// Admin Only

router.put('/:id', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const { PaymentStatus } = req.body;

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Payment ID.'
            });
        }

        if (!['Pending', 'Paid'].includes(PaymentStatus)) {
            return res.status(400).json({
                success: false,
                message: 'PaymentStatus must be Pending or Paid.'
            });
        }

        const request = new sql.Request();

        request.input('PaymentID', sql.Int, id);
        request.input('PaymentStatus', sql.VarChar(30), PaymentStatus);

        const result = await request.query(`
            UPDATE Payments
            SET PaymentStatus = @PaymentStatus
            WHERE PaymentID = @PaymentID
        `);

        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                message: 'Payment not found.'
            });
        }

        res.status(200).json({
            success: true,
            message: 'Payment status updated successfully!'
        });

    } catch (error) {
        console.error('Update Payment Error:', error.message);

        res.status(500).json({
            success: false,
            message: 'Failed to update payment.'
        });
    }
});

// 5. DELETE PAYMENT RECORD
// Admin Only

router.delete('/:id', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const id = parseInt(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Payment ID.'
            });
        }

        const request = new sql.Request();

        request.input('PaymentID', sql.Int, id);

        const result = await request.query(`
            DELETE FROM Payments
            WHERE PaymentID = @PaymentID
        `);

        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                message: 'Payment not found.'
            });
        }

        res.status(200).json({
            success: true,
            message: 'Payment record deleted successfully!'
        });

    } catch (error) {
        console.error('Delete Payment Error:', error.message);

        res.status(500).json({
            success: false,
            message: 'Failed to delete payment.'
        });
    }
});

module.exports = router