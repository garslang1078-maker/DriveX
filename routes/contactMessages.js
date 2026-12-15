
const express = require('express');
const router = express.Router();

const { sql } = require('../config/db');

const {
    verifyToken,
    verifyAdmin,
    verifyCustomer
} = require('../middleware/auth');

// ==========================================
// EXISTING CONTACT FORM APIs
// ==========================================

// GET ALL CONTACT MESSAGES (ADMIN)
router.get('/', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const result = await sql.query(`
            SELECT *
            FROM ContactMessages
            ORDER BY MessageID DESC
        `);

        res.json({
            success: true,
            totalMessages: result.recordset.length,
            messages: result.recordset
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// GET SINGLE CONTACT MESSAGE
router.get('/:id', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ success: false, message: 'Invalid Message ID.' });
        }

        const request = new sql.Request();
        request.input('MessageID', sql.Int, id);

        const result = await request.query(`
            SELECT * FROM ContactMessages WHERE MessageID = @MessageID
        `);

        if (!result.recordset.length) {
            return res.status(404).json({ success: false, message: 'Message not found.' });
        }

        res.json({ success: true, contactMessage: result.recordset[0] });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// CREATE PUBLIC CONTACT MESSAGE
router.post('/', async (req, res) => {
    try {
        const { FullName, Email, Subject, Message } = req.body;

        if (
            typeof FullName !== 'string' ||
            typeof Email !== 'string' ||
            typeof Message !== 'string' ||
            !FullName.trim() ||
            !Email.trim() ||
            !Message.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: 'FullName, Email and Message are required.'
            });
        }

        if (
            FullName.length > 100 ||
            Email.length > 100 ||
            (Subject && (typeof Subject !== 'string' || Subject.length > 150)) ||
            Message.length > 1000
        ) {
            return res.status(400).json({
                success: false,
                message: 'One or more fields exceed the allowed length.'
            });
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailRegex.test(Email.trim())) {
            return res.status(400).json({
                success: false,
                message: 'Invalid email address.'
            });
        }

        const request = new sql.Request();

        request.input('FullName', sql.VarChar(100), FullName.trim());
        request.input('Email', sql.VarChar(100), Email.trim());
        request.input('Subject', sql.VarChar(150), Subject ? Subject.trim() : null);
        request.input('Message', sql.VarChar(1000), Message.trim());

        const result = await request.query(`
            INSERT INTO ContactMessages
            (FullName, Email, Subject, Message)
            OUTPUT INSERTED.*
            VALUES
            (@FullName, @Email, @Subject, @Message)
        `);

        res.status(201).json({
            success: true,
            message: 'Contact message submitted successfully!',
            contactMessage: result.recordset[0]
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// UPDATE CONTACT MESSAGE
router.put('/:id', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const id = Number(req.params.id);
        const { FullName, Email, Subject, Message } = req.body;

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ success: false, message: 'Invalid Message ID.' });
        }

        if (
            typeof FullName !== 'string' ||
            typeof Email !== 'string' ||
            typeof Message !== 'string' ||
            !FullName.trim() ||
            !Email.trim() ||
            !Message.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: 'FullName, Email and Message are required.'
            });
        }

        if (
            FullName.length > 100 ||
            Email.length > 100 ||
            (Subject && (typeof Subject !== 'string' || Subject.length > 150)) ||
            Message.length > 1000
        ) {
            return res.status(400).json({
                success: false,
                message: 'One or more fields exceed the allowed length.'
            });
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailRegex.test(Email.trim())) {
            return res.status(400).json({
                success: false,
                message: 'Invalid email address.'
            });
        }

        const request = new sql.Request();

        request.input('MessageID', sql.Int, id);
        request.input('FullName', sql.VarChar(100), FullName.trim());
        request.input('Email', sql.VarChar(100), Email.trim());
        request.input('Subject', sql.VarChar(150), Subject ? Subject.trim() : null);
        request.input('Message', sql.VarChar(1000), Message.trim());

        const result = await request.query(`
            UPDATE ContactMessages
            SET FullName = @FullName,
                Email = @Email,
                Subject = @Subject,
                Message = @Message
            OUTPUT INSERTED.*
            WHERE MessageID = @MessageID
        `);

        if (!result.recordset.length) {
            return res.status(404).json({ success: false, message: 'Message not found.' });
        }

        res.json({
            success: true,
            message: 'Contact message updated successfully!',
            contactMessage: result.recordset[0]
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// DELETE CONTACT MESSAGE
router.delete('/:id', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ success: false, message: 'Invalid Message ID.' });
        }

        const request = new sql.Request();
        request.input('MessageID', sql.Int, id);

        const result = await request.query(`
            DELETE FROM ContactMessages WHERE MessageID = @MessageID
        `);

        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({ success: false, message: 'Message not found.' });
        }

        res.json({ success: true, message: 'Contact message deleted successfully!' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ==========================================
// CUSTOMER AND ADMIN CHAT APIs
// ==========================================

// CUSTOMER: GET OWN CONVERSATION
router.get('/chat/my', verifyToken, verifyCustomer, async (req, res) => {
    try {
        const request = new sql.Request();
        request.input('UserID', sql.Int, req.user.UserID);

        const result = await request.query(`
            SELECT MessageID, UserID, SenderRole,
                   MessageText, IsRead, CreatedAt
            FROM Messages
            WHERE UserID = @UserID
            ORDER BY CreatedAt ASC, MessageID ASC
        `);

        res.json({ success: true, messages: result.recordset });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// CUSTOMER: SEND MESSAGE
router.post('/chat/send', verifyToken, verifyCustomer, async (req, res) => {
    try {
        const { MessageText } = req.body;

        if (typeof MessageText !== 'string' || !MessageText.trim()) {
            return res.status(400).json({
                success: false,
                message: 'Message cannot be empty.'
            });
        }

        if (MessageText.length > 2000) {
            return res.status(400).json({
                success: false,
                message: 'Message cannot exceed 2000 characters.'
            });
        }

        const request = new sql.Request();

        request.input('UserID', sql.Int, req.user.UserID);
        request.input('MessageText', sql.NVarChar(sql.MAX), MessageText.trim());

        const result = await request.query(`
            INSERT INTO Messages (UserID, SenderRole, MessageText)
            OUTPUT INSERTED.*
            VALUES (@UserID, 'Customer', @MessageText)
        `);

        res.status(201).json({
            success: true,
            message: 'Message sent successfully!',
            data: result.recordset[0]
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ADMIN: GET ALL CHAT MESSAGES
router.get('/chat/admin', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const result = await sql.query(`
            SELECT M.MessageID, M.UserID,
                   U.FullName, U.Email,
                   M.SenderRole, M.MessageText,
                   M.IsRead, M.CreatedAt
            FROM Messages M
            INNER JOIN Users U ON M.UserID = U.UserID
            ORDER BY M.CreatedAt ASC, M.MessageID ASC
        `);

        res.json({ success: true, messages: result.recordset });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ADMIN: GET ONE CUSTOMER CONVERSATION
router.get('/chat/admin/:userId', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const userId = Number(req.params.userId);

        if (!Number.isInteger(userId) || userId <= 0) {
            return res.status(400).json({ success: false, message: 'Invalid User ID.' });
        }

        const request = new sql.Request();
        request.input('UserID', sql.Int, userId);

        const result = await request.query(`
            SELECT M.MessageID, M.UserID,
                   U.FullName, U.Email,
                   M.SenderRole, M.MessageText,
                   M.IsRead, M.CreatedAt
            FROM Messages M
            INNER JOIN Users U ON M.UserID = U.UserID
            WHERE M.UserID = @UserID
            ORDER BY M.CreatedAt ASC, M.MessageID ASC
        `);

        res.json({ success: true, messages: result.recordset });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ADMIN: REPLY TO CUSTOMER
router.post('/chat/reply', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const { UserID, MessageText } = req.body;

        if (!Number.isInteger(Number(UserID)) || Number(UserID) <= 0) {
            return res.status(400).json({ success: false, message: 'Valid UserID is required.' });
        }

        if (typeof MessageText !== 'string' || !MessageText.trim()) {
            return res.status(400).json({ success: false, message: 'Message cannot be empty.' });
        }

        if (MessageText.length > 2000) {
            return res.status(400).json({ success: false, message: 'Message is too long.' });
        }

        const request = new sql.Request();

        request.input('UserID', sql.Int, Number(UserID));
        request.input('MessageText', sql.NVarChar(sql.MAX), MessageText.trim());

        const result = await request.query(`
            INSERT INTO Messages (UserID, SenderRole, MessageText)
            OUTPUT INSERTED.*
            SELECT UserID, 'Admin', @MessageText
            FROM Users
            WHERE UserID = @UserID AND UserRole = 'Customer'
        `);

        if (!result.recordset.length) {
            return res.status(404).json({ success: false, message: 'Customer not found.' });
        }

        res.status(201).json({
            success: true,
            message: 'Admin reply sent successfully!',
            data: result.recordset[0]
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

module.exports = router;

const express = require('express');
const router = express.Router();

const { sql } = require('../config/db');

const {
    verifyToken,
    verifyAdmin,
    verifyCustomer
} = require('../middleware/auth');

// ==========================================
// CUSTOMER AND ADMIN CHAT APIs
// IMPORTANT: These routes must come before /:id
// ==========================================

// CUSTOMER: GET OWN CONVERSATION
router.get('/chat/my', verifyToken, verifyCustomer, async (req, res) => {
    try {
        const request = new sql.Request();

        request.input('UserID', sql.Int, req.user.UserID);

        const result = await request.query(`
            SELECT MessageID, UserID, SenderRole,
                   MessageText, IsRead, CreatedAt
            FROM Messages
            WHERE UserID = @UserID
            ORDER BY CreatedAt ASC, MessageID ASC
        `);

        res.json({
            success: true,
            messages: result.recordset
        });

    } catch (error) {
        console.error('Customer Messages Error:', error);

        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// CUSTOMER: SEND MESSAGE
router.post('/chat/send', verifyToken, verifyCustomer, async (req, res) => {
    try {
        const { MessageText } = req.body;

        if (
            typeof MessageText !== 'string' ||
            !MessageText.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: 'Message cannot be empty.'
            });
        }

        if (MessageText.trim().length > 2000) {
            return res.status(400).json({
                success: false,
                message: 'Message cannot exceed 2000 characters.'
            });
        }

        const request = new sql.Request();

        request.input('UserID', sql.Int, req.user.UserID);

        request.input(
            'MessageText',
            sql.NVarChar(sql.MAX),
            MessageText.trim()
        );

        const result = await request.query(`
            INSERT INTO Messages
            (UserID, SenderRole, MessageText)
            OUTPUT INSERTED.*
            VALUES
            (@UserID, 'Customer', @MessageText)
        `);

        res.status(201).json({
            success: true,
            message: 'Message sent successfully!',
            data: result.recordset[0]
        });

    } catch (error) {
        console.error('Send Customer Message Error:', error);

        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// ADMIN: GET ALL CUSTOMER CONVERSATIONS
router.get('/chat/admin', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const result = await sql.query(`
            SELECT
                M.MessageID,
                M.UserID,
                U.FullName,
                U.Email,
                M.SenderRole,
                M.MessageText,
                M.IsRead,
                M.CreatedAt
            FROM Messages M
            INNER JOIN Users U
                ON M.UserID = U.UserID
            ORDER BY M.CreatedAt DESC, M.MessageID DESC
        `);

        res.json({
            success: true,
            messages: result.recordset
        });

    } catch (error) {
        console.error('Admin Messages Error:', error);

        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// ADMIN: GET ONE CUSTOMER CONVERSATION
router.get('/chat/admin/:userId', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const userId = Number(req.params.userId);

        if (!Number.isInteger(userId) || userId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid User ID.'
            });
        }

        const request = new sql.Request();

        request.input('UserID', sql.Int, userId);

        const result = await request.query(`
            SELECT
                M.MessageID,
                M.UserID,
                U.FullName,
                U.Email,
                M.SenderRole,
                M.MessageText,
                M.IsRead,
                M.CreatedAt
            FROM Messages M
            INNER JOIN Users U
                ON M.UserID = U.UserID
            WHERE M.UserID = @UserID
            ORDER BY M.CreatedAt ASC, M.MessageID ASC
        `);

        res.json({
            success: true,
            messages: result.recordset
        });

    } catch (error) {
        console.error('Customer Conversation Error:', error);

        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// ADMIN: REPLY TO CUSTOMER
router.post('/chat/reply', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const { UserID, MessageText } = req.body;

        const userId = Number(UserID);

        if (!Number.isInteger(userId) || userId <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Valid UserID is required.'
            });
        }

        if (
            typeof MessageText !== 'string' ||
            !MessageText.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: 'Message cannot be empty.'
            });
        }

        if (MessageText.trim().length > 2000) {
            return res.status(400).json({
                success: false,
                message: 'Message cannot exceed 2000 characters.'
            });
        }

        const request = new sql.Request();

        request.input('UserID', sql.Int, userId);

        request.input(
            'MessageText',
            sql.NVarChar(sql.MAX),
            MessageText.trim()
        );

        const result = await request.query(`
            INSERT INTO Messages
            (UserID, SenderRole, MessageText)
            OUTPUT INSERTED.*
            SELECT
                UserID,
                'Admin',
                @MessageText
            FROM Users
            WHERE UserID = @UserID
              AND UserRole = 'Customer'
        `);

        if (!result.recordset.length) {
            return res.status(404).json({
                success: false,
                message: 'Customer not found.'
            });
        }

        res.status(201).json({
            success: true,
            message: 'Admin reply sent successfully!',
            data: result.recordset[0]
        });

    } catch (error) {
        console.error('Admin Reply Error:', error);

        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// ==========================================
// EXISTING CONTACT FORM APIs
// ==========================================

// GET ALL CONTACT MESSAGES (ADMIN)
router.get('/', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const result = await sql.query(`
            SELECT *
            FROM ContactMessages
            ORDER BY MessageID DESC
        `);

        res.json({
            success: true,
            totalMessages: result.recordset.length,
            messages: result.recordset
        });

    } catch (error) {
        console.error('Get Contact Messages Error:', error);

        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// CREATE PUBLIC CONTACT MESSAGE
router.post('/', async (req, res) => {
    try {
        const { FullName, Email, Subject, Message } = req.body;

        if (
            typeof FullName !== 'string' ||
            typeof Email !== 'string' ||
            typeof Message !== 'string' ||
            !FullName.trim() ||
            !Email.trim() ||
            !Message.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: 'FullName, Email and Message are required.'
            });
        }

        if (
            FullName.trim().length > 100 ||
            Email.trim().length > 100 ||
            (Subject && (
                typeof Subject !== 'string' ||
                Subject.trim().length > 150
            )) ||
            Message.trim().length > 1000
        ) {
            return res.status(400).json({
                success: false,
                message: 'One or more fields exceed the allowed length.'
            });
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailRegex.test(Email.trim())) {
            return res.status(400).json({
                success: false,
                message: 'Invalid email address.'
            });
        }

        const request = new sql.Request();

        request.input('FullName', sql.VarChar(100), FullName.trim());
        request.input('Email', sql.VarChar(100), Email.trim());

        request.input(
            'Subject',
            sql.VarChar(150),
            Subject ? Subject.trim() : null
        );

        request.input('Message', sql.VarChar(1000), Message.trim());

        const result = await request.query(`
            INSERT INTO ContactMessages
            (FullName, Email, Subject, Message)
            OUTPUT INSERTED.*
            VALUES
            (@FullName, @Email, @Subject, @Message)
        `);

        res.status(201).json({
            success: true,
            message: 'Contact message submitted successfully!',
            contactMessage: result.recordset[0]
        });

    } catch (error) {
        console.error('Create Contact Message Error:', error);

        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// GET SINGLE CONTACT MESSAGE (ADMIN)
router.get('/:id', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Message ID.'
            });
        }

        const request = new sql.Request();

        request.input('MessageID', sql.Int, id);

        const result = await request.query(`
            SELECT *
            FROM ContactMessages
            WHERE MessageID = @MessageID
        `);

        if (!result.recordset.length) {
            return res.status(404).json({
                success: false,
                message: 'Message not found.'
            });
        }

        res.json({
            success: true,
            contactMessage: result.recordset[0]
        });

    } catch (error) {
        console.error('Get Single Contact Message Error:', error);

        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// UPDATE CONTACT MESSAGE (ADMIN)
router.put('/:id', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const id = Number(req.params.id);

        const { FullName, Email, Subject, Message } = req.body;

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Message ID.'
            });
        }

        if (
            typeof FullName !== 'string' ||
            typeof Email !== 'string' ||
            typeof Message !== 'string' ||
            !FullName.trim() ||
            !Email.trim() ||
            !Message.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: 'FullName, Email and Message are required.'
            });
        }

        if (
            FullName.trim().length > 100 ||
            Email.trim().length > 100 ||
            (Subject && (
                typeof Subject !== 'string' ||
                Subject.trim().length > 150
            )) ||
            Message.trim().length > 1000
        ) {
            return res.status(400).json({
                success: false,
                message: 'One or more fields exceed the allowed length.'
            });
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailRegex.test(Email.trim())) {
            return res.status(400).json({
                success: false,
                message: 'Invalid email address.'
            });
        }

        const request = new sql.Request();

        request.input('MessageID', sql.Int, id);
        request.input('FullName', sql.VarChar(100), FullName.trim());
        request.input('Email', sql.VarChar(100), Email.trim());

        request.input(
            'Subject',
            sql.VarChar(150),
            Subject ? Subject.trim() : null
        );

        request.input('Message', sql.VarChar(1000), Message.trim());

        const result = await request.query(`
            UPDATE ContactMessages
            SET
                FullName = @FullName,
                Email = @Email,
                Subject = @Subject,
                Message = @Message
            OUTPUT INSERTED.*
            WHERE MessageID = @MessageID
        `);

        if (!result.recordset.length) {
            return res.status(404).json({
                success: false,
                message: 'Message not found.'
            });
        }

        res.json({
            success: true,
            message: 'Contact message updated successfully!',
            contactMessage: result.recordset[0]
        });

    } catch (error) {
        console.error('Update Contact Message Error:', error);

        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// DELETE CONTACT MESSAGE (ADMIN)
router.delete('/:id', verifyToken, verifyAdmin, async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Message ID.'
            });
        }

        const request = new sql.Request();

        request.input('MessageID', sql.Int, id);

        const result = await request.query(`
            DELETE FROM ContactMessages
            WHERE MessageID = @MessageID
        `);

        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({
                success: false,
                message: 'Message not found.'
            });
        }

        res.json({
            success: true,
            message: 'Contact message deleted successfully!'
        });

    } catch (error) {
        console.error('Delete Contact Message Error:', error);

        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

module.exports = router;
