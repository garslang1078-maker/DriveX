
const express = require('express');
const router = express.Router();

const { sql } = require('../config/db');

const {
    verifyToken,
    verifyAdmin
} = require('../middleware/auth');

// GET ALL CUSTOMERS (ADMIN ONLY)
router.get('/', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const result = await sql.query(`
            SELECT
                U.UserID,
                U.FullName,
                U.Email,
                U.Phone,
                COUNT(B.BookingID) AS TotalBookings
            FROM Users U
            LEFT JOIN Bookings B
                ON U.UserID = B.UserID
            WHERE U.UserRole = 'Customer'
            GROUP BY
                U.UserID,
                U.FullName,
                U.Email,
                U.Phone
            ORDER BY U.UserID DESC
        `);

        res.json({
            success: true,
            customers: result.recordset
        });

    } catch (error) {
        console.error('Customers Error:', error);

        res.status(500).json({
            success: false,
            message: 'Unable to load customers'
        });
    }
});

// GET CUSTOMER DETAILS
router.get('/:id', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const request = new sql.Request();

        request.input(
            'UserID',
            sql.Int,
            Number(req.params.id)
        );

        const result = await request.query(`
            SELECT
                U.UserID,
                U.FullName,
                U.Email,
                U.Phone,
                U.UserRole,
                COUNT(B.BookingID) AS TotalBookings
            FROM Users U
            LEFT JOIN Bookings B
                ON U.UserID = B.UserID
            WHERE U.UserID = @UserID
              AND U.UserRole = 'Customer'
            GROUP BY
                U.UserID,
                U.FullName,
                U.Email,
                U.Phone,
                U.UserRole
        `);

        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Customer not found'
            });
        }

        res.json({
            success: true,
            customer: result.recordset[0]
        });

    } catch (error) {
        console.error('Customer Details Error:', error);

        res.status(500).json({
            success: false,
            message: 'Unable to load customer details'
        });
    }
});

module.exports = router;
