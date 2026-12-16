const fs = require('fs');
const pool = require('../config/db');

const FILE_DATA = process.env.LEGACY_DATA_FILE || '/run/secrets/legacy_db_json';
const NAMA_MIGRASI = 'db-json-rumah-kreatif-v1';

async function migrate() {
  let client;

  try {
    const data = JSON.parse(fs.readFileSync(FILE_DATA, 'utf8'));

    if (!Array.isArray(data.pengguna) || !Array.isArray(data.aktivitas)) {
      throw new Error('Struktur file data lama tidak sesuai.');
    }

    for (const u of data.pengguna) {
      if (!u.username || !u.nama || !['admin', 'user'].includes(u.peran) || !u.sandi || !u.dibuat) {
        throw new Error('Data akun tidak lengkap atau tidak valid.');
      }

      if (Number.isNaN(Date.parse(u.dibuat))) {
        throw new Error('Tanggal pembuatan akun tidak valid.');
      }
    }

    for (const a of data.aktivitas) {
      if (!a.waktu || !a.username || !a.aksi || !a.server ||
          Number.isNaN(Date.parse(a.waktu))) {
        throw new Error('Data aktivitas tidak lengkap atau tidak valid.');
      }
    }

    client = await pool.connect();
    await client.query('BEGIN');

    await client.query(`
      CREATE TABLE IF NOT EXISTS migrasi_legacy (
        nama TEXT PRIMARY KEY,
        dijalankan TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    const sudahAda = await client.query(
      'SELECT nama FROM migrasi_legacy WHERE nama = $1',
      [NAMA_MIGRASI]
    );

    if (sudahAda.rowCount > 0) {
      await client.query('COMMIT');
      console.log('Migrasi sudah pernah dijalankan. Tidak ada data yang diubah.');
      return;
    }

    for (const u of data.pengguna) {
      await client.query(`
        INSERT INTO pengguna (username, nama, peran, sandi, dibuat)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (username) DO UPDATE SET
          nama = EXCLUDED.nama,
          peran = EXCLUDED.peran,
          sandi = EXCLUDED.sandi,
          dibuat = EXCLUDED.dibuat
      `, [u.username, u.nama, u.peran, u.sandi, u.dibuat]);
    }

    for (const a of data.aktivitas) {
      await client.query(`
        INSERT INTO aktivitas (waktu, username, aksi, server)
        VALUES ($1, $2, $3, $4)
      `, [a.waktu, a.username, a.aksi, a.server]);
    }

    await client.query(
      'INSERT INTO migrasi_legacy (nama) VALUES ($1)',
      [NAMA_MIGRASI]
    );

    await client.query('COMMIT');

    console.log('Migrasi data lama berhasil.');
    console.log('Jumlah akun diproses:', data.pengguna.length);
    console.log('Jumlah aktivitas diproses:', data.aktivitas.length);
  } catch (err) {
    if (client) await client.query('ROLLBACK');
    console.error('Migrasi gagal:', err.message);
    process.exitCode = 1;
  } finally {
    if (client) client.release();
    await pool.end();
  }
}

migrate();
