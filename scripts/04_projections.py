"""
04_projections.py
Proyeksi penduduk dan kepadatan per kecamatan (tren linear & CAGR)
dengan backtest pada tahun terakhir terhadap pembanding naif (MAPE).
Jika data deret tahunan BPS belum diisi, tidak mengarang angka.
"""
import json
from pathlib import Path
import numpy as np
import pandas as pd

PROC_DIR = Path("data/processed")


def main():
    status = json.loads((PROC_DIR / "data_status.json").read_text(encoding="utf-8"))
    out_path = PROC_DIR / "projections.json"

    if not status["bps_filled"] or len(status["bps_years"]) < 3:
        out_path.write_text(
            json.dumps({
                "available": False,
                "reason": "Data deret tahunan BPS (minimal 3 tahun) belum tersedia di data/manual/bps_kecamatan.csv.",
                "items": [],
            }, indent=2, ensure_ascii=False),
            encoding="utf-8",
        )
        print("Proyeksi dilewati: data deret tahunan BPS belum tersedia.")
        return

    bps = pd.read_csv(PROC_DIR / "bps_clean.csv").sort_values(["kecamatan", "tahun"])
    years = sorted(bps["tahun"].unique().tolist())
    items = []

    for kec, grp in bps.groupby("kecamatan"):
        y = grp["penduduk"].values.astype(float)
        x = grp["tahun"].values.astype(float)
        luas = float(grp["luas_km2"].iloc[-1])

        # Backtest: latih pada [:-1], uji pada [-1]
        x_tr, y_tr = x[:-1], y[:-1]
        y_te = y[-1]
        slope, intercept = np.polyfit(x_tr, y_tr, 1)
        pred_lin_bt = slope * x[-1] + intercept
        cagr_tr = (y_tr[-1] / y_tr[0]) ** (1.0 / (len(y_tr) - 1)) - 1.0
        pred_cagr_bt = y_tr[-1] * (1.0 + cagr_tr)
        pred_naive_bt = y_tr[-1]

        mape_lin = abs(y_te - pred_lin_bt) / y_te * 100.0
        mape_cagr = abs(y_te - pred_cagr_bt) / y_te * 100.0
        mape_naive = abs(y_te - pred_naive_bt) / y_te * 100.0

        # Fit penuh untuk proyeksi +3 tahun
        slope_f, int_f = np.polyfit(x, y, 1)
        last_yr = int(x[-1])
        proj_years = [last_yr + 1, last_yr + 2, last_yr + 3]
        proj_pop = [round(float(slope_f * yr + int_f)) for yr in proj_years]
        proj_dens = [round(p / luas, 1) for p in proj_pop]

        items.append({
            "kecamatan": kec,
            "last_year": last_yr,
            "last_pop": int(y[-1]),
            "proj_years": proj_years,
            "proj_pop": proj_pop,
            "proj_dens": proj_dens,
            "mape_linear": round(float(mape_lin), 2),
            "mape_cagr": round(float(mape_cagr), 2),
            "mape_naive": round(float(mape_naive), 2),
        })

    out_path.write_text(json.dumps({"available": True, "items": items}, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Proyeksi selesai untuk {len(items)} kecamatan.")


if __name__ == "__main__":
    main()
