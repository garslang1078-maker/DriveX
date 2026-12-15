
const express = require('express');
const router = express.Router();

const { sql } = require('../config/db');

const {
    verifyToken,
    verifyAdmin
} = require('../middleware/auth');

// 1. GET ALL CARS
// Customer: Available cars only
// Admin: All cars
router.get('/', async (req, res) => {
    try {
        const request = new sql.Request();

        let query = `
            SELECT C.*, CAT.CategoryName
            FROM Cars C
            LEFT JOIN Categories CAT
            ON C.CategoryID = CAT.CategoryID
        `;

        // Check whether the request belongs to an Admin
        const token = req.headers.authorization;

        let isAdmin = false;

        if (token) {
            try {
                const jwt = require('jsonwebtoken');
                const decoded = jwt.verify(
                    token.split(' ')[1],
                    process.env.JWT_SECRET
                );

                isAdmin = decoded.UserRole === 'Admin';
            } catch (error) {
                isAdmin = false;
            }
        }

        // Customers and public visitors only see available cars
        if (!isAdmin) {
            query += ` WHERE C.AvailabilityStatus = 'Available'`;
        }

        query += ` ORDER BY C.CarID DESC`;

        const result = await request.query(query);

        res.json({
            success: true,
            totalCars: result.recordset.length,
            cars: result.recordset
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// 2. GET SINGLE CAR
router.get('/:id', async (req, res) => {
    try {
        const carId = Number(req.params.id);

        if (!Number.isInteger(carId) || carId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Car ID.'
            });
        }

        const request = new sql.Request();
        request.input('CarID', sql.Int, carId);

        const result = await request.query(`
            SELECT C.*, CAT.CategoryName
            FROM Cars C
            LEFT JOIN Categories CAT
            ON C.CategoryID = CAT.CategoryID
            WHERE C.CarID = @CarID
        `);

        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Car not found.'
            });
        }

        const car = result.recordset[0];

        // Only Admin can view unavailable cars
        let isAdmin = false;
        const token = req.headers.authorization;

        if (token) {
            try {
                const jwt = require('jsonwebtoken');
                const decoded = jwt.verify(
                    token.split(' ')[1],
                    process.env.JWT_SECRET
                );

                isAdmin = decoded.UserRole === 'Admin';
            } catch (error) {
                isAdmin = false;
            }
        }

        if (!isAdmin && car.AvailabilityStatus !== 'Available') {
            return res.status(404).json({
                success: false,
                message: 'This car is currently unavailable.'
            });
        }

        res.json({
            success: true,
            car
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// 3. ADD NEW CAR (ADMIN ONLY)
router.post('/', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const {
            CarName, Brand, ModelYear, DailyRate,
            FuelType, Transmission, Seats,
            ImageURL, Description, AvailabilityStatus,
            CategoryID
        } = req.body;

        if (!CarName || !Brand || DailyRate === undefined ||
            !Number.isFinite(Number(DailyRate)) ||
            Number(DailyRate) < 0) {
            return res.status(400).json({
                success: false,
                message: 'Valid CarName, Brand and DailyRate are required.'
            });
        }

        const request = new sql.Request();

        request.input('CarName', sql.VarChar(100), CarName);
        request.input('Brand', sql.VarChar(50), Brand);
        request.input('ModelYear', sql.Int,
            ModelYear ? Number(ModelYear) : null);
        request.input('DailyRate', sql.Decimal(10, 2), Number(DailyRate));
        request.input('FuelType', sql.VarChar(30), FuelType || null);
        request.input('Transmission', sql.VarChar(30), Transmission || null);
        request.input('Seats', sql.Int, Seats ? Number(Seats) : null);
        request.input('ImageURL', sql.VarChar(500), ImageURL || null);
        request.input('Description', sql.VarChar(500), Description || null);
        request.input('AvailabilityStatus', sql.VarChar(20),
            AvailabilityStatus || 'Available');
        request.input('CategoryID', sql.Int,
            CategoryID ? Number(CategoryID) : null);

        const result = await request.query(`
            INSERT INTO Cars (
                CarName, Brand, ModelYear, DailyRate,
                FuelType, Transmission, Seats,
                ImageURL, Description, AvailabilityStatus,
                CategoryID
            )
            OUTPUT INSERTED.*
            VALUES (
                @CarName, @Brand, @ModelYear, @DailyRate,
                @FuelType, @Transmission, @Seats,
                @ImageURL, @Description, @AvailabilityStatus,
                @CategoryID
            )
        `);

        res.status(201).json({
            success: true,
            message: 'Car added successfully!',
            car: result.recordset[0]
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// 4. UPDATE CAR (ADMIN ONLY)
router.put('/:id', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const carId = Number(req.params.id);

        if (!Number.isInteger(carId) || carId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Car ID.'
            });
        }

        const fields = {
            CarName: { type: sql.VarChar(100) },
            Brand: { type: sql.VarChar(50) },
            ModelYear: { type: sql.Int },
            DailyRate: { type: sql.Decimal(10, 2) },
            FuelType: { type: sql.VarChar(30) },
            Transmission: { type: sql.VarChar(30) },
            Seats: { type: sql.Int },
            ImageURL: { type: sql.VarChar(500) },
            Description: { type: sql.VarChar(500) },
            AvailabilityStatus: { type: sql.VarChar(20) },
            CategoryID: { type: sql.Int }
        };

        const request = new sql.Request();
        request.input('CarID', sql.Int, carId);

        const updates = [];

        for (const [field, definition] of Object.entries(fields)) {
            if (Object.prototype.hasOwnProperty.call(req.body, field)) {
                const value = req.body[field];

                if (field === 'DailyRate' &&
                    (!Number.isFinite(Number(value)) || Number(value) < 0)) {
                    return res.status(400).json({
                        success: false,
                        message: 'DailyRate must be a valid non-negative number.'
                    });
                }

                request.input(field, definition.type,
                    value === '' ? null :
                    (['ModelYear', 'Seats', 'CategoryID'].includes(field) &&
                    value !== null ? Number(value) :
                    field === 'DailyRate' ? Number(value) : value));

                updates.push(`${field} = @${field}`);
            }
        }

        if (updates.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Provide at least one field to update.'
            });
        }

        const result = await request.query(`
            UPDATE Cars
            SET ${updates.join(', ')}
            OUTPUT INSERTED.*
            WHERE CarID = @CarID
        `);

        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Car not found.'
            });
        }

        res.json({
            success: true,
            message: 'Car updated successfully!',
            car: result.recordset[0]
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// 5. DELETE CAR (ADMIN ONLY)
router.delete('/:id', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const carId = Number(req.params.id);

        if (!Number.isInteger(carId) || carId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Car ID.'
            });
        }

        const request = new sql.Request();
        request.input('CarID', sql.Int, carId);

        const result = await request.query(`
            DELETE FROM Cars
            WHERE CarID = @CarID
        `);

        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                message: 'Car not found.'
            });
        }

        res.json({
            success: true,
            message: 'Car deleted successfully!'
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

module.exports = router;
