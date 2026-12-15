const express = require('express');
const router = express.Router();

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const { sql } = require('../config/db');

// 1. CUSTOMER REGISTRATION
router.post('/register', async (req, res) => {
    try {
        const { FullName, Email, Password, Phone } = req.body;

        if (!FullName || !Email || !Password) {
            return res.status(400).json({
                success: false,
                message: 'FullName, Email and Password are required.'
            });
        }

        if (Password.length < 8) {
            return res.status(400).json({
                success: false,
                message: 'Password must contain at least 8 characters.'
            });
        }

        const request = new sql.Request();

        request.input('Email', sql.VarChar(100), Email);

        const existingUser = await request.query(`
            SELECT UserID FROM Users WHERE Email = @Email
        `);

        if (existingUser.recordset.length > 0) {
            return res.status(409).json({
                success: false,
                message: 'Email already registered.'
            });
        }

        const hashedPassword = await bcrypt.hash(Password, 10);

        const insertRequest = new sql.Request();

        insertRequest.input('FullName', sql.VarChar(100), FullName);
        insertRequest.input('Email', sql.VarChar(100), Email);
        insertRequest.input('PasswordHash', sql.VarChar(255), hashedPassword);
        insertRequest.input('Phone', sql.VarChar(20), Phone || null);
console.log("Registering user in database:", await sql.query("SELECT DB_NAME() AS CurrentDatabase"));
        const result = await insertRequest.query(`
            INSERT INTO Users
            (FullName, Email, PasswordHash, Phone, UserRole)
            OUTPUT INSERTED.UserID, INSERTED.FullName,
                   INSERTED.Email, INSERTED.Phone,
                   INSERTED.UserRole
            VALUES
            (@FullName, @Email, @PasswordHash, @Phone, 'Customer')
        `);

        res.status(201).json({
            success: true,
            message: 'Registration successful!',
            user: result.recordset[0]
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// 2. USER LOGIN
router.post('/login', async (req, res) => {
    try {
        const { Email, Password } = req.body;

        if (!Email || !Password) {
            return res.status(400).json({
                success: false,
                message: 'Email and Password are required.'
            });
        }

        const request = new sql.Request();

        request.input('Email', sql.VarChar(100), Email);
console.log("LOGIN EMAIL:", Email);
        const result = await request.query(`
            SELECT UserID, FullName, Email,
                   PasswordHash, UserRole
            FROM Users
            WHERE Email = @Email
        `);

        if (result.recordset.length === 0) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password.'
            });
        }

        const user = result.recordset[0];

        const isMatch = await bcrypt.compare(
            Password,
            user.PasswordHash
        );

        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password.'
            });
        }

        const token = jwt.sign(
            {
                UserID: user.UserID,
                UserRole: user.UserRole
            },
            process.env.JWT_SECRET,
            { expiresIn: '1d' }
        );

        res.json({
            success: true,
            message: 'Login successful!',
            token,
            user: {
                UserID: user.UserID,
                FullName: user.FullName,
                Email: user.Email,
                UserRole: user.UserRole
            }
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

module.exports = router;