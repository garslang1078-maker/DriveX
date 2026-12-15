const express = require('express');
const router = express.Router();

const { sql } = require('../config/db');
const {
    verifyToken,
    verifyAdmin
} = require('../middleware/auth');

// 1. GET ALL CATEGORIES (PUBLIC)
router.get('/', async (req, res) => {
    try {
        const result = await sql.query(`
            SELECT *
            FROM Categories
            ORDER BY CategoryID DESC
        `);

        res.json({
            success: true,
            totalCategories: result.recordset.length,
            categories: result.recordset
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// 2. GET SINGLE CATEGORY (PUBLIC)
router.get('/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id);

        if (isNaN(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Category ID.'
            });
        }

        const result = await sql.query(`
            SELECT *
            FROM Categories
            WHERE CategoryID = ${id}
        `);

        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Category not found.'
            });
        }

        res.json({
            success: true,
            category: result.recordset[0]
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// 3. CREATE CATEGORY (ADMIN ONLY)
router.post('/', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const { CategoryName, Description } = req.body;

        if (!CategoryName || !CategoryName.trim()) {
            return res.status(400).json({
                success: false,
                message: 'CategoryName is required.'
            });
        }

        const result = await new sql.Request()
            .input('CategoryName', sql.VarChar(50), CategoryName.trim())
            .input('Description', sql.VarChar(255), Description || null)
            .query(`
                INSERT INTO Categories (CategoryName, Description)
                OUTPUT INSERTED.*
                VALUES (@CategoryName, @Description)
            `);

        res.status(201).json({
            success: true,
            message: 'Category created successfully.',
            category: result.recordset[0]
        });

    } catch (error) {
        const status = error.number === 2627 || error.number === 2601 ? 409 : 500;

        res.status(status).json({
            success: false,
            message: status === 409
                ? 'Category already exists.'
                : error.message
        });
    }
});

// 4. UPDATE CATEGORY (ADMIN ONLY)
router.put('/:id', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const { CategoryName, Description } = req.body;

        if (isNaN(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Category ID.'
            });
        }

        if (!CategoryName || !CategoryName.trim()) {
            return res.status(400).json({
                success: false,
                message: 'CategoryName is required.'
            });
        }

        const result = await new sql.Request()
            .input('CategoryID', sql.Int, id)
            .input('CategoryName', sql.VarChar(50), CategoryName.trim())
            .input('Description', sql.VarChar(255), Description || null)
            .query(`
                UPDATE Categories
                SET CategoryName = @CategoryName,
                    Description = @Description
                OUTPUT INSERTED.*
                WHERE CategoryID = @CategoryID
            `);

        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Category not found.'
            });
        }

        res.json({
            success: true,
            message: 'Category updated successfully.',
            category: result.recordset[0]
        });

    } catch (error) {
        const status = error.number === 2627 || error.number === 2601 ? 409 : 500;

        res.status(status).json({
            success: false,
            message: status === 409
                ? 'Category name already exists.'
                : error.message
        });
    }
});

// 5. DELETE CATEGORY (ADMIN ONLY)
router.delete('/:id', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const id = parseInt(req.params.id);

        if (isNaN(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Category ID.'
            });
        }

        const result = await new sql.Request()
            .input('CategoryID', sql.Int, id)
            .query(`
                DELETE FROM Categories
                OUTPUT DELETED.*
                WHERE CategoryID = @CategoryID
            `);

        if (result.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Category not found.'
            });
        }

        res.json({
            success: true,
            message: 'Category deleted successfully.',
            category: result.recordset[0]
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Unable to delete category. It may be linked with existing cars.'
        });
    }
});

module.exports = router;