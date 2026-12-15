const jwt = require('jsonwebtoken');

// VERIFY JWT TOKEN
const verifyToken = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({
                success: false,
                message: 'Access denied. Token required.'
            });
        }

        const token = authHeader.split(' ')[1];

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        req.user = decoded;

        next();

    } catch (error) {
        return res.status(401).json({
            success: false,
            message: 'Invalid or expired token.'
        });
    }
};

// ADMIN ROLE CHECK
const verifyAdmin = (req, res, next) => {
    if (!req.user || req.user.UserRole !== 'Admin') {
        return res.status(403).json({
            success: false,
            message: 'Access denied. Admin only.'
        });
    }

    next();
};

// CUSTOMER ROLE CHECK
const verifyCustomer = (req, res, next) => {
    if (!req.user || req.user.UserRole !== 'Customer') {
        return res.status(403).json({
            success: false,
            message: 'Access denied. Customer only.'
        });
    }

    next();
};

module.exports = {
    verifyToken,
    verifyAdmin,
    verifyCustomer
};