
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const pool = require('../config/db');

function readSecret(envName, fileEnvName) {
  const filePath = process.env[fileEnvName];

  if (filePath) {
    return fs.readFileSync(filePath, 'utf8').trim();
  }

  return process.env[envName];
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');

  return `${salt}:${hash}`;
}

async function seedUser(username, nama, peran, password) {
  const sandi = hashPassword(password);

  await pool.query(
    `INSERT INTO pengguna (username, nama, peran, sandi)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (username) DO NOTHING`,
    [username, nama, peran, sandi]
  );
}

async function initDatabase() {
  try {
    const schema = fs.readFileSync(
      path.join(__dirname, 'schema.sql'),
      'utf8'
    );

    await pool.query(schema);

    const adminSecret = readSecret(
      'ADMIN_PASSWORD',
      'ADMIN_PASSWORD_FILE'
    );

    const userSecret = readSecret(
      'USER_PASSWORD',
      'USER_PASSWORD_FILE'
    );

    if (adminSecret && adminSecret.length < 12) {
      throw new Error('Password admin minimal 12 karakter.');
    }

    if (userSecret && userSecret.length < 12) {
      throw new Error('Password user minimal 12 karakter.');
    }

    if (!adminSecret || !userSecret) {
      throw new Error(
        'ADMIN_PASSWORD dan USER_PASSWORD wajib tersedia melalui Docker Secrets.'
      );
    }

    const adminPassword = adminSecret;
    const userPassword = userSecret;

    await seedUser(
      'admin',
      'Administrator',
      'admin',
      adminPassword
    );

    await seedUser(
      'user',
      'Pengguna Biasa',
      'user',
      userPassword
    );

    console.log('Inisialisasi database berhasil.');
    console.log('Akun demo admin dan user telah diperiksa.');
  } catch (error) {
    console.error(
      'Inisialisasi database gagal:',
      error.message
    );

    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

initDatabase();
