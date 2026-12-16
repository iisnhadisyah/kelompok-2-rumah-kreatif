
require('dotenv').config();

const express = require('express');
const os = require('os');
const path = require('path');
const kelas = require('./data/kelas.json');
const pool = require('./config/db');

const app = express();

require('./lib/auth')(app, {
  brand: 'Rumah Kreatif UMKM',
  warna: '#b45309',
  slogan: 'Pelatihan foto produk, jualan online, dan pembukuan sederhana.',
  loginBg: '',
  aksi: {}
});

app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.APP_PORT || 4002;
const HOST = process.env.APP_HOST || '0.0.0.0';

const NC = (process.env.NEXTCLOUD_URL || '').replace(/\/$/, '');

const FOLDER_1 = encodeURIComponent(
  process.env.FOLDER_1 || 'Modul-UMKM'
);

const FOLDER_2 = encodeURIComponent(
  process.env.FOLDER_2 || 'Tugas-Peserta'
);

const F1 = `${NC}/index.php/apps/files/?dir=/${FOLDER_1}`;
const F2 = `${NC}/index.php/apps/files/?dir=/${FOLDER_2}`;

// Mengamankan teks sebelum dimasukkan ke HTML.
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function halaman(crumb, isi) {
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Rumah Kreatif UMKM</title>
  <link rel="stylesheet" href="/style.css">
</head>
<body>
  <div class="top">
    <div class="logo">
      Rumah Kreatif UMKM
      <span>Pelatihan Digital</span>
    </div>
    <div class="who">
      peserta_01 &middot; replika <b>${esc(os.hostname())}</b>
    </div>
  </div>

  ${crumb === 'Beranda' ? `
    <section class="hero">
      <div class="hin">
        <div>
          <h2>Naik Kelas Bersama UMKM</h2>
          <p>Pelatihan foto produk, jualan online, dan pembukuan sederhana.</p>
          <div class="chips">
            <span>Gratis untuk UMKM</span>
            <span>Bersertifikat</span>
            <span>Kelas kecil</span>
          </div>
        </div>
        <svg viewBox="0 0 150 150">
          <path d="M30 50h90l-8 80H38z"/>
          <path d="M55 50V40a20 20 0 0 1 40 0v10"
            fill="none" stroke="#fff" stroke-width="8"/>
        </svg>
      </div>
    </section>
  ` : ''}

  <div class="crumb">${crumb}</div>

  <div class="wrap">
    <div>${isi}</div>

    <div>
      <div class="blk">
        <h4>Berkas</h4>
        <a href="${esc(F1)}" target="_blank" rel="noopener noreferrer">Modul</a>
        <a href="${esc(F2)}" target="_blank" rel="noopener noreferrer">Kumpulkan tugas</a>
      </div>

      <div class="blk">
        <h4>Info</h4>
        Sertifikat dibagikan setelah sesi terakhir.
      </div>
    </div>
  </div>
</body>
</html>`;
}

// Halaman utama.
app.get('/', (req, res) => {
  const daftar = kelas.map((m) => `
    <a class="course" href="/k/${encodeURIComponent(m.kode)}">
      <span class="k">${esc(m.kode)}</span>
      <span>
        <b>${esc(m.nama)}</b>
        <small>${esc(m.ket)} &middot; ${m.sesi.length} sesi</small>
      </span>
    </a>
  `).join('');

  res.send(
    halaman('Beranda', `<h1>Program pelatihan</h1>${daftar}`)
  );
});

// Detail program pelatihan.
app.get('/k/:kode', (req, res) => {
  const m = kelas.find((x) => x.kode === req.params.kode);

  if (!m) {
    return res.status(404).send(
      halaman(
        '<a href="/">Beranda</a>',
        '<div class="err">Data tidak ditemukan.</div>'
      )
    );
  }

  const sesi = m.sesi.map((s, i) => `
    <div class="week">
      <span class="n">Sesi ${i + 1}</span>
      <span class="t">${esc(s)}</span>
      <a href="${esc(F1)}" target="_blank" rel="noopener noreferrer">Materi</a>
    </div>
  `).join('');

  res.send(
    halaman(
      `<a href="/">Beranda</a> / ${esc(m.nama)}`,
      `<h1>${esc(m.nama)}</h1>
       ${sesi}
       <a class="btn" href="${esc(F2)}" target="_blank"
          rel="noopener noreferrer">Kumpulkan tugas</a>`
    )
  );
});

// Pemeriksaan kesehatan aplikasi dan PostgreSQL.
app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');

    res.status(200).json({
      status: 'ok',
      database: 'connected',
      replika: os.hostname()
    });
  } catch (error) {
    console.error('Health check gagal:', error.message);

    res.status(503).json({
      status: 'error',
      database: 'disconnected'
    });
  }
});

// Menjalankan server.
const server = app.listen(PORT, HOST, () => {
  console.log(
    `Rumah Kreatif UMKM berjalan di http://${HOST}:${PORT}`
  );
});

// Menutup koneksi dengan tertib ketika container dihentikan.
function shutdown() {
  console.log('Server sedang dihentikan...');

  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
