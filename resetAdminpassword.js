require('dotenv').config();

const bcrypt = require('bcryptjs');
const { sql, connectDB } = require('./config/db');

async function resetAdminPassword() {
    try {
        const password = process.env.ADMIN_RESET_PASSWORD;

        if (!password || password.length < 8) {
            throw new Error('Valid admin password is required.');
        }

        await connectDB();

        const hashedPassword = await bcrypt.hash(password, 10);

        const request = new sql.Request();

        request.input(
            'PasswordHash',
            sql.VarChar(255),
            hashedPassword
        );

        request.input(
            'Email',
            sql.VarChar(100),
            'admin@drivex.com'
        );

        const result = await request.query(`
            UPDATE Users
            SET PasswordHash = @PasswordHash
            WHERE Email = @Email
            AND UserRole = 'Admin'
        `);

        if (result.rowsAffected[0] === 0) {
            console.log('Admin account not found!');
        } else {
            console.log('Admin password updated successfully!');
        }

    } catch (error) {
        console.error('Error:', error.message);
    } finally {
        await sql.close();
    }
}

resetAdminPassword();