# MSME Location Intelligence Semarang

Dashboard web statis untuk membantu pelaku UMKM memilih kecamatan terbaik di Kota Semarang (16 kecamatan) untuk membuka usaha **Food & Beverage (F&B)**: Kedai Kopi/Kafe, Warung Makan/Restoran Kecil, dan Kedai Minuman/Jajanan.

## Struktur Repositori
- `config/weights.json`: konfigurasi 16 nama kecamatan BPS, bobot awal jenis usaha & segmen, ambang peta, dan parameter awal kalkulator.
- `data/raw/`: unduhan mentah asli (GADM 16 poligon & 3.341 elemen OSM Overpass), tidak diedit.
- `data/manual/`: templat CSV untuk diisi manual (`bps_kecamatan.csv`, `umkm_kecamatan.csv`, `sewa_ruko.csv`, `validasi_kompetitor.csv`).
- `data/processed/`: hasil olahan (`osm_kecamatan_features.csv`, `semarang_svg.json`, `kecamatan_scores.csv`, `diagnostics.json`, `projections.json`).
- `data/DATA_LOG.md`: log sumber data resmi (nama, URL, tanggal akses, tahun data).
- `scripts/`: skrip pipeline berurutan (`01_fetch_osm.py` s.d. `05_validate_and_export.py`, serta `run_all.py`).
- `docs/`: aplikasi web statis (`index.html`, `styles.css`, `app.js`, `data/dashboard.json`) untuk GitHub Pages.

## Cara Menjalankan Ulang Pipeline
Pastikan virtual environment aktif (`.venv/bin/python3`), lalu jalankan:
```bash
.venv/bin/python3 scripts/run_all.py
```
Skrip akan menjalankan pemeriksaan otomatis:
1. Tepat 16 kecamatan tanpa duplikat dan cocok dengan penamaan BPS.
2. Tidak ada nilai kosong pada kolom wajib OSM dan skor.
3. Semua skor berada di rentang `0` sampai `100`.
4. Angka di `docs/data/dashboard.json` sama dengan `data/processed/kecamatan_scores.csv`.

Untuk melihat dashboard secara lokal:
```bash
python3 -m http.server -d docs 8080
```
Lalu buka `http://localhost:8080`.

## Cara Mengisi Data Manual
1. **Data BPS (`data/manual/bps_kecamatan.csv`):** Unduh tabel penduduk, luas wilayah, dan kepadatan per kecamatan (minimal 3 tahun terakhir untuk mengaktifkan proyeksi & MAPE) dari `https://semarangkota.bps.go.id`, atau set `BPS_API_KEY` sebelum menjalankan skrip.
2. **Data UMKM (`data/manual/umkm_kecamatan.csv`):** Isi jumlah UMKM per kecamatan dari Portal Open Data Kota Semarang / Dinkop.
3. **Data Sewa Ruko (`data/manual/sewa_ruko.csv`):** Isi minimal 5 listing publik per kecamatan (`kecamatan,jenis_properti,harga_sewa_per_tahun,luas_m2,url_listing,tanggal`). Sebelum berkas ini terisi, kalkulator akan menampilkan banner *"Data sewa belum diisi"* dan tidak menghitung payback period.
4. **Validasi Kompetitor (`data/manual/validasi_kompetitor.csv`):** Isi sampel pengecekan manual Google Maps vs hitungan OSM.

Setelah mengisi berkas CSV di atas, jalankan ulang `.venv/bin/python3 scripts/run_all.py` untuk memperbarui `docs/data/dashboard.json`.

## Cara Mengaktifkan GitHub Pages
1. Push cabang ke GitHub (atau gabungkan cabang fitur ke `main` lewat Pull Request).
2. Buka **Settings → Pages** di repositori GitHub.
3. Pada **Build and deployment**, pilih **Source: Deploy from a branch**.
4. Pilih branch **`main`** dan folder **`/docs`**, lalu klik **Save**.

## Hal yang Belum Selesai / Memerlukan Tindak Lanjut Pengguna
- **Data BPS multi-tahun (`bps_kecamatan.csv`) & Data UMKM (`umkm_kecamatan.csv`):** Situs `semarangkota.bps.go.id` berarsitektur SPA (tanpa tabel statis langsung) dan `data.semarangkota.go.id` mengembalikan HTTP 403 ke skrip otomatis. Sesuai aturan proyek, tidak ada angka yang dikarang; kedua berkas templat perlu diisi dari unduhan resmi Anda.
- **Data Sewa (`sewa_ruko.csv`) & Validasi Kompetitor (`validasi_kompetitor.csv`):** Berupa templat kosong untuk survei manual agar tidak melanggar ketentuan situs listing.
- **Push & Pull Request ke GitHub:** `gh` CLI tidak terpasang dan kredensial GitHub tidak tersedia di terminal lingkungan ini. Cabang fitur berurutan (`chore-setup-repo`, `data-osm-boundaries-pois`, `data-bps-umkm`, `feat-scoring-and-projections`, `feat-dashboard-ui`, `docs-readme-and-verification`) sudah dibuat dan di-commit secara lokal; silakan push melalui GitHub Desktop untuk membuka Pull Request sebelum digabung ke `main`.
