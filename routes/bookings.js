
const express = require('express');
const router = express.Router();

const { sql } = require('../config/db');
const {
    verifyToken,
    verifyCustomer
} = require('../middleware/auth');

// ==========================================
// HELPER FUNCTIONS
// ==========================================

const validID = (id) => Number.isInteger(id) && id > 0;

const checkBookingAccess = async (id, user) => {
    const request = new sql.Request();

    request.input('BookingID', sql.Int, id);

    const result = await request.query(`
        SELECT *
        FROM Bookings
        WHERE BookingID = @BookingID
    `);

    if (result.recordset.length === 0) {
        return { notFound: true };
    }

    const booking = result.recordset[0];

    if (
        user.UserRole !== 'Admin' &&
        booking.UserID !== user.UserID
    ) {
        return { forbidden: true };
    }

    return { booking };
};

// Pending and Confirmed bookings make a car unavailable
const syncCarAvailability = async (carID) => {
    const request = new sql.Request();

    request.input('CarID', sql.Int, carID);

    await request.query(`
        UPDATE Cars
        SET AvailabilityStatus =
            CASE
                WHEN EXISTS (
                    SELECT 1
                    FROM Bookings
                    WHERE CarID = @CarID
                    AND BookingStatus IN ('Pending', 'Confirmed')
                )
                THEN 'Unavailable'
                ELSE 'Available'
            END
        WHERE CarID = @CarID
    `);
};

// ==========================================
// 1. GET ALL BOOKINGS
// ==========================================

router.get('/', verifyToken, async (req, res) => {
    try {
        const request = new sql.Request();

        let query = `
            SELECT
                B.*,
                U.FullName,
                U.Email,
                C.CarName,
                C.Brand,
                C.AvailabilityStatus
            FROM Bookings B
            INNER JOIN Users U ON B.UserID = U.UserID
            INNER JOIN Cars C ON B.CarID = C.CarID
        `;

        if (req.user.UserRole !== 'Admin') {
            request.input('UserID', sql.Int, req.user.UserID);
            query += ` WHERE B.UserID = @UserID`;
        }

        query += ` ORDER BY B.BookingID DESC`;

        const result = await request.query(query);

        res.status(200).json({
            success: true,
            totalBookings: result.recordset.length,
            bookings: result.recordset
        });

    } catch (error) {
        console.error('Get Bookings Error:', error.message);

        res.status(500).json({
            success: false,
            message: 'Failed to fetch bookings.'
        });
    }
});

// ==========================================
// 2. GET SINGLE BOOKING
// ==========================================

router.get('/:id', verifyToken, async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!validID(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Booking ID.'
            });
        }

        const access = await checkBookingAccess(id, req.user);

        if (access.notFound) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found.'
            });
        }

        if (access.forbidden) {
            return res.status(403).json({
                success: false,
                message: 'Access denied.'
            });
        }

        const request = new sql.Request();
        request.input('BookingID', sql.Int, id);

        const result = await request.query(`
            SELECT
                B.*,
                U.FullName,
                U.Email,
                C.CarName,
                C.Brand,
                C.AvailabilityStatus
            FROM Bookings B
            INNER JOIN Users U ON B.UserID = U.UserID
            INNER JOIN Cars C ON B.CarID = C.CarID
            WHERE B.BookingID = @BookingID
        `);

        res.status(200).json({
            success: true,
            booking: result.recordset[0]
        });

    } catch (error) {
        console.error('Single Booking Error:', error.message);

        res.status(500).json({
            success: false,
            message: 'Failed to fetch booking.'
        });
    }
});

// ==========================================
// 3. CREATE NEW BOOKING
// ==========================================

router.post('/', verifyToken, verifyCustomer, async (req, res) => {
    try {
        const {
            CarID,
            PickupDate,
            ReturnDate,
            PickupLocation
        } = req.body;

        if (!CarID || !PickupDate || !ReturnDate) {
            return res.status(400).json({
                success: false,
                message: 'CarID, PickupDate and ReturnDate are required.'
            });
        }

        const carID = Number(CarID);

        if (!validID(carID)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Car ID.'
            });
        }

        const startDate = new Date(PickupDate);
        const endDate = new Date(ReturnDate);

        if (
            Number.isNaN(startDate.getTime()) ||
            Number.isNaN(endDate.getTime()) ||
            endDate <= startDate
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid booking dates.'
            });
        }

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        if (startDate < today) {
            return res.status(400).json({
                success: false,
                message: 'Pickup date cannot be in the past.'
            });
        }

        if (
            PickupLocation !== undefined &&
            (
                typeof PickupLocation !== 'string' ||
                PickupLocation.length > 150
            )
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid pickup location.'
            });
        }

        const totalDays = Math.ceil(
            (
                Date.UTC(endDate.getFullYear(), endDate.getMonth(), endDate.getDate()) -
                Date.UTC(startDate.getFullYear(), startDate.getMonth(), startDate.getDate())
            ) / 86400000
        );

        const transaction = new sql.Transaction();

        await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

        try {
            const carRequest = new sql.Request(transaction);

            carRequest.input('CarID', sql.Int, carID);

            const carResult = await carRequest.query(`
                SELECT CarID, DailyRate, AvailabilityStatus
                FROM Cars WITH (UPDLOCK, HOLDLOCK)
                WHERE CarID = @CarID
            `);

            if (carResult.recordset.length === 0) {
                await transaction.rollback();

                return res.status(404).json({
                    success: false,
                    message: 'Car not found.'
                });
            }

            const car = carResult.recordset[0];

            if (car.AvailabilityStatus !== 'Available') {
                await transaction.rollback();

                return res.status(400).json({
                    success: false,
                    message: 'Car is not available.'
                });
            }

            const overlapRequest = new sql.Request(transaction);

            overlapRequest.input('CarID', sql.Int, carID);
            overlapRequest.input('PickupDate', sql.Date, PickupDate);
            overlapRequest.input('ReturnDate', sql.Date, ReturnDate);

            const overlapResult = await overlapRequest.query(`
                SELECT BookingID
                FROM Bookings
                WHERE CarID = @CarID
                AND BookingStatus IN ('Pending', 'Confirmed')
                AND PickupDate < @ReturnDate
                AND ReturnDate > @PickupDate
            `);

            if (overlapResult.recordset.length > 0) {
                await transaction.rollback();

                return res.status(409).json({
                    success: false,
                    message: 'Car is already booked for these dates.'
                });
            }

            const totalAmount = totalDays * Number(car.DailyRate);

            const insertRequest = new sql.Request(transaction);

            insertRequest.input('UserID', sql.Int, req.user.UserID);
            insertRequest.input('CarID', sql.Int, carID);
            insertRequest.input('PickupDate', sql.Date, PickupDate);
            insertRequest.input('ReturnDate', sql.Date, ReturnDate);
            insertRequest.input('PickupLocation', sql.VarChar(150), PickupLocation || null);
            insertRequest.input('TotalDays', sql.Int, totalDays);
            insertRequest.input('TotalAmount', sql.Decimal(10, 2), totalAmount);

            const result = await insertRequest.query(`
                INSERT INTO Bookings
                (
                    UserID,
                    CarID,
                    PickupDate,
                    ReturnDate,
                    PickupLocation,
                    TotalDays,
                    TotalAmount,
                    BookingStatus
                )
                OUTPUT INSERTED.BookingID
                VALUES
                (
                    @UserID,
                    @CarID,
                    @PickupDate,
                    @ReturnDate,
                    @PickupLocation,
                    @TotalDays,
                    @TotalAmount,
                    'Pending'
                )
            `);

            // Immediately mark car unavailable
            const updateCarRequest = new sql.Request(transaction);

            updateCarRequest.input('CarID', sql.Int, carID);

            await updateCarRequest.query(`
                UPDATE Cars
                SET AvailabilityStatus = 'Unavailable'
                WHERE CarID = @CarID
            `);

            await transaction.commit();

            res.status(201).json({
                success: true,
                message: 'Booking created successfully!',
                BookingID: result.recordset[0].BookingID,
                TotalDays: totalDays,
                TotalAmount: totalAmount
            });

        } catch (error) {
            await transaction.rollback();
            throw error;
        }

    } catch (error) {
        console.error('Create Booking Error:', error.message);

        res.status(500).json({
            success: false,
            message: 'Failed to create booking.'
        });
    }
});

// ==========================================
// 4. UPDATE BOOKING
// ==========================================

router.put('/:id', verifyToken, async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!validID(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Booking ID.'
            });
        }

        const access = await checkBookingAccess(id, req.user);

        if (access.notFound) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found.'
            });
        }

        if (access.forbidden) {
            return res.status(403).json({
                success: false,
                message: 'Access denied.'
            });
        }

        const booking = access.booking;

        if (booking.BookingStatus === 'Cancelled') {
            return res.status(400).json({
                success: false,
                message: 'Cancelled booking cannot be updated.'
            });
        }

        const {
            PickupDate,
            ReturnDate,
            PickupLocation,
            BookingStatus
        } = req.body;

        if (
            req.user.UserRole !== 'Admin' &&
            BookingStatus !== undefined
        ) {
            return res.status(403).json({
                success: false,
                message: 'Only Admin can change booking status.'
            });
        }

        if (
            BookingStatus !== undefined &&
            !['Pending', 'Confirmed', 'Completed'].includes(BookingStatus)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid booking status.'
            });
        }

        if (
            PickupLocation !== undefined &&
            (
                typeof PickupLocation !== 'string' ||
                PickupLocation.length > 150
            )
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid pickup location.'
            });
        }

        const newPickup = PickupDate || booking.PickupDate;
        const newReturn = ReturnDate || booking.ReturnDate;

        const startDate = new Date(newPickup);
        const endDate = new Date(newReturn);

        if (
            Number.isNaN(startDate.getTime()) ||
            Number.isNaN(endDate.getTime()) ||
            endDate <= startDate
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid booking dates.'
            });
        }

        const totalDays = Math.ceil(
            (
                Date.UTC(endDate.getFullYear(), endDate.getMonth(), endDate.getDate()) -
                Date.UTC(startDate.getFullYear(), startDate.getMonth(), startDate.getDate())
            ) / 86400000
        );

        const request = new sql.Request();

        request.input('CarID', sql.Int, booking.CarID);
        request.input('BookingID', sql.Int, id);
        request.input('PickupDate', sql.Date, newPickup);
        request.input('ReturnDate', sql.Date, newReturn);

        request.input(
            'PickupLocation',
            sql.VarChar(150),
            PickupLocation === undefined ? booking.PickupLocation : PickupLocation
        );

        request.input('TotalDays', sql.Int, totalDays);

        const carResult = await request.query(`
            SELECT DailyRate
            FROM Cars
            WHERE CarID = @CarID
        `);

        if (carResult.recordset.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Associated car not found.'
            });
        }

        const totalAmount = totalDays * Number(carResult.recordset[0].DailyRate);

        request.input('TotalAmount', sql.Decimal(10, 2), totalAmount);

        request.input(
            'BookingStatus',
            sql.VarChar(30),
            BookingStatus || booking.BookingStatus
        );

        const overlapRequest = new sql.Request();

        overlapRequest.input('CarID', sql.Int, booking.CarID);
        overlapRequest.input('BookingID', sql.Int, id);
        overlapRequest.input('PickupDate', sql.Date, newPickup);
        overlapRequest.input('ReturnDate', sql.Date, newReturn);

        const overlap = await overlapRequest.query(`
            SELECT BookingID
            FROM Bookings
            WHERE CarID = @CarID
            AND BookingID <> @BookingID
            AND BookingStatus IN ('Pending', 'Confirmed')
            AND PickupDate < @ReturnDate
            AND ReturnDate > @PickupDate
        `);

        if (overlap.recordset.length > 0) {
            return res.status(409).json({
                success: false,
                message: 'Car is already booked for these dates.'
            });
        }

        await request.query(`
            UPDATE Bookings
            SET
                PickupDate = @PickupDate,
                ReturnDate = @ReturnDate,
                PickupLocation = @PickupLocation,
                TotalDays = @TotalDays,
                TotalAmount = @TotalAmount,
                BookingStatus = @BookingStatus
            WHERE BookingID = @BookingID
        `);

        await syncCarAvailability(booking.CarID);

        res.status(200).json({
            success: true,
            message: 'Booking updated successfully!',
            TotalDays: totalDays,
            TotalAmount: totalAmount
        });

    } catch (error) {
        console.error('Update Booking Error:', error.message);

        res.status(500).json({
            success: false,
            message: 'Failed to update booking.'
        });
    }
});

// ==========================================
// 5. CANCEL BOOKING
// ==========================================

router.patch('/:id/cancel', verifyToken, async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!validID(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Booking ID.'
            });
        }

        const access = await checkBookingAccess(id, req.user);

        if (access.notFound) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found.'
            });
        }

        if (access.forbidden) {
            return res.status(403).json({
                success: false,
                message: 'Access denied.'
            });
        }

        const request = new sql.Request();

        request.input('BookingID', sql.Int, id);

        const result = await request.query(`
            UPDATE Bookings
            SET BookingStatus = 'Cancelled'
            WHERE BookingID = @BookingID
            AND BookingStatus IN ('Pending', 'Confirmed')
        `);

        if (result.rowsAffected[0] === 0) {
            return res.status(400).json({
                success: false,
                message: 'Booking cannot be cancelled.'
            });
        }

        await syncCarAvailability(access.booking.CarID);

        res.status(200).json({
            success: true,
            message: 'Booking cancelled successfully!'
        });

    } catch (error) {
        console.error('Cancel Booking Error:', error.message);

        res.status(500).json({
            success: false,
            message: 'Failed to cancel booking.'
        });
    }
});

module.exports = router;
