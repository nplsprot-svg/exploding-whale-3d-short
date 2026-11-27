# Paus Meledak di Oregon (1970) — Cartoon 3D Short

Proyek animasi vertikal 3D bergaya *2D characters in a 3D toon world* (Three.js + Remotion + sintesis audio Python), berdurasi 95,5 detik (2.865 frame @ 30 fps).

## Cara Render via GitHub Actions

1. Buat repositori baru di GitHub (disarankan **Public** agar gratis tanpa memotong kuota menit privat).
2. Ekstrak seluruh isi ZIP ini dan push ke repositori tersebut:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Exploding Whale 3D short"
   git branch -M main
   git remote add origin https://github.com/<username>/<repo>.git
   git push -u origin main
   ```
3. Buka tab **Actions** → pilih workflow **Render Cartoon 3D Short** → klik **Run workflow**.
4. Pilih `scale` (`1.0` untuk 1080×1920, atau `1.3333` untuk 2K 1440×2560).
5. Setelah 16 chunk paralel dan job `merge` selesai, unduh hasilnya di bagian **Artifacts** (`exploding-whale-oregon-1970-final`).
