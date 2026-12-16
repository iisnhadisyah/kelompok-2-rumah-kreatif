
// Modul autentikasi PostgreSQL, admin/user, aktivitas real-time (SSE).
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const pool = require('../config/db');

module.exports = function pasang(app, opsi = {}) {
  // ---------- konfigurasi rahasia
  function bacaSecret(envName, fileEnvName) {
    const filePath = process.env[fileEnvName];
    if (filePath) return fs.readFileSync(filePath, 'utf8').trim();
    return process.env[envName];
  }

  const RAHASIA = bacaSecret('SESSION_SECRET', 'SESSION_SECRET_FILE');

  if (!RAHASIA || Buffer.byteLength(RAHASIA) < 32) {
    throw new Error('SESSION_SECRET wajib tersedia dan minimal 32 byte.');
  }

  const warna = opsi.warna || '#1f2d4d';
  const cookieSecure =
    process.env.COOKIE_SECURE !== undefined
      ? process.env.COOKIE_SECURE === 'true'
      : process.env.NODE_ENV === 'production';

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[c]);

  // ---------- password
  function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${hash}`;
  }

  function cocok(password, storedHash) {
    try {
      const [salt, hash] = String(storedHash).split(':');

      if (!salt || !hash || !/^(?:[a-f0-9]{64}|[a-f0-9]{128})$/i.test(hash)) {
        return false;
      }

      const panjangHash = hash.length / 2;
      const expected = Buffer.from(hash, 'hex');
      const actual = crypto.scryptSync(password, salt, panjangHash);

      return expected.length === actual.length &&
        crypto.timingSafeEqual(expected, actual);
    } catch {
      return false;
    }
  }

  // ---------- sesi
  function tanda(value) {
    return crypto.createHmac('sha256', RAHASIA)
      .update(value)
      .digest('hex');
  }

  function samaAman(a, b) {
    const x = Buffer.from(String(a));
    const y = Buffer.from(String(b));
    return x.length === y.length && crypto.timingSafeEqual(x, y);
  }

  function tokenCSRF(username) {
    return tanda(`csrf:${username}`);
  }

  function ambilCookie(req) {
    const match = /(?:^|;\s*)sid=([^;]+)/.exec(req.headers.cookie || '');
    if (!match) return null;

    try {
      const value = decodeURIComponent(match[1]);
      const posisi = value.lastIndexOf('.');
      if (posisi < 1) return null;

      const username = value.slice(0, posisi);
      const signature = value.slice(posisi + 1);

      if (!samaAman(tanda(username), signature)) return null;
      return username;
    } catch {
      return null;
    }
  }

  async function ambilPengguna(req) {
    const username = ambilCookie(req);
    if (!username) return null;

    const hasil = await pool.query(
      `SELECT id, username, nama, peran, dibuat
       FROM pengguna WHERE username = $1`,
      [username]
    );

    return hasil.rows[0] || null;
  }

  function setCookie(res, username) {
    const value = encodeURIComponent(`${username}.${tanda(username)}`);
    const secure = cookieSecure ? '; Secure' : '';

    res.setHeader(
      'Set-Cookie',
      `sid=${value}; HttpOnly; Path=/; SameSite=Lax; Max-Age=28800${secure}`
    );
  }

  function hapusCookie(res) {
    const secure = cookieSecure ? '; Secure' : '';
    res.setHeader(
      'Set-Cookie',
      `sid=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`
    );
  }

  // ---------- aktivitas
  async function catat(username, aksi) {
    await pool.query(
      `INSERT INTO aktivitas (username, aksi, server)
       VALUES ($1, $2, $3)`,
      [username, aksi, os.hostname()]
    );
  }

  async function ringkas() {
    const hasil = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM pengguna)::int AS pengguna,
        (SELECT COUNT(*) FROM pengguna WHERE peran = 'admin')::int AS admin,
        (SELECT COUNT(*) FROM aktivitas
          WHERE waktu >= CURRENT_DATE)::int AS "hariIni"
    `);

    const aktivitas = await pool.query(`
      SELECT waktu, username, aksi, server
      FROM aktivitas
      ORDER BY waktu DESC
      LIMIT 15
    `);

    return {
      ...hasil.rows[0],
      aktivitas: aktivitas.rows,
    };
  }

  // ---------- middleware
  const bebas = [
    '/login',
    '/health',
    '/style.css',
    '/kasir.js',
    '/favicon.ico',
  ];

  app.use(require('express').urlencoded({ extended: true }));

  app.use(async (req, res, next) => {
    try {
      req.pengguna = await ambilPengguna(req);

      if (bebas.includes(req.path)) return next();

      if (!req.pengguna) {
        return res.redirect('/login');
      }

      if (
        req.path.startsWith('/admin') &&
        req.pengguna.peran !== 'admin'
      ) {
        return res.status(403).send(
          halaman(
            'Akses ditolak',
            '<div class="kartu"><h2>Akses ditolak</h2><p>Menu ini hanya untuk admin.</p><a href="/">Kembali</a></div>'
          )
        );
      }

      // Perlindungan CSRF untuk seluruh POST yang membutuhkan login.
      if (req.method === 'POST') {
        const token = req.body?._csrf || '';

        if (!samaAman(tokenCSRF(req.pengguna.username), token)) {
          return res.status(403).send('Permintaan ditolak: token CSRF tidak valid.');
        }


const ruteDicatatManual = [
  '/logout',
  '/admin/tambah',
  '/admin/hapus'
];

if (!ruteDicatatManual.includes(req.path)) {
  res.on('finish', () => {
    if (res.statusCode < 400) {
      catat(
        req.pengguna.username,
        `${opsi.aksi?.[req.path] || 'Mengirim data'} (${req.path})`
      ).catch((err) =>
        console.error('Gagal mencatat aktivitas:', err.message)
      );
    }
  });
}
      }

      const kirimAsli = res.send.bind(res);

      res.send = (body) => {
        if (typeof body === 'string' && body.includes('<body>')) {
          const p = req.pengguna;
          const csrf = tokenCSRF(p.username);

          const bar = `<div class="ub">
            <span>Masuk sebagai <b>${esc(p.nama)}</b> <em>${esc(p.peran)}</em></span>
            <span>
              ${p.peran === 'admin' ? '<a href="/admin">Panel Admin</a>' : ''}
              <a href="/">Aplikasi</a>
              <form method="post" action="/logout">
                <input type="hidden" name="_csrf" value="${csrf}">
                <button>Keluar</button>
              </form>
            </span>
          </div>`;

          body = body
            .replace('</head>', `<style>${UBCSS}${opsi.css || ''}</style></head>`)
            .replace('<body>', '<body>' + bar);

          if (req.path === '/' && opsi.hero) {
            body = opsi.heroBefore && body.includes(opsi.heroBefore)
              ? body.replace(opsi.heroBefore, opsi.hero + opsi.heroBefore)
              : body.replace(bar, bar + opsi.hero);
          }
        }

        return kirimAsli(body);
      };

      next();
    } catch (err) {
      console.error('Kesalahan autentikasi:', err.message);
      res.status(500).send('Terjadi kesalahan pada sistem autentikasi.');
    }
  });

  const UBCSS = `.ub{display:flex;justify-content:space-between;align-items:center;gap:12px;background:#111827;color:#e5e7eb;font:12px/1 system-ui,sans-serif;padding:7px 16px}
  .ub em{font-style:normal;background:${warna};color:#fff;padding:2px 7px;border-radius:99px;margin-left:4px;font-size:11px}
  .ub span{display:flex;gap:14px;align-items:center}.ub a{color:#e5e7eb;text-decoration:none}.ub a:hover{text-decoration:underline}
  .ub form{margin:0}.ub button{background:transparent;color:#fca5a5;border:1px solid #7f1d1d;border-radius:4px;padding:3px 9px;cursor:pointer;font:inherit}`;

  // ---------- halaman HTML
  function halaman(judul, isi, ekstra = '') {
    return `<!doctype html><html lang="id"><head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${esc(judul)} Â· ${esc(opsi.brand)}</title>
    <style>
    *{box-sizing:border-box}
    body{margin:0;font:14px/1.5 system-ui,"Segoe UI",sans-serif;background:#f3f4f6;color:#1f2937}
    a{color:${warna}}.wrap{max-width:1100px;margin:24px auto;padding:0 16px}
    .kartu{background:#fff;border-radius:10px;box-shadow:0 1px 2px rgba(0,0,0,.05),0 8px 24px rgba(0,0,0,.06);padding:18px 20px;margin-bottom:18px}
    h1{font-size:22px;margin:0 0 4px}h2{font-size:15px;margin:0 0 12px}
    .sub{color:#6b7280;margin:0 0 18px}
    .stat{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-bottom:18px}
    .stat div{background:#fff;border-radius:10px;padding:14px 18px;box-shadow:0 1px 2px rgba(0,0,0,.05),0 8px 24px rgba(0,0,0,.05);border-left:4px solid ${warna}}
    .stat b{display:block;font-size:26px}.stat span{color:#6b7280;font-size:12px}
    .cols{display:grid;grid-template-columns:1fr 1fr;gap:18px}
    table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:8px 6px;border-bottom:1px solid #eef0f3}
    th{font-size:12px;color:#6b7280;font-weight:600}
    .tag{font-size:11px;padding:2px 8px;border-radius:99px;background:#eef2ff}
    .tag.admin{background:${warna};color:#fff}
    input,select{width:100%;padding:8px;border:1px solid #d1d5db;border-radius:6px;font:inherit}
    form.row{display:grid;grid-template-columns:1fr 1fr 1fr 110px 90px;gap:8px;align-items:end}
    button{background:${warna};color:#fff;border:0;border-radius:6px;padding:9px 14px;font:inherit;font-weight:600;cursor:pointer}
    button.hapus{background:#fee2e2;color:#b91c1c;padding:4px 10px}
    .live{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#059669}
    .live i{width:8px;height:8px;border-radius:50%;background:#10b981;animation:k 1.4s infinite}
    @keyframes k{50%{opacity:.25}}
    .feed td{font-size:13px}.baru{animation:hl 2s}@keyframes hl{from{background:#fef9c3}}
    @media(max-width:800px){.cols,.stat{grid-template-columns:1fr}form.row{grid-template-columns:1fr}}
    </style></head><body>${isi}${ekstra}</body></html>`;
  }

  // ---------- login
  app.get('/login', (req, res) => {
    if (req.pengguna) return res.redirect('/');

    const err = req.query.e
      ? '<div style="background:#fee2e2;color:#b91c1c;padding:8px 12px;border-radius:6px;margin-bottom:12px">Username atau kata sandi salah.</div>'
      : '';

    res.send(`<!doctype html><html lang="id"><head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Masuk Â· ${esc(opsi.brand)}</title>
    <style>
    *{box-sizing:border-box}
    body{margin:0;min-height:100vh;display:grid;grid-template-columns:1.1fr 1fr;font:14px/1.5 system-ui,"Segoe UI",sans-serif}
    .kiri{position:relative;overflow:hidden;color:#fff;padding:48px;display:flex;flex-direction:column;justify-content:flex-end;background:${opsi.loginBg || `linear-gradient(135deg,${warna},#111827)`}}
    .kiri::before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(135deg,rgba(255,255,255,.06) 0 2px,transparent 2px 18px)}
    .kiri::after{content:"";position:absolute;width:520px;height:520px;border-radius:50%;background:rgba(255,255,255,.08);right:-160px;top:-160px}
    .kiri *{position:relative;z-index:1}.kiri h1{font-size:34px;margin:0 0 8px}
    .kiri p{opacity:.9;max-width:440px;margin:0}
    .kanan{display:flex;align-items:center;justify-content:center;background:#f9fafb;padding:32px}
    form{width:100%;max-width:340px}h2{margin:0 0 4px}
    .sub{color:#6b7280;margin:0 0 22px}
    label{display:block;font-size:12px;color:#4b5563;margin:12px 0 4px}
    input{width:100%;padding:10px 12px;border:1px solid #d1d5db;border-radius:8px;font:inherit}
    input:focus{outline:2px solid ${warna};border-color:transparent}
    button{width:100%;margin-top:20px;padding:11px;border:0;border-radius:8px;background:${warna};color:#fff;font:inherit;font-weight:700;cursor:pointer}
    @media(max-width:760px){body{grid-template-columns:1fr}.kiri{min-height:200px;padding:28px}}
    </style></head><body>
    <div class="kiri"><h1>${esc(opsi.brand)}</h1><p>${esc(opsi.slogan || '')}</p></div>
    <div class="kanan"><form method="post" action="/login">
    <h2>Masuk</h2><p class="sub">Gunakan akun yang diberikan admin.</p>${err}
    <label>Username</label><input name="username" autocomplete="username" required>
    <label>Kata sandi</label><input name="sandi" type="password" autocomplete="current-password" required>
    <button>Masuk</button></form></div></body></html>`);
  });

  app.post('/login', async (req, res) => {
    try {
      const username = String(req.body.username || '').trim().toLowerCase();
      const password = String(req.body.sandi || '');

      const hasil = await pool.query(
        `SELECT id, username, nama, peran, sandi
         FROM pengguna WHERE username = $1`,
        [username]
      );

      const pengguna = hasil.rows[0];

      if (!pengguna || !cocok(password, pengguna.sandi)) {
        return res.redirect('/login?e=1');
      }

      // Perbarui hash akun lama ke format hash baru setelah login berhasil.
      const bagianHash = String(pengguna.sandi).split(':')[1] || '';

      if (bagianHash.length === 64) {
        const hashBaru = hashPassword(password);

        await pool.query(
          `UPDATE pengguna
           SET sandi = $1
           WHERE id = $2 AND sandi = $3`,
          [hashBaru, pengguna.id, pengguna.sandi]
        );
      }

      setCookie(res, pengguna.username);
      await catat(pengguna.username, 'Masuk ke aplikasi');

      return res.redirect(
        pengguna.peran === 'admin' ? '/admin' : '/'
      );
    } catch (err) {
      console.error('Login gagal:', err.message);
      return res.status(500).send('Terjadi kesalahan saat login.');
    }
  });

  app.post('/logout', async (req, res) => {
    try {
      if (req.pengguna) {
        await catat(req.pengguna.username, 'Keluar');
      }
      hapusCookie(res);
      res.redirect('/login');
    } catch (err) {
      console.error('Logout gagal:', err.message);
      hapusCookie(res);
      res.redirect('/login');
    }
  });

  // ---------- SSE: pembaruan lintas replika melalui PostgreSQL
  app.get('/admin/events', async (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    let aktif = true;

    async function kirimRingkasan() {
      if (!aktif) return;

      try {
        const data = await ringkas();
        if (aktif) res.write(`data: ${JSON.stringify(data)}\n\n`);
      } catch (err) {
        console.error('SSE gagal mengambil data:', err.message);
      }
    }

    await kirimRingkasan();

    const interval = setInterval(kirimRingkasan, 5000);
    const ping = setInterval(() => {
      if (aktif) res.write(': ping\n\n');
    }, 25000);

    req.on('close', () => {
      aktif = false;
      clearInterval(interval);
      clearInterval(ping);
    });
  });

  // ---------- panel admin
  app.get('/admin', async (req, res) => {
    try {
      const [hasilPengguna, data] = await Promise.all([
        pool.query(`
          SELECT id, username, nama, peran, dibuat
          FROM pengguna ORDER BY id
        `),
        ringkas(),
      ]);

      const csrf = tokenCSRF(req.pengguna.username);

      const baris = hasilPengguna.rows.map((p) => `
        <tr>
          <td><b>${esc(p.username)}</b></td>
          <td>${esc(p.nama)}</td>
          <td><span class="tag ${esc(p.peran)}">${esc(p.peran)}</span></td>
          <td>${new Date(p.dibuat).toLocaleDateString('id-ID')}</td>
          <td>${p.username === process.env.ADMIN_USERNAME
            ? ''
            : `<form method="post" action="/admin/hapus" style="margin:0">
                <input type="hidden" name="_csrf" value="${csrf}">
                <input type="hidden" name="id" value="${Number(p.id)}">
                <button class="hapus">Hapus</button>
              </form>`}
          </td>
        </tr>
      `).join('');

      const isi = `<div class="wrap">
        <h1>Panel Admin</h1>
        <p class="sub">${esc(opsi.brand)} Â· data pengguna dan aktivitas tersimpan di PostgreSQL.</p>
        <div class="stat">
          <div><b id="s1">${data.pengguna}</b><span>Total pengguna</span></div>
          <div><b id="s2">${data.admin}</b><span>Admin</span></div>
          <div><b id="s3">${data.hariIni}</b><span>Aktivitas hari ini</span></div>
        </div>
        <div class="cols">
          <div class="kartu"><h2>Pengguna</h2>
            <table>
              <tr><th>Username</th><th>Nama</th><th>Peran</th><th>Dibuat</th><th></th></tr>
              ${baris}
            </table>
          </div>
          <div class="kartu">
            <h2>Aktivitas terbaru <span class="live"><i></i>langsung</span></h2>
            <table class="feed">
              <thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Server</th></tr></thead>
              <tbody id="feed"></tbody>
            </table>
          </div>
        </div>
        <div class="kartu">
          <h2>Tambah pengguna</h2>
          <form class="row" method="post" action="/admin/tambah">
            <input type="hidden" name="_csrf" value="${csrf}">
            <div><label>Username</label><input name="username" required pattern="[a-z0-9_]+" maxlength="50"></div>
            <div><label>Nama lengkap</label><input name="nama" required maxlength="150"></div>
            <div><label>Kata sandi (minimal 12 karakter)</label><input name="sandi" type="password" required minlength="12"></div>
            <div><label>Peran</label><select name="peran"><option value="user">user</option><option value="admin">admin</option></select></div>
            <button>Simpan</button>
          </form>
        </div>
      </div>`;

      const ekstra = `<script>
        const es = new EventSource('/admin/events');
        let awal = true;
        es.onmessage = e => {
          const d = JSON.parse(e.data);
          document.getElementById('s1').textContent = d.pengguna;
          document.getElementById('s2').textContent = d.admin;
          document.getElementById('s3').textContent = d.hariIni;

          const feed = document.getElementById('feed');
          feed.replaceChildren();

          if (!d.aktivitas.length) {
            const tr = document.createElement('tr');
            const td = document.createElement('td');
            td.colSpan = 4;
            td.textContent = 'Belum ada aktivitas.';
            tr.appendChild(td);
            feed.appendChild(tr);
          } else {
            d.aktivitas.forEach(a => {
              const tr = document.createElement('tr');
              [new Date(a.waktu).toLocaleTimeString('id-ID'), a.username, a.aksi, a.server || ''].forEach(v => {
                const td = document.createElement('td');
                td.textContent = v;
                tr.appendChild(td);
              });
              feed.appendChild(tr);
            });
          }
          awal = false;
        };
      </script>`;

      res.send(halaman('Panel Admin', isi, ekstra));
    } catch (err) {
      console.error('Panel admin gagal:', err.message);
      res.status(500).send('Gagal memuat panel admin.');
    }
  });

  // ---------- tambah pengguna
  app.post('/admin/tambah', async (req, res) => {
    try {
      const username = String(req.body.username || '').trim().toLowerCase();
      const nama = String(req.body.nama || '').trim();
      const password = String(req.body.sandi || '');
      const peran = req.body.peran === 'admin' ? 'admin' : 'user';

      if (!/^[a-z0-9_]{3,50}$/.test(username)) {
        return res.status(400).send('Username harus 3-50 karakter: huruf kecil, angka, atau garis bawah.');
      }

      if (!nama || nama.length > 150 || password.length < 12) {
        return res.status(400).send('Nama wajib diisi dan password minimal 12 karakter.');
      }

      const sandi = hashPassword(password);

      await pool.query(
        `INSERT INTO pengguna (username, nama, peran, sandi)
         VALUES ($1, $2, $3, $4)`,
        [username, nama, peran, sandi]
      );

      await catat(req.pengguna.username, `Menambah pengguna ${username}`);
      res.redirect('/admin');
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).send('Username sudah digunakan.');
      }
      console.error('Tambah pengguna gagal:', err.message);
      res.status(500).send('Gagal menambah pengguna.');
    }
  });

  // ---------- hapus pengguna
  app.post('/admin/hapus', async (req, res) => {
    try {
      const id = Number(req.body.id);

      if (!Number.isSafeInteger(id) || id <= 0) {
        return res.status(400).send('ID pengguna tidak valid.');
      }

      const hasil = await pool.query(
        `DELETE FROM pengguna
         WHERE id = $1
           AND username <> $2
         RETURNING username`,
        [id, process.env.ADMIN_USERNAME || 'admin']
      );

      if (hasil.rowCount > 0) {
        await catat(
          req.pengguna.username,
          `Menghapus pengguna ${hasil.rows[0].username}`
        );
      }

      res.redirect('/admin');
    } catch (err) {
      console.error('Hapus pengguna gagal:', err.message);
      res.status(500).send('Gagal menghapus pengguna.');
    }
  });
};
