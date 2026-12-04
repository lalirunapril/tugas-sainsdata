"""
run_all.py
Menjalankan seluruh pipeline secara berurutan.
"""
import subprocess
import sys

SCRIPTS = [
    "scripts/01_fetch_osm.py",
    "scripts/02_prepare_manual_and_bps.py",
    "scripts/03_build_features_scores.py",
    "scripts/04_projections.py",
    "scripts/05_validate_and_export.py",
]


def main():
    for s in SCRIPTS:
        print(f"=== Menjalankan {s} ===")
        subprocess.run([sys.executable, s], check=True)
    print("=== Semua tahap selesai dan lolos validasi ===")


if __name__ == "__main__":
    main()
