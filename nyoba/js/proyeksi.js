(function () {
  "use strict";

  const LR = (window.LokaRadar = window.LokaRadar || {});
  LR.tabs = LR.tabs || {};

  const FUTURE_MONTHS = ["Jan '27", "Feb '27", "Mar '27", "Apr '27", "Mei '27", "Jun '27"];

  const state = {
    locId: "purwokerto-utara"
  };

  function buildSeries(loc) {
    // Convert 60m2 annual ruko rent (Rp jt) -> Rp ribu per m2 per year
    const toPerM2Rb = (jt) => Math.round((jt * 1000) / 60);

    const histTail = loc.seri_bulanan.slice(-6);
    const satStart = loc.kejenuhan_saat_ini;
    const satEnd = loc.kejenuhan_6b;
    const rentM2Start = toPerM2Rb(loc.sewa_ruko_jt);
    const rentM2End = Math.round(rentM2Start * (1 + loc.sewa_kenaikan_6b / 100));

    const histPts = histTail.map((p, idx) => {
      const back = (5 - idx) / 5;
      const satVal = Number((satStart - back * (satEnd - satStart) * 0.85).toFixed(1));
      const m2Val = toPerM2Rb(p.sewa_jt);
      return {
        label: p.bulan.replace("20", "'"),
        m2: m2Val,
        m2Low: m2Val,
        m2High: m2Val,
        sat: satVal,
        satLow: satVal,
        satHigh: satVal,
        isForecast: false
      };
    });

    const futPts = FUTURE_MONTHS.map((label, idx) => {
      const t = (idx + 1) / 6;
      const m2Mid = Math.round(rentM2Start + (rentM2End - rentM2Start) * t);
      const m2Err = Math.round(m2Mid * (0.018 + t * 0.044));
      const satMid = Number((satStart + (satEnd - satStart) * t).toFixed(1));
      const satErr = Number((1.5 + t * 3.8).toFixed(1));

      return {
        label,
        m2: m2Mid,
        m2Low: m2Mid - m2Err,
        m2High: m2Mid + m2Err,
        m2Err,
        sat: satMid,
        satLow: Number(Math.max(0, satMid - satErr).toFixed(1)),
        satHigh: Number(Math.min(100, satMid + satErr).toFixed(1)),
        satErr,
        isForecast: true
      };
    });

    return { points: [...histPts, ...futPts], rentM2Start, rentM2End };
  }

  function buildForecastSVG(points, mode) {
    const isM2 = mode === "m2";
    const vals = points.flatMap((p) => (isM2 ? [p.m2Low, p.m2High] : [p.satLow, p.satHigh]));
    const minY = Math.max(0, Math.floor(Math.min(...vals) - (isM2 ? 60 : 5)));
    const maxY = isM2 ? Math.ceil(Math.max(...vals) + 70) : Math.min(100, Math.ceil(Math.max(...vals) + 6));
    const spanY = maxY - minY || 1;

    const W = 540;
    const H = 268;
    const pad = { top: 22, right: 20, bottom: 38, left: 56 };
    const cw = W - pad.left - pad.right;
    const ch = H - pad.top - pad.bottom;

    const xOf = (i) => pad.left + (i / (points.length - 1)) * cw;
    const yOf = (v) => pad.top + ch - ((v - minY) / spanY) * ch;

    const splitIdx = 5;
    const histPts = points.slice(0, splitIdx + 1);
    const futPts = points.slice(splitIdx);

    const linePath = (arr, key) =>
      arr
        .map((p, i) => {
          const idx = arr === histPts ? i : splitIdx + i;
          return `${i === 0 ? "M" : "L"}${xOf(idx).toFixed(1)},${yOf(p[key]).toFixed(1)}`;
        })
        .join(" ");

    const topBand = futPts.map((p, i) => `${xOf(splitIdx + i).toFixed(1)},${yOf(isM2 ? p.m2High : p.satHigh).toFixed(1)}`);
    const botBand = [...futPts].reverse().map((p, i) => {
      const idx = points.length - 1 - i;
      return `${xOf(idx).toFixed(1)},${yOf(isM2 ? p.m2Low : p.satLow).toFixed(1)}`;
    });
    const bandD = `M ${topBand.join(" L ")} L ${botBand.join(" L ")} Z`;

    const accent = isM2 ? "#6366f1" : "#f59e0b";
    const bandFill = isM2 ? "rgba(99, 102, 241, 0.22)" : "rgba(245, 158, 11, 0.22)";

    const ticks = 4;
    const grid = [];
    for (let t = 0; t <= ticks; t++) {
      const v = minY + (t / ticks) * spanY;
      const y = yOf(v);
      const lbl = isM2 ? `${Math.round(v)} rb` : `${v.toFixed(0)}%`;
      grid.push(`
        <line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="var(--border-card)" stroke-dasharray="3 3"></line>
        <text x="${pad.left - 8}" y="${y + 3.5}" text-anchor="end" font-size="9.5" fill="var(--text-muted)">${lbl}</text>
      `);
    }

    const xLabels = points
      .map((p, i) => {
        if (i % 2 !== 0 && i !== points.length - 1) return "";
        return `<text x="${xOf(i)}" y="${H - 12}" text-anchor="middle" font-size="9.5" font-weight="${p.isForecast ? "700" : "500"}" fill="${p.isForecast ? accent : "var(--text-muted)"}">${LR.esc(p.label)}</text>`;
      })
      .join("");

    const hoverNodes = points
      .map((p, i) => {
        const val = isM2 ? p.m2 : p.sat;
        const low = isM2 ? p.m2Low : p.satLow;
        const high = isM2 ? p.m2High : p.satHigh;
        return `
          <g class="proy-node" data-mode="${mode}" data-label="${LR.esc(p.label)}" data-val="${val}" data-low="${low}" data-high="${high}" data-fc="${p.isForecast}" style="cursor:pointer;">
            <circle cx="${xOf(i)}" cy="${yOf(val)}" r="10" fill="transparent"></circle>
            <circle cx="${xOf(i)}" cy="${yOf(val)}" r="${p.isForecast ? 4.4 : 3.5}" fill="${p.isForecast ? accent : "var(--text-muted)"}" stroke="#0f172a" stroke-width="1.4"></circle>
          </g>
        `;
      })
      .join("");

    return `
      <svg viewBox="0 0 ${W} ${H}" class="chart-svg">
        <rect x="${xOf(splitIdx)}" y="${pad.top}" width="${W - pad.right - xOf(splitIdx)}" height="${ch}" fill="rgba(99,102,241,0.05)"></rect>
        <line x1="${xOf(splitIdx)}" y1="${pad.top}" x2="${xOf(splitIdx)}" y2="${H - pad.bottom}" stroke="var(--border-strong)" stroke-dasharray="4 3"></line>
        <text x="${xOf(splitIdx) + 6}" y="${pad.top + 12}" font-size="9" font-weight="700" fill="var(--text-muted)">PROYEKSI +6 BLN →</text>

        ${grid.join("")}
        ${xLabels}

        <path d="${bandD}" fill="${bandFill}"></path>
        <path d="${linePath(histPts, isM2 ? "m2" : "sat")}" fill="none" stroke="var(--text-muted)" stroke-width="2.3" stroke-linecap="round"></path>
        <path d="${linePath(futPts, isM2 ? "m2" : "sat")}" fill="none" stroke="${accent}" stroke-width="2.8" stroke-dasharray="6 4" stroke-linecap="round"></path>

        ${hoverNodes}
      </svg>
    `;
  }

  LR.tabs.proyeksi = {
    render(container, data) {
      const locations = data.lokasi;
      const loc = locations.find((l) => l.id === state.locId) || locations[0];
      const fc = buildSeries(loc);

      const options = locations
        .map(
          (l) => `<option value="${LR.esc(l.id)}" ${l.id === loc.id ? "selected" : ""}>${LR.esc(l.nama)} — ${LR.esc(l.kota)}</option>`
        )
        .join("");

      const accRows = (data.akurasi_model || [])
        .map(
          (r) => `
          <tr>
            <td><strong>${LR.esc(r.metrik)}</strong></td>
            <td><span class="badge badge-indigo">${LR.esc(r.model_loka)}</span></td>
            <td style="color:var(--text-muted);">${LR.esc(r.baseline)}</td>
            <td><strong>${LR.esc(r.mae_loka)}</strong> <span style="color:var(--text-muted);font-size:0.76rem;">vs ${LR.esc(r.mae_base)}</span></td>
            <td><strong class="display-num" style="color:var(--emerald-text);">${LR.esc(r.r2_loka)}</strong> <span style="color:var(--text-muted);font-size:0.76rem;">vs ${LR.esc(r.r2_base)}</span></td>
            <td><span class="badge badge-emerald">${LR.esc(r.keunggulan)}</span></td>
          </tr>
        `
        )
        .join("");

      container.innerHTML = `
        <header class="page-header">
          <div>
            <h2 class="page-title">Proyeksi 6 Bulan</h2>
            <p class="guiding-question">Bagaimana perkiraan tingkat kejenuhan pasar dan harga sewa 6 bulan ke depan?</p>
          </div>
          <div class="controls-bar">
            <label for="proy-loc" style="font-size:0.82rem;font-weight:600;color:var(--text-muted);">Lokasi:</label>
            <select id="proy-loc" class="select-control">${options}</select>
          </div>
        </header>

        <div class="split-2">
          <!-- Chart 1: Harga Sewa / m2 -->
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Estimasi Harga Sewa Ruko / m² (Rp Rb/Thn)</h3>
                <p class="card-subtitle">Saat ini Rp ${LR.fmtNum(fc.rentM2Start)} rb/m² → +6 Bln: Rp ${LR.fmtNum(fc.rentM2End)} rb/m² (+${loc.sewa_kenaikan_6b}%)</p>
              </div>
              <span class="badge ${loc.sewa_kenaikan_6b >= 8 ? "badge-rose" : loc.sewa_kenaikan_6b >= 5 ? "badge-amber" : "badge-emerald"}">
                +${loc.sewa_kenaikan_6b}% / 6 bln
              </span>
            </div>
            <div class="chart-box">
              ${buildForecastSVG(fc.points, "m2")}
            </div>
            <div style="display:flex;gap:16px;font-size:0.78rem;color:var(--text-muted);margin-top:8px;">
              <span class="legend-item"><span class="legend-dot" style="background:var(--text-muted);"></span>Historis 6 Bln</span>
              <span class="legend-item"><span class="legend-dot" style="background:#6366f1;"></span>Proyeksi + Pita Rentang Meleset</span>
            </div>
          </div>

          <!-- Chart 2: Kejenuhan Kompetitor -->
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Proyeksi Tingkat Kejenuhan Kompetitor (%)</h3>
                <p class="card-subtitle">Saat ini ${loc.kejenuhan_saat_ini}% → +6 Bln: ${loc.kejenuhan_6b}% (pita rentang meleset 95% CI)</p>
              </div>
              <span class="badge ${loc.kejenuhan_6b >= 75 ? "badge-rose" : loc.kejenuhan_6b >= 55 ? "badge-amber" : "badge-emerald"}">
                +${loc.kejenuhan_6b - loc.kejenuhan_saat_ini}% kejenuhan
              </span>
            </div>
            <div class="chart-box">
              ${buildForecastSVG(fc.points, "sat")}
            </div>
            <div style="display:flex;gap:16px;font-size:0.78rem;color:var(--text-muted);margin-top:8px;">
              <span class="legend-item"><span class="legend-dot" style="background:var(--text-muted);"></span>Historis 6 Bln</span>
              <span class="legend-item"><span class="legend-dot" style="background:#f59e0b;"></span>Proyeksi + Pita Rentang Meleset</span>
            </div>
          </div>
        </div>

        <!-- Model vs Baseline Accuracy Comparison Table -->
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Perbandingan Akurasi Model Proyeksi vs Baseline</h3>
              <p class="card-subtitle">Evaluasi backtesting 24 bulan antara model musiman + elastisitas LokaRadar dengan metode baseline standar.</p>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Indikator Prediksi</th>
                  <th>Model LokaRadar (MAPE)</th>
                  <th>Baseline (MAPE)</th>
                  <th>Error Rata-rata (MAE)</th>
                  <th>Skor Kecocokan (R²)</th>
                  <th>Selisih Performa</th>
                </tr>
              </thead>
              <tbody>
                ${accRows}
              </tbody>
            </table>
          </div>
        </div>
      `;

      document.getElementById("proy-loc").addEventListener("change", (e) => {
        state.locId = e.target.value;
        LR.tabs.proyeksi.render(container, data);
      });

      document.querySelectorAll(".proy-node").forEach((node) => {
        node.addEventListener("mousemove", (e) => {
          const isM2 = node.dataset.mode === "m2";
          const fcFlag = node.dataset.fc === "true";
          const fmt = (v) => (isM2 ? `Rp ${LR.fmtNum(v)} rb/m²` : `${v}%`);
          LR.showTooltip(
            e,
            `<strong>${LR.esc(node.dataset.label)} (${fcFlag ? "Proyeksi" : "Historis"})</strong>
             <div>${isM2 ? "Sewa Ruko / m²" : "Kejenuhan Kompetitor"}: <b>${fmt(node.dataset.val)}</b></div>
             ${fcFlag ? `<div>Rentang Meleset: <b>${fmt(node.dataset.low)} – ${fmt(node.dataset.high)}</b></div>` : ""}`
          );
        });
        node.addEventListener("mouseleave", LR.hideTooltip);
      });
    }
  };
})();
