# Dashboard-Mobile

Berisi **Scorecard Lombok**: dashboard monitoring Sales Force (SF) dan Direct Sales (DS) Cluster Lombok dari file scorecard IDSR. Halaman ada di folder `scorecard-lombok/`, detail teknisnya di `scorecard-lombok/README.md`.

## Pasang di Vercel

Repo ini sudah disiapkan sebagai situs statis, tanpa proses build.

1. Masuk ke [vercel.com](https://vercel.com) lalu **Add New → Project**.
2. Pilih **Import** pada repo `TCARE-TMCB/Dashboard-Mobile`.
3. Biarkan semua pengaturan default (Framework Preset: Other, Root Directory: `./`). `vercel.json` sudah mengarahkan Vercel ke folder `scorecard-lombok`.
4. Klik **Deploy**. Setiap push ke branch `main` akan otomatis memperbarui situs.

Yang diatur `vercel.json` dan `.vercelignore`:

- Situs dilayani dari folder `scorecard-lombok`, jadi halaman utama langsung terbuka di `/`.
- Folder `tools/` (data mentah dan skrip build) tidak ikut terunggah ke Vercel.
- Header `noindex` dan `robots.txt` supaya tidak muncul di mesin pencari.

## Penting sebelum dibagikan

- **Data internal.** Halaman berisi nama SF/DS, omzet, dan insentif. Link Vercel bisa dibuka siapa saja yang tahu alamatnya. Untuk membatasi akses, aktifkan **Settings → Deployment Protection** di project Vercel (tergantung paket Vercel yang dipakai).
## Login Admin dan data bersama di Vercel

Login Admin berjalan langsung di Vercel, tanpa claude.ai.

- `api/login.js`, `api/logout.js`, `api/me.js`: login Admin. Username dan password dicek di server; halaman tidak menyimpan password. Sesi berupa cookie HttpOnly yang berlaku 12 jam.
- `api/data.js`: data dashboard bersama. Semua pengunjung bisa membaca, hanya Admin yang login bisa upload, edit, atau mengembalikan ke data bawaan. Data disimpan sebagai file JSON privat di Vercel Blob (store `scorecard-lombok-data`), lengkap dengan 30 riwayat perubahan terakhir.
- `api/foto.js`: foto coaching. Semua pengunjung bisa melihat, hanya Admin yang bisa mengunggah atau menghapus. Foto diperkecil di browser (maks. sekitar 175 KB) lalu disimpan privat di Blob `coaching/<id>.jpg`.
- Kalau belum ada data di Blob, dashboard memakai data bawaan yang tertanam di `index.html`.

Environment variable yang dibutuhkan project Vercel:

| Nama | Isi |
|---|---|
| `ADMIN_USERNAME` | Username Admin |
| `ADMIN_PASSWORD_HASH` | `sha256("scorecard-lombok-v2:" + password)` dalam hex |
| `SESSION_SECRET` | Teks acak minimal 32 karakter |
| `BLOB_READ_WRITE_TOKEN` | Dibuat otomatis saat Blob store dihubungkan ke project |

Mengganti password Admin: hitung hash baru, misalnya dengan
`node -e "console.log(require('crypto').createHash('sha256').update('scorecard-lombok-v2:'+process.argv[1]).digest('hex'))" PASSWORD_BARU`,
lalu ganti nilai `ADMIN_PASSWORD_HASH` di **Settings → Environment Variables** dan lakukan **Redeploy**.

Jika dashboard dibuka sebagai artifact di claude.ai, login Admin memakai akses Editor claude.ai dan datanya disimpan di claude.ai, terpisah dari data di Vercel.

## Bot Telegram foto branding outlet

SF mengirim foto branding outlet lewat bot Telegram. Foto dan datanya tersimpan privat di Vercel Blob (`branding/...`) dan tampil di menu **Foto branding**.

Kategori: Full Branding, Lite Branding, Poster, Sticker Perdana, A-Board, Layar Toko, Shopsign, Tent Card, Sticker Etalase, Dummy Perdana, Dummy Voucher Fisik.

Alur SF di bot: `/start` → pilih kabupaten → pilih nama (menunggu persetujuan Admin) → `/upload` → kategori → ID outlet Digipos → nama outlet → foto (1–5) → catatan (boleh dilewati).

Pemasangan:
1. Buat bot di Telegram lewat **@BotFather** (`/newbot`) dan salin tokennya.
2. Vercel → project `dashboard-mobile` → Settings → Environment Variables → tambah `TELEGRAM_BOT_TOKEN` (Production) berisi token tadi → Redeploy.
3. Login Admin di dashboard → menu **Foto branding** → **Aktifkan bot**.
4. Bagikan link `t.me/<username_bot>` ke SF, lalu setujui pendaftaran mereka di menu yang sama.

Webhook: `api/telegram.js` (diverifikasi dengan secret token turunan `SESSION_SECRET`). Data dashboard: `api/branding.js`.
