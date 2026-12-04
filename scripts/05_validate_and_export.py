"""
05_validate_and_export.py
Pemeriksaan otomatis sebelum ekspor ke docs/data/dashboard.json:
1. Tepat 16 kecamatan tanpa duplikat
2. Tidak ada nilai kosong pada kolom OSM dan skor
3. Semua skor berada di rentang [0, 100]
4. Angka di JSON sama persis dengan tabel olahan (kecamatan_scores.csv)
"""
import json
from pathlib import Path
import pandas as pd

PROC_DIR = Path("data/processed")
DOCS_DATA_DIR = Path("docs/data")
CONFIG_PATH = Path("config/weights.json")


def main():
    DOCS_DATA_DIR.mkdir(parents=True, exist_ok=True)
    cfg = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    status = json.loads((PROC_DIR / "data_status.json").read_text(encoding="utf-8"))
    svg = json.loads((PROC_DIR / "semarang_svg.json").read_text(encoding="utf-8"))
    diag = json.loads((PROC_DIR / "diagnostics.json").read_text(encoding="utf-8"))
    proj = json.loads((PROC_DIR / "projections.json").read_text(encoding="utf-8"))
    df = pd.read_csv(PROC_DIR / "kecamatan_scores.csv")

    # 1. Tepat 16 kecamatan tanpa duplikat
    assert len(df) == 16, f"Harus 16 baris, ditemukan {len(df)}"
    assert df["kecamatan"].nunique() == 16, "Terdapat duplikat kecamatan!"
    assert set(df["kecamatan"]) == set(cfg["kecamatan_bps"]), "Nama kecamatan tidak cocok dengan BPS!"
    assert len(svg["polygons"]) == 16, f"SVG harus 16 poligon, ditemukan {len(svg['polygons'])}"

    # 2. Tidak ada nilai kosong pada kolom OSM dan skor
    required_cols = [
        "kecamatan", "osm_cafe", "osm_restaurant", "osm_fast_food", "osm_food_court",
        "osm_halte_stasiun", "osm_jalan_arteri", "osm_kampus", "osm_kantor_industri",
        "osm_bank", "osm_retail_modern", "idx_akses", "idx_daya_beli",
        "skor_kafe_umum", "skor_warung_umum", "skor_minuman_umum"
    ]
    assert not df[required_cols].isna().any().any(), "Ditemukan nilai kosong (NaN) pada kolom wajib!"

    # 3. Semua skor selalu 0 sampai 100
    score_cols = [c for c in df.columns if c.startswith("skor_")]
    for c in score_cols:
        assert (df[c] >= 0.0).all() and (df[c] <= 100.0).all(), f"Skor di luar rentang [0,100] pada {c}"

    # Konversi ke records JSON (NaN -> None)
    records = df.where(pd.notnull(df), None).to_dict(orient="records")
    # Pandas .where kadang menyisakan float('nan') jika tipe float; bersihkan eksplisit
    clean_records = []
    for r in records:
        clean_r = {}
        for k, v in r.items():
            if isinstance(v, float) and pd.isna(v):
                clean_r[k] = None
            else:
                clean_r[k] = v
        clean_records.append(clean_r)

    dashboard = {
        "meta": {
            "judul": "MSME Location Intelligence Semarang",
            "jumlah_kecamatan": 16,
            "data_status": status,
        },
        "config": cfg,
        "svg": svg,
        "kecamatan": clean_records,
        "diagnostics": diag,
        "projections": proj,
    }

    out_json = DOCS_DATA_DIR / "dashboard.json"
    out_json.write_text(json.dumps(dashboard, ensure_ascii=False), encoding="utf-8")

    # Juga ekspor dashboard.js agar index.html bisa dibuka langsung lewat file:// tanpa CORS error
    out_js = DOCS_DATA_DIR / "dashboard.js"
    out_js.write_text("window.__DASHBOARD_DATA = " + json.dumps(dashboard, ensure_ascii=False) + ";\n", encoding="utf-8")

    # 4. Verifikasi ulang angka di JSON == tabel olahan
    loaded = json.loads(out_json.read_text(encoding="utf-8"))
    for row_csv, row_json in zip(clean_records, loaded["kecamatan"]):
        assert row_csv["kecamatan"] == row_json["kecamatan"]
        for sc in score_cols:
            assert abs(row_csv[sc] - row_json[sc]) < 1e-6, f"Mismatch pada {row_csv['kecamatan']} {sc}"

    print(f"Validasi LULUS (16 kecamatan, skor [0,100], 0 NaN wajib, JSON == CSV). Tersimpan: {out_json}")


if __name__ == "__main__":
    main()
