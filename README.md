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
- **Login Admin dan update data** memakai fitur artifact claude.ai. Di Vercel, dashboard berjalan dalam mode **Guest** dengan data bawaan yang tertanam di `index.html`. Untuk memperbarui data di Vercel: buat ulang `index.html` dengan data baru (lihat `scorecard-lombok/README.md`), lalu push ke `main`. Login Admin dan data bersama di Vercel membutuhkan backend tambahan (misalnya Supabase).
