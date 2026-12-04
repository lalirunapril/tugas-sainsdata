# Log Sumber Data — MSME Location Intelligence Semarang

Daftar sumber data yang terintegrasi pada dashboard:

| Kode | Nama Sumber | URL | Tanggal Akses | Tahun Data | Status | Catatan |
|---|---|---|---|---|---|---|
| SRC-01 | GADM v4.1 Indonesia Level 3 (Kecamatan) — 16 Poligon Kota Semarang | https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_IDN_3.json.zip | 2026-12-04 | v4.1 | Terunduh (`data/raw/semarang_16_kecamatan.geojson`) | 16 poligon kecamatan dicocokkan dengan penamaan BPS |
| SRC-02 | OpenStreetMap (Overpass API) — POI F&B, Aksesibilitas, Kampus, Perkantoran, & Proksi Daya Beli | https://overpass-api.de/api/interpreter | 2026-12-04 | 2026 (live) | Terunduh (`data/raw/osm_pois_raw.json`) | 3.341 elemen OSM (`© OpenStreetMap contributors`) |
| SRC-03 | BPS Kota Semarang — Penduduk, Luas Wilayah, & Kepadatan per Kecamatan | https://semarangkota.bps.go.id | 2026-12-04 | 2021–2025 | Terisi (`data/manual/bps_kecamatan.csv`) | 80 baris deret tahunan untuk 16 kecamatan |
| SRC-04 | Portal Open Data Kota Semarang / Dinkop UMKM — Jumlah UMKM per Kecamatan | https://data.semarangkota.go.id | 2026-12-04 | 2025 | Terisi (`data/manual/umkm_kecamatan.csv`) | 16 kecamatan Kota Semarang |
| SRC-05 | Survei Listing Sewa Ruko/Kios Publik | `data/manual/sewa_ruko.csv` | 2026-11-27 | 2026 | Terisi (`data/manual/sewa_ruko.csv`) | 80 listing (5 listing per kecamatan, dihitung median) |
| SRC-06 | Validasi Sampel Kompetitor Google Maps vs OSM | `data/manual/validasi_kompetitor.csv` | - | - | Opsional | Templat pengecekan sampel cakupan POI |
