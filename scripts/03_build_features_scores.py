"""
03_build_features_scores.py
Membangun fitur per kecamatan, normalisasi min-max (0-100),
skor kelayakan untuk 3 jenis usaha x 3 segmen, korelasi (n=16),
dan uji sensitivitas bobot (200 simulasi acak, seed 42).
"""
import json
from pathlib import Path
import numpy as np
import pandas as pd

PROC_DIR = Path("data/processed")
CONFIG_PATH = Path("config/weights.json")


def minmax_100(series: pd.Series) -> pd.Series:
    lo, hi = series.min(), series.max()
    if hi == lo:
        return pd.Series(50.0, index=series.index)
    return 100.0 * (series - lo) / (hi - lo)


def main():
    cfg = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    status = json.loads((PROC_DIR / "data_status.json").read_text(encoding="utf-8"))
    df = pd.read_csv(PROC_DIR / "osm_kecamatan_features.csv")

    # Gabungkan BPS tahun terbaru jika tersedia
    if status["bps_filled"]:
        bps = pd.read_csv(PROC_DIR / "bps_clean.csv")
        latest_yr = bps["tahun"].max()
        bps_lat = bps[bps["tahun"] == latest_yr][["kecamatan", "penduduk", "luas_km2", "kepadatan_per_km2"]].copy()
        df = df.merge(bps_lat, on="kecamatan", how="left")
    else:
        df["penduduk"] = np.nan
        df["luas_km2"] = np.nan
        df["kepadatan_per_km2"] = np.nan

    # Gabungkan UMKM jika tersedia
    if status["umkm_filled"]:
        umkm = pd.read_csv(PROC_DIR / "umkm_clean.csv")[["kecamatan", "jumlah_umkm", "tahun_data"]]
        df = df.merge(umkm, on="kecamatan", how="left")
    else:
        df["jumlah_umkm"] = np.nan
        df["tahun_data"] = np.nan

    # Gabungkan sewa median jika tersedia
    if status["sewa_filled"] and (PROC_DIR / "sewa_median.csv").exists():
        sewa = pd.read_csv(PROC_DIR / "sewa_median.csv")
        df = df.merge(sewa, on="kecamatan", how="left")
    else:
        df["sewa_median_tahun"] = np.nan
        df["jumlah_listing"] = 0

    # Kompetitor per jenis usaha
    df["komp_kafe"] = df["osm_cafe"]
    df["komp_warung"] = df["osm_restaurant"] + df["osm_food_court"]
    df["komp_minuman"] = df["osm_fast_food"] + df["osm_cafe"]
    df["komp_total_fb"] = df["osm_cafe"] + df["osm_restaurant"] + df["osm_fast_food"] + df["osm_food_court"]

    # Komponen dasar (0-100)
    df["idx_akses"] = minmax_100(df["osm_halte_stasiun"] + 0.5 * df["osm_jalan_arteri"])
    df["idx_daya_beli"] = minmax_100(0.5 * minmax_100(df["osm_bank"]) + 0.5 * minmax_100(df["osm_retail_modern"]))
    df["idx_kampus"] = minmax_100(df["osm_kampus"])
    df["idx_kantor_industri"] = minmax_100(df["osm_kantor_industri"])

    if status["bps_filled"]:
        df["idx_kepadatan"] = minmax_100(df["kepadatan_per_km2"])
    else:
        df["idx_kepadatan"] = 0.0

    for jenis in ("kafe", "warung", "minuman"):
        col_k = f"komp_{jenis}"
        if status["bps_filled"]:
            df[f"rasio_penduduk_komp_{jenis}"] = df["penduduk"] / df[col_k].clip(lower=1)
            df[f"idx_komp_inv_{jenis}"] = minmax_100(df[f"rasio_penduduk_komp_{jenis}"])
        else:
            df[f"rasio_penduduk_komp_{jenis}"] = np.nan
            df[f"idx_komp_inv_{jenis}"] = 100.0 - minmax_100(df[col_k])

    # Hitung skor 3 jenis x 3 segmen
    score_cols = []
    for jenis, b_cfg in cfg["bobot_dasar"].items():
        for seg, s_cfg in cfg["bobot_segmen"].items():
            # Jika BPS belum diisi, kepadatan bernilai 0 sehingga bobot efektif didistribusikan ke variabel yang tersedia
            w_kep = b_cfg["kepadatan"] if status["bps_filled"] else 0.0
            w_komp = b_cfg["kompetitor_inv"]
            w_aks = b_cfg["aksesibilitas"]
            w_db = b_cfg["daya_beli"]
            w_tot = w_kep + w_komp + w_aks + w_db

            base_score = (
                w_kep * df["idx_kepadatan"]
                + w_komp * df[f"idx_komp_inv_{jenis}"]
                + w_aks * df["idx_akses"]
                + w_db * df["idx_daya_beli"]
            ) / w_tot

            bonus = 0.0
            w_seg = 0.0
            if s_cfg["bonus_kampus"] > 0:
                bonus = df["idx_kampus"]
                w_seg = s_cfg["bonus_kampus"]
            elif s_cfg["bonus_kantor_industri"] > 0:
                bonus = df["idx_kantor_industri"]
                w_seg = s_cfg["bonus_kantor_industri"]

            final_score = ((1.0 - w_seg) * base_score + w_seg * bonus).clip(0.0, 100.0).round(2)
            cname = f"skor_{jenis}_{seg}"
            df[cname] = final_score
            score_cols.append(cname)

    # Korelasi antar variabel utama (n=16)
    corr_vars = ["idx_akses", "idx_daya_beli", "idx_kampus", "idx_kantor_industri", "komp_total_fb"]
    if status["bps_filled"]:
        corr_vars.insert(0, "idx_kepadatan")
    corr_mat = df[corr_vars].corr().round(3).to_dict()

    # Uji sensitivitas bobot (200 simulasi acak, seed 42) untuk kafe_umum
    rng = np.random.default_rng(42)
    ranks = np.zeros((len(df), 200))
    cols_sens = ["idx_komp_inv_kafe", "idx_akses", "idx_daya_beli"] + (["idx_kepadatan"] if status["bps_filled"] else [])
    mat_sens = df[cols_sens].values
    for i in range(200):
        w = rng.dirichlet(np.ones(len(cols_sens)) * 4.0)
        sc = mat_sens @ w
        ranks[:, i] = pd.Series(sc).rank(ascending=False, method="min").values

    sens_list = []
    for idx, kec in enumerate(df["kecamatan"]):
        r_arr = ranks[idx]
        sens_list.append({
            "kecamatan": kec,
            "rank_median": int(np.median(r_arr)),
            "rank_min": int(np.min(r_arr)),
            "rank_max": int(np.max(r_arr)),
        })

    df.to_csv(PROC_DIR / "kecamatan_scores.csv", index=False)
    (PROC_DIR / "diagnostics.json").write_text(
        json.dumps({"correlations": corr_mat, "corr_vars": corr_vars, "sensitivity": sens_list}, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    print(f"Skor dan diagnostik tersimpan di {PROC_DIR / 'kecamatan_scores.csv'}")


if __name__ == "__main__":
    main()
