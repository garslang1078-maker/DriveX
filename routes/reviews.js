const express = require('express');
const router = express.Router();

const { sql } = require('../config/db');
const {
    verifyToken,
    verifyAdmin,
    verifyCustomer
} = require('../middleware/auth');

// 1. GET ALL REVIEWS (PUBLIC)
router.get('/', async (req, res) => {
    try {
        const result = await sql.query(`
            SELECT
                R.ReviewID,
                R.UserID,
                R.CarID,
                R.Rating,
                R.Comment,
                R.ReviewDate,
                U.FullName,
                C.CarName,
                C.Brand
            FROM Reviews R
            INNER JOIN Users U ON R.UserID = U.UserID
            INNER JOIN Cars C ON R.CarID = C.CarID
            ORDER BY R.ReviewID DESC
        `);

        res.json({
            success: true,
            totalReviews: result.recordset.length,
            reviews: result.recordset
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// 2. GET SINGLE REVIEW (PUBLIC)
router.get('/:id', async (req, res) => {
    try {
        const reviewId = Number(req.params.id);

        if (!Number.isInteger(reviewId) || reviewId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Review ID.'
            });
        }

        const request = new sql.Request();
        request.input('ReviewID', sql.Int, reviewId);

        const result = await request.query(`
            SELECT *
            FROM Reviews
            WHERE ReviewID = @ReviewID
        `);

        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Review not found.'
            });
        }

        res.json({
            success: true,
            review: result.recordset[0]
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// 3. CREATE REVIEW (CUSTOMER ONLY)
router.post('/', verifyToken, verifyCustomer, async (req, res) => {
    try {
        const { CarID, Rating, Comment } = req.body;

        if (!CarID || !Rating) {
            return res.status(400).json({
                success: false,
                message: 'CarID and Rating are required.'
            });
        }

        const carId = Number(CarID);
        const rating = Number(Rating);

        if (!Number.isInteger(carId) || carId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Car ID.'
            });
        }

        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
            return res.status(400).json({
                success: false,
                message: 'Rating must be between 1 and 5.'
            });
        }

        if (Comment !== undefined &&
            Comment !== null &&
            (typeof Comment !== 'string' || Comment.length > 500)) {
            return res.status(400).json({
                success: false,
                message: 'Comment must be a string of maximum 500 characters.'
            });
        }

        const request = new sql.Request();

        // UserID JWT token se li jayegi
        request.input('UserID', sql.Int, req.user.UserID);
        request.input('CarID', sql.Int, carId);
        request.input('Rating', sql.Int, rating);
        request.input('Comment', sql.VarChar(500), Comment || null);

        const result = await request.query(`
            INSERT INTO Reviews (UserID, CarID, Rating, Comment)
            OUTPUT INSERTED.*
            VALUES (@UserID, @CarID, @Rating, @Comment)
        `);

        res.status(201).json({
            success: true,
            message: 'Review created successfully!',
            review: result.recordset[0]
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// 4. UPDATE REVIEW (OWNER OR ADMIN)
router.put('/:id', verifyToken, async (req, res) => {
    try {
        const reviewId = Number(req.params.id);
        const { Rating, Comment } = req.body;

        if (!Number.isInteger(reviewId) || reviewId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Review ID.'
            });
        }

        const rating = Number(Rating);

        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
            return res.status(400).json({
                success: false,
                message: 'Rating must be between 1 and 5.'
            });
        }

        if (Comment !== undefined &&
            Comment !== null &&
            (typeof Comment !== 'string' || Comment.length > 500)) {
            return res.status(400).json({
                success: false,
                message: 'Comment must be a string of maximum 500 characters.'
            });
        }

        const request = new sql.Request();

        request.input('ReviewID', sql.Int, reviewId);
        request.input('Rating', sql.Int, rating);
        request.input('Comment', sql.VarChar(500), Comment || null);

        let query = `
            UPDATE Reviews
            SET Rating = @Rating,
                Comment = @Comment
            OUTPUT INSERTED.*
            WHERE ReviewID = @ReviewID
        `;

        // Customer sirf apna review update kar sakta hai
        if (req.user.UserRole !== 'Admin') {
            request.input('UserID', sql.Int, req.user.UserID);
            query += ' AND UserID = @UserID';
        }

        const result = await request.query(query);

        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Review not found or access denied.'
            });
        }

        res.json({
            success: true,
            message: 'Review updated successfully!',
            review: result.recordset[0]
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// 5. DELETE REVIEW (OWNER OR ADMIN)
router.delete('/:id', verifyToken, async (req, res) => {
    try {
        const reviewId = Number(req.params.id);

        if (!Number.isInteger(reviewId) || reviewId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Review ID.'
            });
        }

        const request = new sql.Request();
        request.input('ReviewID', sql.Int, reviewId);

        let query = `
            DELETE FROM Reviews
            WHERE ReviewID = @ReviewID
        `;

        // Customer sirf apna review delete kar sakta hai
        if (req.user.UserRole !== 'Admin') {
            request.input('UserID', sql.Int, req.user.UserID);
            query += ' AND UserID = @UserID';
        }

        const result = await request.query(query);

        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                message: 'Review not found or access denied.'
            });
        }

        res.json({
            success: true,
            message: 'Review deleted successfully!'
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

module.exports = router;