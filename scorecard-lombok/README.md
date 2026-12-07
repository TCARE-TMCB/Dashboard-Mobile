# Scorecard Lombok

Dashboard monitoring Sales Force (SF) dan Direct Sales (DS) Cluster Lombok, bersumber dari file scorecard IDSR harian.

## Isi

- `index.html`: website lengkap dalam satu file (data bawaan per 30 November 2026 sudah tertanam).
- `tools/extract.js`: pembaca file scorecard `.xlsx`. Dipakai di browser (menu Update data) dan di Node.
- `tools/template.html`: sumber halaman sebelum data disisipkan.
- `tools/build.js`: menyisipkan `tools/data.json` dan `extract.js` ke template, menghasilkan `index.html`.

## Halaman

Fundamental, KPI SF, Harian SF, Outlet PJP SF, KPI DS, Harian DS, Peringkat, serta Update data dan Edit data untuk Admin.

## Memperbarui data bawaan

```bash
cd tools
npm install xlsx@0.18.5
node -e "const X=require('xlsx'),ex=require('./extract.js');require('fs').writeFileSync('data.json',JSON.stringify(ex(X,X.readFile('SCORECARD_....xlsx'))))"
node build.js
```

## Catatan

Login Admin/Guest dan penyimpanan data bersama memakai fitur artifact claude.ai. Jika `index.html` dibuka di luar claude.ai (misalnya GitHub Pages atau Vercel), halaman tetap jalan dalam mode Guest dengan data bawaan. Untuk login dan data bersama di luar claude.ai diperlukan backend tersendiri.

## Peta wilayah

`tools/lombok_geo.json` berisi batas 54 kecamatan di Lombok (sudah disederhanakan dan diproyeksikan ke koordinat SVG) yang dibuat dengan `tools/build_geo.py` dari data [cahyadsn/wilayah_boundaries](https://github.com/cahyadsn/wilayah_boundaries) (MIT License, Copyright (c) 2024 Cahya DSN), sesuai Kepmendagri 2025.
