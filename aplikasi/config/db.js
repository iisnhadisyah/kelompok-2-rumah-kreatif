
const fs = require('fs');
const { Pool } = require('pg');

function readSecret(envName, fileEnvName) {
  const filePath = process.env[fileEnvName];

  if (filePath) {
    return fs.readFileSync(filePath, 'utf8').trim();
  }

  return process.env[envName];
}

const dbPassword = readSecret(
  'DB_PASSWORD',
  'DB_PASSWORD_FILE'
);

if (!dbPassword) {
  throw new Error('Password database belum dikonfigurasi.');
}

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'rumah_kreatif',
  user: process.env.DB_USER || 'rumah_kreatif',
  password: dbPassword,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('Kesalahan koneksi PostgreSQL:', err.message);
});

module.exports = pool;