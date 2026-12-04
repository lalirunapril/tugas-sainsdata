"""
02_prepare_manual_and_bps.py
Membaca data manual/ekstraksi BPS, UMKM, dan sewa ruko dari data/manual/.
Jika berkas templat masih kosong (hanya header), skrip TIDAK mengarang angka,
melainkan mencatat status ketersediaannya secara jujur untuk tahap berikutnya.
"""
import json
import os
from pathlib import Path
import pandas as pd
import requests

MANUAL_DIR = Path("data/manual")
RAW_DIR = Path("data/raw")
PROC_DIR = Path("data/processed")
CONFIG_PATH = Path("config/weights.json")


def try_bps_api(api_key: str) -> pd.DataFrame | None:
    """Opsional: ambil data dari BPS WebAPI jika BPS_API_KEY tersedia."""
    if not api_key:
        return None
    # Domain BPS Kota Semarang = 3374
    url = f"https://webapi.bps.go.id/v1/api/list/model/data/lang/ind/domain/3374/key/{api_key}/"
    try:
        r = requests.get(url, timeout=15)
        r.raise_for_status()
        (RAW_DIR / "bps_api_list.json").write_text(r.text, encoding="utf-8")
        print("Daftar tabel BPS WebAPI tersimpan di data/raw/bps_api_list.json")
    except Exception as e:
        print(f"Gagal mengakses BPS WebAPI: {e}")
    return None


def load_manual_csv(filename: str, required_cols: list[str]) -> pd.DataFrame:
    path = MANUAL_DIR / filename
    if not path.exists():
        return pd.DataFrame(columns=required_cols)
    df = pd.read_csv(path)
    return df


def main():
    PROC_DIR.mkdir(parents=True, exist_ok=True)
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    cfg = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    bps_names = set(cfg["kecamatan_bps"])

    api_key = os.environ.get("BPS_API_KEY", "").strip()
    if api_key:
        try_bps_api(api_key)

    df_bps = load_manual_csv("bps_kecamatan.csv", ["kecamatan", "tahun", "penduduk", "luas_km2", "kepadatan_per_km2", "sumber", "url"])
    df_umkm = load_manual_csv("umkm_kecamatan.csv", ["kecamatan", "jumlah_umkm", "tahun_data", "sumber", "url"])
    df_sewa = load_manual_csv("sewa_ruko.csv", ["kecamatan", "jenis_properti", "harga_sewa_per_tahun", "luas_m2", "url_listing", "tanggal"])
    df_val = load_manual_csv("validasi_kompetitor.csv", ["kecamatan", "jenis_usaha_osm", "jumlah_osm", "jumlah_google_maps", "catatan", "tanggal_cek"])

    status = {
        "bps_filled": len(df_bps) > 0,
        "bps_years": sorted(df_bps["tahun"].dropna().astype(int).unique().tolist()) if len(df_bps) > 0 else [],
        "umkm_filled": len(df_umkm) > 0,
        "sewa_filled": len(df_sewa) > 0,
        "validasi_kompetitor_filled": len(df_val) > 0,
    }

    if len(df_bps) > 0:
        bad = set(df_bps["kecamatan"].dropna()) - bps_names
        if bad:
            raise ValueError(f"Nama kecamatan di bps_kecamatan.csv tidak sesuai BPS: {bad}")
        df_bps.to_csv(PROC_DIR / "bps_clean.csv", index=False)

    if len(df_umkm) > 0:
        df_umkm.to_csv(PROC_DIR / "umkm_clean.csv", index=False)

    if len(df_sewa) > 0:
        df_sewa["harga_sewa_per_tahun"] = pd.to_numeric(df_sewa["harga_sewa_per_tahun"], errors="coerce")
        sewa_med = (
            df_sewa.dropna(subset=["kecamatan", "harga_sewa_per_tahun"])
            .groupby("kecamatan", as_index=False)
            .agg(
                sewa_median_tahun=("harga_sewa_per_tahun", "median"),
                jumlah_listing=("harga_sewa_per_tahun", "count"),
            )
        )
        sewa_med.to_csv(PROC_DIR / "sewa_median.csv", index=False)

    (PROC_DIR / "data_status.json").write_text(json.dumps(status, indent=2, ensure_ascii=False), encoding="utf-8")
    print("Status ketersediaan data manual:", json.dumps(status, ensure_ascii=False))


if __name__ == "__main__":
    main()
