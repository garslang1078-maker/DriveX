const sql = require('mssql/msnodesqlv8');
require('dotenv').config();

const config = {
    server: process.env.DB_SERVER,
    database: process.env.DB_NAME,

    driver: 'ODBC Driver 18 for SQL Server',

    options: {
        trustedConnection: true,
        trustServerCertificate: true,
        encrypt: false
    }
};

const connectDB = async () => {
    try {
        await sql.connect(config);
        console.log('DriveX Database Connected Successfully!');
    } catch (error) {
        console.error('Database Connection Failed:', error.message);
        throw error;
    }
};

module.exports = { sql, connectDB };