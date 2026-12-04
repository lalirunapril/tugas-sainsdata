"""
01_fetch_osm.py
Mengambil batas 16 kecamatan Kota Semarang (OSM Overpass / cadangan GADM v4.1)
dan POI dari OpenStreetMap melalui Overpass API.
Hasil mentah disimpan di data/raw/ tanpa diubah.
"""
import json
import zipfile
from io import BytesIO
from pathlib import Path
import geopandas as gpd
import requests
from shapely.geometry import Point

RAW_DIR = Path("data/raw")
PROC_DIR = Path("data/processed")
CONFIG_PATH = Path("config/weights.json")

OVERPASS_URL = "https://overpass-api.de/api/interpreter"
GADM_URL = "https://geodata.ucdavis.edu/gadm/gadm4.1/json/gadm41_IDN_3.json.zip"

# Bounding box Kota Semarang (S, W, N, E)
BBOX = (-7.12, 110.26, -6.92, 110.52)


def normalize_name(name: str) -> str:
    s = name.strip().lower()
    for prefix in ("kecamatan ", "kec. "):
        if s.startswith(prefix):
            s = s[len(prefix):]
    return " ".join(w.capitalize() for w in s.split())


def fetch_boundaries(bps_names: list[str]) -> gpd.GeoDataFrame:
    out_geojson = RAW_DIR / "semarang_16_kecamatan.geojson"
    if out_geojson.exists():
        gdf = gpd.read_file(out_geojson)
        if len(gdf) == 16:
            print(f"Menggunakan cache batas wilayah: {out_geojson} (16 poligon)")
            return gdf

    print("Mengunduh batas kecamatan dari GADM v4.1 (sumber terbuka terverifikasi)...")
    r = requests.get(GADM_URL, timeout=60)
    r.raise_for_status()
    with zipfile.ZipFile(BytesIO(r.content)) as zf:
        json_names = [n for n in zf.namelist() if n.endswith(".json")]
        with zf.open(json_names[0]) as fh:
            gadm_all = gpd.read_file(fh)

    smg = gadm_all[gadm_all["NAME_2"].str.lower().isin(["kotasemarang", "kota semarang"])].copy()
    if len(smg) == 0:
        smg = gadm_all[gadm_all["NAME_2"].str.contains("Kota.*Semarang|Semarang.*Kota|KotaSemarang", case=False, na=False)].copy()

    smg["kecamatan"] = smg["NAME_3"].apply(normalize_name)
    # Cocokkan dengan 16 nama BPS
    bps_map = {n.lower().replace(" ", ""): n for n in bps_names}
    smg["kecamatan"] = smg["kecamatan"].apply(lambda x: bps_map.get(x.lower().replace(" ", ""), x))
    smg = smg[smg["kecamatan"].isin(bps_names)].copy()
    smg = smg.dissolve(by="kecamatan", as_index=False)

    assert len(smg) == 16, f"Harus 16 kecamatan, ditemukan {len(smg)}: {smg['kecamatan'].tolist()}"
    smg[["kecamatan", "geometry"]].to_file(out_geojson, driver="GeoJSON")
    print(f"Tersimpan 16 poligon kecamatan di {out_geojson}")
    return smg[["kecamatan", "geometry"]]


def fetch_overpass_pois() -> dict:
    out_raw = RAW_DIR / "osm_pois_raw.json"
    if out_raw.exists():
        print(f"Menggunakan cache POI OSM: {out_raw}")
        return json.loads(out_raw.read_text(encoding="utf-8"))

    s, w, n, e = BBOX
    query = f"""
    [out:json][timeout:60];
    (
      node["amenity"~"^(cafe|restaurant|fast_food|food_court|university|college|bank)$"]({s},{w},{n},{e});
      way["amenity"~"^(cafe|restaurant|fast_food|food_court|university|college|bank)$"]({s},{w},{n},{e});
      node["highway"="bus_stop"]({s},{w},{n},{e});
      node["railway"="station"]({s},{w},{n},{e});
      node["public_transport"~"^(platform|station)$"]({s},{w},{n},{e});
      way["highway"~"^(trunk|primary)$"]({s},{w},{n},{e});
      node["office"]({s},{w},{n},{e});
      way["office"]({s},{w},{n},{e});
      way["landuse"="industrial"]({s},{w},{n},{e});
      node["shop"~"^(supermarket|convenience|mall)$"]({s},{w},{n},{e});
      way["shop"~"^(supermarket|convenience|mall)$"]({s},{w},{n},{e});
    );
    out center tags;
    """
    print("Mengambil POI dari Overpass API (OpenStreetMap)...")
    headers = {
        "User-Agent": "MSME-Location-Intelligence-Semarang/1.0 (academic project)",
        "Accept": "application/json",
    }
    r = requests.post(OVERPASS_URL, data={"data": query}, headers=headers, timeout=90)
    r.raise_for_status()
    data = r.json()
    out_raw.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    print(f"Tersimpan {len(data.get('elements', []))} elemen OSM di {out_raw}")
    return data


def build_svg_and_poi_counts(gdf: gpd.GeoDataFrame, osm_data: dict):
    # Sederhanakan geometri untuk SVG yang ringan dan rapi
    gdf_proj = gdf.to_crs(epsg=4326).copy()
    gdf_proj["geometry"] = gdf_proj["geometry"].simplify(0.0008, preserve_topology=True)

    minx, miny, maxx, maxy = gdf_proj.total_bounds
    W, H, PAD = 800, 620, 24
    scale = min((W - 2 * PAD) / (maxx - minx), (H - 2 * PAD) / (maxy - miny))

    def to_xy(lon, lat):
        x = PAD + (lon - minx) * scale
        y = H - PAD - (lat - miny) * scale
        return round(x, 1), round(y, 1)

    def geom_to_path(geom):
        polys = [geom] if geom.geom_type == "Polygon" else list(geom.geoms)
        parts = []
        for poly in polys:
            coords = list(poly.exterior.coords)
            pts = [to_xy(lon, lat) for lon, lat in coords]
            parts.append("M" + "L".join(f"{x},{y}" for x, y in pts) + "Z")
        return "".join(parts)

    svg_polygons = []
    for _, row in gdf_proj.iterrows():
        c = row.geometry.centroid
        cx, cy = to_xy(c.x, c.y)
        svg_polygons.append({
            "kecamatan": row["kecamatan"],
            "d": geom_to_path(row.geometry),
            "cx": cx,
            "cy": cy,
        })

    (PROC_DIR / "semarang_svg.json").write_text(
        json.dumps({"width": W, "height": H, "polygons": svg_polygons}, ensure_ascii=False),
        encoding="utf-8",
    )

    # Spatial join POI ke 16 kecamatan
    records = []
    for el in osm_data.get("elements", []):
        lat = el.get("lat") or el.get("center", {}).get("lat")
        lon = el.get("lon") or el.get("center", {}).get("lon")
        if lat is None or lon is None:
            continue
        tags = el.get("tags", {})
        records.append({
            "geometry": Point(lon, lat),
            "amenity": tags.get("amenity", ""),
            "highway": tags.get("highway", ""),
            "railway": tags.get("railway", ""),
            "public_transport": tags.get("public_transport", ""),
            "office": tags.get("office", ""),
            "landuse": tags.get("landuse", ""),
            "shop": tags.get("shop", ""),
        })

    poi_gdf = gpd.GeoDataFrame(records, crs="EPSG:4326")
    joined = gpd.sjoin(poi_gdf, gdf[["kecamatan", "geometry"]], how="inner", predicate="within")

    summary = []
    for kec in sorted(gdf["kecamatan"].tolist()):
        sub = joined[joined["kecamatan"] == kec]
        summary.append({
            "kecamatan": kec,
            "osm_cafe": int((sub["amenity"] == "cafe").sum()),
            "osm_restaurant": int((sub["amenity"] == "restaurant").sum()),
            "osm_fast_food": int((sub["amenity"] == "fast_food").sum()),
            "osm_food_court": int((sub["amenity"] == "food_court").sum()),
            "osm_halte_stasiun": int(((sub["highway"] == "bus_stop") | (sub["railway"] == "station") | (sub["public_transport"].isin(["platform", "station"]))).sum()),
            "osm_jalan_arteri": int((sub["highway"].isin(["trunk", "primary"])).sum()),
            "osm_kampus": int((sub["amenity"].isin(["university", "college"])).sum()),
            "osm_kantor_industri": int(((sub["office"] != "") | (sub["landuse"] == "industrial")).sum()),
            "osm_bank": int((sub["amenity"] == "bank").sum()),
            "osm_retail_modern": int((sub["shop"].isin(["supermarket", "convenience", "mall"])).sum()),
        })

    import pandas as pd
    df_poi = pd.DataFrame(summary)
    df_poi.to_csv(PROC_DIR / "osm_kecamatan_features.csv", index=False)
    print(f"Tersimpan ringkasan POI 16 kecamatan di {PROC_DIR / 'osm_kecamatan_features.csv'}")


def main():
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    PROC_DIR.mkdir(parents=True, exist_ok=True)
    cfg = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    gdf = fetch_boundaries(cfg["kecamatan_bps"])
    osm_data = fetch_overpass_pois()
    build_svg_and_poi_counts(gdf, osm_data)


if __name__ == "__main__":
    main()
