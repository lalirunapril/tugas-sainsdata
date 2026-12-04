(function () {
  "use strict";

  const LR = (window.LokaRadar = window.LokaRadar || {});
  LR.tabs = LR.tabs || {};

  const viewState = {
    scale: 1,
    tx: 0,
    ty: 0,
    searchQuery: "",
    isDragging: false,
    startX: 0,
    startY: 0,
    locA: "purwokerto-utara",
    locB: "tembalang-semarang",
    trendMetric: "daya_beli" // "daya_beli" or "kompetitor"
  };

  function pctDiff(val, avg, lowerBetter) {
    if (!avg) return { text: "0% vs rata2", color: "var(--text-muted)" };
    const diff = ((val - avg) / avg) * 100;
    const txt = `${diff >= 0 ? "+" : ""}${diff.toFixed(1).replace(".", ",")}% vs Jateng`;
    const good = lowerBetter ? diff <= -5 : diff >= 5;
    const bad = lowerBetter ? diff >= 10 : diff <= -10;
    return {
      text: txt,
      color: good ? "var(--emerald-text)" : bad ? "var(--rose-text)" : "var(--amber-text)"
    };
  }

  function renderGlassPanel(loc, avg, sector) {
    const score = LR.getSectorScore(loc, sector);
    const komp = LR.getSectorCompetitors(loc, sector);
    const st = LR.getScoreStatus(score);

    const dDens = pctDiff(loc.kepadatan_penduduk, avg.kepadatan, false);
    const dKomp = pctDiff(komp, avg.kompetitor, true);
    const dSewa = pctDiff(loc.sewa_ruko_jt, avg.sewa, true);
    const dDaya = pctDiff(loc.daya_beli_index, avg.dayaBeli, false);

    return `
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
        <div>
          <span style="font-size:0.7rem;font-weight:700;color:#818cf8;text-transform:uppercase;letter-spacing:0.05em;">
            ${LR.esc(loc.kota)} • ${LR.esc(loc.tipe_area)}
          </span>
          <h3 style="font-size:1.05rem;font-weight:700;margin-top:2px;line-height:1.2;">${LR.esc(loc.nama)}</h3>
          <p style="font-size:0.74rem;color:var(--text-muted);margin-top:2px;">${LR.esc(loc.anchor)}</p>
        </div>
        <span class="badge ${st.badgeClass}">${LR.esc(st.label)}</span>
      </div>

      <div style="display:flex;align-items:baseline;justify-content:space-between;margin-top:12px;padding:10px 12px;border-radius:12px;background:rgba(99,102,241,0.1);border:1px solid rgba(99,102,241,0.22);">
        <div>
          <div style="font-size:0.7rem;color:var(--text-muted);font-weight:600;">SKOR PELUANG PASAR</div>
          <div class="display-num" style="font-size:1.85rem;font-weight:700;color:${st.color};line-height:1.05;">
            ${score}<span style="font-size:0.85rem;color:var(--text-muted);">/100</span>
          </div>
        </div>
        <div style="text-align:right;font-size:0.75rem;">
          <div style="color:var(--text-muted);">Aksesibilitas</div>
          <div class="display-num" style="font-weight:700;font-size:1rem;">${loc.aksesibilitas}/100</div>
          <div style="color:var(--text-muted);">UMK ${LR.fmtRpJt(loc.umk_juta)}</div>
        </div>
      </div>

      <div class="glass-kpis">
        <div class="glass-kpi">
          <div class="glass-kpi-label">Kepadatan</div>
          <div class="glass-kpi-val">${LR.fmtNum(loc.kepadatan_penduduk)}/km²</div>
          <div class="glass-kpi-diff" style="color:${dDens.color};">${dDens.text}</div>
        </div>
        <div class="glass-kpi">
          <div class="glass-kpi-label">Kompetitor</div>
          <div class="glass-kpi-val">${komp} gerai</div>
          <div class="glass-kpi-diff" style="color:${dKomp.color};">${dKomp.text}</div>
        </div>
        <div class="glass-kpi">
          <div class="glass-kpi-label">Sewa Ruko / Thn</div>
          <div class="glass-kpi-val">${LR.fmtRpJt(loc.sewa_ruko_jt)}</div>
          <div class="glass-kpi-diff" style="color:${dSewa.color};">${dSewa.text}</div>
        </div>
        <div class="glass-kpi">
          <div class="glass-kpi-label">Indeks Daya Beli</div>
          <div class="glass-kpi-val">${loc.daya_beli_index}/100</div>
          <div class="glass-kpi-diff" style="color:${dDaya.color};">${dDaya.text}</div>
        </div>
      </div>

      <p style="font-size:0.76rem;color:var(--text-secondary);line-height:1.45;margin-bottom:10px;">
        ${LR.esc(loc.catatan)}
      </p>

      <div style="display:flex;gap:8px;">
        <button type="button" class="btn" id="btn-set-a" style="flex:1;padding:6px 10px;font-size:0.74rem;">Bandingkan sbg A</button>
        <button type="button" class="btn" id="btn-set-b" style="flex:1;padding:6px 10px;font-size:0.74rem;">Bandingkan sbg B</button>
      </div>
    `;
  }

  function renderMapPins(locations, selectedId, sector, query) {
    const q = query.trim().toLowerCase();
    return locations
      .map((loc) => {
        const [x, y] = loc.koordinat;
        const score = LR.getSectorScore(loc, sector);
        const st = LR.getScoreStatus(score);
        const isSel = loc.id === selectedId;
        const matches = !q || loc.nama.toLowerCase().includes(q) || loc.kota.toLowerCase().includes(q);
        const opacity = matches ? 1 : 0.22;
        const r = isSel ? 9.5 : 7;

        return `
          <g class="map-pin-group" data-pin-id="${LR.esc(loc.id)}" opacity="${opacity}">
            ${isSel ? `<circle class="map-pin-pulse" cx="${x}" cy="${y}" r="12" stroke="${st.hex}"></circle>` : ""}
            <circle cx="${x}" cy="${y}" r="${r}" fill="${st.hex}" stroke="#0f172a" stroke-width="${isSel ? 2.6 : 1.8}"></circle>
            <text x="${x}" y="${y + 2.8}" text-anchor="middle" font-size="8" font-weight="700" fill="#ffffff" pointer-events="none">${score}</text>
            ${
              isSel
                ? `<g pointer-events="none">
                     <rect x="${x - 56}" y="${y - 28}" width="112" height="17" rx="5" fill="#0f172a" stroke="${st.hex}" stroke-width="1"></rect>
                     <text x="${x}" y="${y - 16.5}" text-anchor="middle" font-size="8.4" font-weight="700" fill="#f8fafc">${LR.esc(loc.nama.split("(")[0].trim())}</text>
                   </g>`
                : ""
            }
          </g>
        `;
      })
      .join("");
  }

  function applyTransform(gEl) {
    if (!gEl) return;
    gEl.setAttribute("transform", `translate(${viewState.tx}, ${viewState.ty}) scale(${viewState.scale})`);
  }

  function zoomAroundCenter(factor, svgG) {
    const cx = 460;
    const cy = 260;
    const oldS = viewState.scale;
    const newS = Math.min(3.2, Math.max(0.85, oldS * factor));
    const ratio = newS / oldS;
    viewState.tx = cx - (cx - viewState.tx) * ratio;
    viewState.ty = cy - (cy - viewState.ty) * ratio;
    viewState.scale = newS;
    applyTransform(svgG);
  }

  /* ---------------- SVG Radar Chart (4 Core Indicators) ---------------- */
  function normalizeIndicators(loc, allLocs, sector) {
    const maxDens = Math.max(...allLocs.map((l) => l.kepadatan_penduduk));
    const maxKomp = Math.max(...allLocs.map((l) => LR.getSectorCompetitors(l, sector)));
    const komp = LR.getSectorCompetitors(loc, sector);

    const densScore = Math.round((loc.kepadatan_penduduk / maxDens) * 100);
    const minKompScore = Math.round(Math.max(12, 100 - (komp / (maxKomp || 1)) * 85));
    const aksesScore = loc.aksesibilitas;
    const dayaScore = loc.daya_beli_index;

    return [
      { key: "Kepadatan", val: densScore, raw: `${LR.fmtNum(loc.kepadatan_penduduk)} /km²` },
      { key: "Minim Kompetitor", val: minKompScore, raw: `${komp} gerai` },
      { key: "Aksesibilitas", val: aksesScore, raw: `${aksesScore}/100` },
      { key: "Daya Beli", val: dayaScore, raw: `${dayaScore}/100` }
    ];
  }

  function buildRadarSVG(locA, locB, allLocs, sector) {
    const indA = normalizeIndicators(locA, allLocs, sector);
    const indB = normalizeIndicators(locB, allLocs, sector);

    const W = 400;
    const H = 310;
    const cx = 200;
    const cy = 156;
    const maxR = 104;
    const angles = [-Math.PI / 2, 0, Math.PI / 2, Math.PI]; // Top, Right, Bottom, Left

    const ptAt = (angle, val) => {
      const r = (val / 100) * maxR;
      return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
    };

    // Grid rings (25, 50, 75, 100)
    const rings = [25, 50, 75, 100]
      .map((lvl) => {
        const pts = angles.map((a) => ptAt(a, lvl).map((n) => n.toFixed(1)).join(",")).join(" ");
        return `<polygon points="${pts}" fill="none" stroke="var(--border-strong)" stroke-width="1" stroke-dasharray="${lvl === 100 ? "" : "3 3"}" opacity="0.7"></polygon>`;
      })
      .join("");

    // Axes + Labels
    const axes = angles
      .map((a, idx) => {
        const [x2, y2] = ptAt(a, 100);
        const [lx, ly] = ptAt(a, 121);
        const anchor = idx === 1 ? "start" : idx === 3 ? "end" : "middle";
        const dy = idx === 0 ? -2 : idx === 2 ? 10 : 4;
        return `
          <line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="var(--border-strong)" stroke-width="1"></line>
          <text x="${lx.toFixed(1)}" y="${(ly + dy).toFixed(1)}" text-anchor="${anchor}" font-size="11" font-weight="700" fill="var(--text-secondary)">${LR.esc(indA[idx].key)}</text>
        `;
      })
      .join("");

    const polyPoints = (inds) =>
      inds.map((item, idx) => ptAt(angles[idx], item.val).map((n) => n.toFixed(1)).join(",")).join(" ");

    const dots = (inds, color, labelName) =>
      inds
        .map((item, idx) => {
          const [px, py] = ptAt(angles[idx], item.val);
          return `
            <circle class="radar-pt"
              cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4.8"
              fill="${color}" stroke="#0f172a" stroke-width="1.6" style="cursor:pointer;"
              data-loc="${LR.esc(labelName)}" data-ind="${LR.esc(item.key)}" data-score="${item.val}" data-raw="${LR.esc(item.raw)}">
            </circle>
          `;
        })
        .join("");

    return `
      <svg viewBox="0 0 ${W} ${H}" class="chart-svg" id="adu-radar-svg">
        ${rings}
        ${axes}
        <polygon points="${polyPoints(indA)}" fill="rgba(99, 102, 241, 0.24)" stroke="#6366f1" stroke-width="2.4"></polygon>
        <polygon points="${polyPoints(indB)}" fill="rgba(245, 158, 11, 0.20)" stroke="#f59e0b" stroke-width="2.4"></polygon>
        ${dots(indA, "#6366f1", locA.nama)}
        ${dots(indB, "#f59e0b", locB.nama)}
      </svg>
    `;
  }

  /* ---------------- SVG 24-Month Line Comparison ---------------- */
  function build24MonthLineSVG(locA, locB, metric) {
    const sA = locA.seri_bulanan;
    const sB = locB.seri_bulanan;
    const n = sA.length;
    const isDb = metric === "daya_beli";
    const key = isDb ? "pertumbuhan_daya_beli_pct" : "pertumbuhan_kompetitor_pct";

    const vals = [...sA.map((p) => p[key]), ...sB.map((p) => p[key])];
    const minY = Math.min(0, Math.floor(Math.min(...vals) - 2));
    const maxY = Math.ceil(Math.max(...vals) + 2);
    const spanY = maxY - minY || 1;

    const W = 560;
    const H = 285;
    const pad = { top: 20, right: 20, bottom: 36, left: 46 };
    const cw = W - pad.left - pad.right;
    const ch = H - pad.top - pad.bottom;

    const xOf = (i) => pad.left + (i / (n - 1)) * cw;
    const yOf = (v) => pad.top + ch - ((v - minY) / spanY) * ch;

    const makePath = (seri) =>
      seri.map((p, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(p[key]).toFixed(1)}`).join(" ");

    const ticks = 4;
    const grid = [];
    for (let t = 0; t <= ticks; t++) {
      const v = minY + (t / ticks) * spanY;
      const y = yOf(v);
      grid.push(`
        <line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="var(--border-card)" stroke-dasharray="3 3"></line>
        <text x="${pad.left - 7}" y="${y + 3.5}" text-anchor="end" font-size="10" fill="var(--text-muted)">+${v.toFixed(0)}%</text>
      `);
    }

    const xLabels = sA
      .map((p, i) => {
        if (i % 4 !== 0 && i !== n - 1) return "";
        return `<text x="${xOf(i)}" y="${H - 12}" text-anchor="middle" font-size="9.5" fill="var(--text-muted)">${LR.esc(p.bulan.replace("20", "'"))}</text>`;
      })
      .join("");

    const colW = cw / (n - 1);
    const hoverCols = sA
      .map((p, i) => {
        const x = xOf(i);
        return `
          <g class="peta-line-col" data-idx="${i}">
            <line class="peta-crosshair" x1="${x}" y1="${pad.top}" x2="${x}" y2="${H - pad.bottom}" stroke="var(--text-muted)" stroke-dasharray="3 3" opacity="0"></line>
            <circle cx="${x}" cy="${yOf(sA[i][key])}" r="3.6" fill="#6366f1" stroke="#0f172a" stroke-width="1.3"></circle>
            <circle cx="${x}" cy="${yOf(sB[i][key])}" r="3.6" fill="#f59e0b" stroke="#0f172a" stroke-width="1.3"></circle>
            <rect x="${x - colW / 2}" y="${pad.top}" width="${colW}" height="${ch}" fill="transparent" style="cursor:crosshair;"></rect>
          </g>
        `;
      })
      .join("");

    return `
      <svg viewBox="0 0 ${W} ${H}" class="chart-svg" id="adu-line-svg">
        ${grid.join("")}
        ${xLabels}
        <path d="${makePath(sA)}" fill="none" stroke="#6366f1" stroke-width="2.8" stroke-linecap="round"></path>
        <path d="${makePath(sB)}" fill="none" stroke="#f59e0b" stroke-width="2.8" stroke-linecap="round"></path>
        ${hoverCols}
      </svg>
    `;
  }

  LR.tabs.peta = {
    render(container, data) {
      const sector = LR.state.sector;
      const locations = data.lokasi;
      const avg = LR.computeJatengAverages(locations, sector);
      const selectedLoc = locations.find((l) => l.id === LR.state.selectedLocId) || locations[0];

      const locA = locations.find((l) => l.id === viewState.locA) || locations[0];
      const locB = locations.find((l) => l.id === viewState.locB) || locations[1];

      const sectorBtns = data.meta.sektor
        .map(
          (s) => `<button type="button" class="pill-btn ${sector === s.id ? "active" : ""}" data-sector="${s.id}">${LR.esc(s.nama)}</button>`
        )
        .join("");

      const zonePaths = data.peta.zona_wilayah
        .map(
          (z) => `
          <g class="map-zone-wrap" data-zone-name="${LR.esc(z.nama)}">
            <path class="map-zone" d="${z.path}"></path>
            <text class="map-zone-label" x="${z.labelPos[0]}" y="${z.labelPos[1]}">${LR.esc(z.nama.split("(")[0].trim())}</text>
          </g>
        `
        )
        .join("");

      const buildOptions = (sel) =>
        locations
          .map(
            (l) => `<option value="${LR.esc(l.id)}" ${l.id === sel ? "selected" : ""}>${LR.esc(l.nama)} — ${LR.esc(l.kota)}</option>`
          )
          .join("");

      container.innerHTML = `
        <header class="page-header">
          <div>
            <h2 class="page-title">Peta &amp; Adu Wilayah</h2>
            <p class="guiding-question">Bagaimana kondisi pasar dan perbandingan antar wilayah saat ini?</p>
          </div>
          <div class="controls-bar">
            <div class="pill-group" id="peta-sector-filter">
              ${sectorBtns}
            </div>
          </div>
        </header>

        <!-- Full-Width Interactive Map + Floating Glass Detail Panel -->
        <section>
          <div class="map-stage" id="peta-viewport">
            <!-- Floating Search -->
            <div class="map-float-search">
              <svg class="search-ico" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="11" cy="11" r="8"></circle>
                <path d="M21 21l-4.35-4.35"></path>
              </svg>
              <input type="search" id="peta-search" placeholder="Cari kota / kawasan..." value="${LR.esc(viewState.searchQuery)}" />
            </div>

            <!-- Zoom Controls -->
            <div class="map-zoom-controls">
              <button type="button" class="btn btn-icon" id="zoom-in" title="Perbesar">+</button>
              <button type="button" class="btn btn-icon" id="zoom-out" title="Perkecil">−</button>
              <button type="button" class="btn btn-icon" id="zoom-reset" title="Reset" style="font-size:0.72rem;">1:1</button>
            </div>

            <!-- Floating Glass Panel (Top-Right of Map) -->
            <aside class="floating-glass-panel" id="peta-glass-panel" aria-label="Detail wilayah terpilih">
              ${renderGlassPanel(selectedLoc, avg, sector)}
            </aside>

            <svg class="map-svg" id="peta-svg" viewBox="${data.peta.viewBox}" preserveAspectRatio="xMidYMid meet">
              <defs>
                <pattern id="darkGrid" width="32" height="32" patternUnits="userSpaceOnUse">
                  <path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(148,163,184,0.12)" stroke-width="0.6"></path>
                </pattern>
              </defs>
              <rect width="920" height="540" fill="url(#darkGrid)"></rect>

              <g id="peta-pan-zoom-group">
                <text x="410" y="54" text-anchor="middle" font-size="11" font-weight="700" letter-spacing="0.22em" fill="var(--text-muted)" opacity="0.45">LAUT JAWA</text>
                <text x="275" y="476" text-anchor="middle" font-size="11" font-weight="700" letter-spacing="0.2em" fill="var(--text-muted)" opacity="0.45">SAMUDRA HINDIA</text>

                ${zonePaths}

                <path d="${data.peta.jateng_outline}" fill="none" stroke="var(--indigo)" stroke-width="1.8" stroke-linejoin="round" opacity="0.65" pointer-events="none"></path>

                <g class="map-diy-wrap" data-zone-name="D.I. Yogyakarta (Batas Wilayah)">
                  <path class="map-diy" d="${data.peta.diy_boundary}"></path>
                  <text x="${data.peta.diy_label_pos[0]}" y="${data.peta.diy_label_pos[1]}" text-anchor="middle" font-size="9" font-weight="700" fill="var(--text-muted)" pointer-events="none">D.I. YOGYAKARTA</text>
                </g>

                <g id="peta-pins-layer">
                  ${renderMapPins(locations, selectedLoc.id, sector, viewState.searchQuery)}
                </g>
              </g>
            </svg>
          </div>

          <div class="map-legend-bar">
            <div class="legend-group">
              <span class="legend-item"><span class="legend-dot" style="background:#10b981;"></span>Emerald (72–100): Sangat Potensial</span>
              <span class="legend-item"><span class="legend-dot" style="background:#f59e0b;"></span>Amber (52–71): Moderat</span>
              <span class="legend-item"><span class="legend-dot" style="background:#f43f5e;"></span>Rose (&lt;52): Terlalu Jenuh / Sewa Tinggi</span>
            </div>
            <span>Geser peta (drag) atau gulir (scroll) untuk zoom • Klik pin untuk mengubah panel kaca</span>
          </div>
        </section>

        <!-- Adu Wilayah (Head-to-Head Radar + 24-Month Trend) -->
        <section class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Adu Wilayah (Head-to-Head)</h3>
              <p class="card-subtitle">Bandingkan 4 indikator inti pada Radar Chart serta laju pertumbuhan 24 bulan terakhir antar 2 wilayah.</p>
            </div>
            <div class="controls-bar">
              <select id="adu-loc-a" class="select-control" aria-label="Pilih Wilayah A">${buildOptions(locA.id)}</select>
              <span style="font-weight:700;color:var(--text-muted);font-size:0.82rem;">VS</span>
              <select id="adu-loc-b" class="select-control" aria-label="Pilih Wilayah B">${buildOptions(locB.id)}</select>
            </div>
          </div>

          <div class="adu-grid">
            <div>
              <div style="display:flex;justify-content:center;gap:18px;margin-bottom:6px;font-size:0.8rem;font-weight:600;">
                <span class="legend-item"><span class="legend-dot" style="background:#6366f1;"></span>${LR.esc(locA.nama.split("(")[0].trim())}</span>
                <span class="legend-item"><span class="legend-dot" style="background:#f59e0b;"></span>${LR.esc(locB.nama.split("(")[0].trim())}</span>
              </div>
              <div class="chart-box" id="adu-radar-box">
                ${buildRadarSVG(locA, locB, locations, sector)}
              </div>
            </div>

            <div>
              <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
                <span style="font-size:0.85rem;font-weight:700;">Tren 24 Bulan (Jan 2025 – Des 2026)</span>
                <div class="pill-group" id="adu-trend-metric">
                  <button type="button" class="pill-btn ${viewState.trendMetric === "daya_beli" ? "active" : ""}" data-metric="daya_beli">Pertumbuhan Daya Beli</button>
                  <button type="button" class="pill-btn ${viewState.trendMetric === "kompetitor" ? "active" : ""}" data-metric="kompetitor">Laju Kompetitor</button>
                </div>
              </div>
              <div class="chart-box" id="adu-line-box">
                ${build24MonthLineSVG(locA, locB, viewState.trendMetric)}
              </div>
            </div>
          </div>
        </section>
      `;

      const svgG = document.getElementById("peta-pan-zoom-group");
      applyTransform(svgG);

      const viewport = document.getElementById("peta-viewport");
      const pinsLayer = document.getElementById("peta-pins-layer");
      const glassPanel = document.getElementById("peta-glass-panel");

      function selectLocation(locId) {
        LR.state.selectedLocId = locId;
        const loc = locations.find((l) => l.id === locId);
        if (!loc) return;
        pinsLayer.innerHTML = renderMapPins(locations, locId, LR.state.sector, viewState.searchQuery);
        glassPanel.innerHTML = renderGlassPanel(loc, avg, LR.state.sector);
        bindPinEvents();
        bindGlassButtons();
      }

      function bindGlassButtons() {
        const btnA = document.getElementById("btn-set-a");
        const btnB = document.getElementById("btn-set-b");
        if (btnA) {
          btnA.addEventListener("click", () => {
            viewState.locA = LR.state.selectedLocId;
            LR.tabs.peta.render(container, data);
          });
        }
        if (btnB) {
          btnB.addEventListener("click", () => {
            viewState.locB = LR.state.selectedLocId;
            LR.tabs.peta.render(container, data);
          });
        }
      }

      function bindPinEvents() {
        pinsLayer.querySelectorAll(".map-pin-group").forEach((g) => {
          const id = g.dataset.pinId;
          const loc = locations.find((l) => l.id === id);
          if (!loc) return;
          g.addEventListener("click", (e) => {
            e.stopPropagation();
            selectLocation(id);
          });
          g.addEventListener("mousemove", (e) => {
            const sc = LR.getSectorScore(loc, LR.state.sector);
            const km = LR.getSectorCompetitors(loc, LR.state.sector);
            const st = LR.getScoreStatus(sc);
            LR.showTooltip(
              e,
              `<strong>${LR.esc(loc.nama)}</strong>
               <div>${LR.esc(loc.kota)} • <b>${LR.esc(st.label)}</b></div>
               <div>Skor Peluang: <b>${sc}/100</b> • Kompetitor: <b>${km}</b></div>
               <div>Sewa Ruko: <b>${LR.fmtRpJt(loc.sewa_ruko_jt)}/thn</b></div>`
            );
          });
          g.addEventListener("mouseleave", LR.hideTooltip);
        });
      }

      function bindRadarAndLineTooltips() {
        document.querySelectorAll("#adu-radar-svg .radar-pt").forEach((pt) => {
          pt.addEventListener("mousemove", (e) => {
            LR.showTooltip(
              e,
              `<strong>${LR.esc(pt.dataset.loc)}</strong>
               <div>${LR.esc(pt.dataset.ind)}: <b>${pt.dataset.score}/100</b></div>
               <div>Data Aktual: <b>${LR.esc(pt.dataset.raw)}</b></div>`
            );
          });
          pt.addEventListener("mouseleave", LR.hideTooltip);
        });

        const key = viewState.trendMetric === "daya_beli" ? "pertumbuhan_daya_beli_pct" : "pertumbuhan_kompetitor_pct";
        const metricLabel = viewState.trendMetric === "daya_beli" ? "Daya Beli" : "Kompetitor";
        document.querySelectorAll("#adu-line-svg .peta-line-col").forEach((col) => {
          const idx = Number(col.dataset.idx);
          const ch = col.querySelector(".peta-crosshair");
          col.addEventListener("mousemove", (e) => {
            ch.setAttribute("opacity", "0.9");
            const pA = locA.seri_bulanan[idx];
            const pB = locB.seri_bulanan[idx];
            LR.showTooltip(
              e,
              `<strong>${LR.esc(pA.bulan)} — ${metricLabel}</strong>
               <div style="color:#818cf8;">${LR.esc(locA.nama)}: <b>+${pA[key]}%</b></div>
               <div style="color:#fbbf24;">${LR.esc(locB.nama)}: <b>+${pB[key]}%</b></div>`
            );
          });
          col.addEventListener("mouseleave", () => {
            ch.setAttribute("opacity", "0");
            LR.hideTooltip();
          });
        });
      }

      // Zone tooltips
      viewport.querySelectorAll(".map-zone-wrap, .map-diy-wrap").forEach((zw) => {
        zw.addEventListener("mousemove", (e) => {
          if (viewState.isDragging) return;
          LR.showTooltip(e, `<strong>${LR.esc(zw.dataset.zoneName)}</strong><div>Klik pin di wilayah ini untuk membuka detail.</div>`);
        });
        zw.addEventListener("mouseleave", LR.hideTooltip);
      });

      // Zoom & Pan
      document.getElementById("zoom-in").addEventListener("click", () => zoomAroundCenter(1.24, svgG));
      document.getElementById("zoom-out").addEventListener("click", () => zoomAroundCenter(0.81, svgG));
      document.getElementById("zoom-reset").addEventListener("click", () => {
        viewState.scale = 1;
        viewState.tx = 0;
        viewState.ty = 0;
        applyTransform(svgG);
      });

      viewport.addEventListener(
        "wheel",
        (e) => {
          e.preventDefault();
          zoomAroundCenter(e.deltaY < 0 ? 1.12 : 0.89, svgG);
        },
        { passive: false }
      );

      viewport.addEventListener("pointerdown", (e) => {
        if (
          e.target.closest(".floating-glass-panel") ||
          e.target.closest(".map-float-search") ||
          e.target.closest(".map-zoom-controls") ||
          e.target.closest(".map-pin-group")
        ) {
          return;
        }
        viewState.isDragging = true;
        viewState.startX = e.clientX;
        viewState.startY = e.clientY;
        viewport.setPointerCapture(e.pointerId);
      });

      viewport.addEventListener("pointermove", (e) => {
        if (!viewState.isDragging) return;
        const rect = viewport.getBoundingClientRect();
        const dx = (e.clientX - viewState.startX) * (920 / (rect.width || 920));
        const dy = (e.clientY - viewState.startY) * (540 / (rect.height || 540));
        viewState.tx = Math.min(360, Math.max(-640, viewState.tx + dx));
        viewState.ty = Math.min(250, Math.max(-380, viewState.ty + dy));
        viewState.startX = e.clientX;
        viewState.startY = e.clientY;
        applyTransform(svgG);
      });

      const stopDrag = () => {
        viewState.isDragging = false;
      };
      viewport.addEventListener("pointerup", stopDrag);
      viewport.addEventListener("pointercancel", stopDrag);

      // Floating search
      document.getElementById("peta-search").addEventListener("input", (e) => {
        viewState.searchQuery = e.target.value;
        const q = viewState.searchQuery.trim().toLowerCase();
        const match = locations.find(
          (l) => l.nama.toLowerCase().includes(q) || l.kota.toLowerCase().includes(q)
        );
        if (q && match) LR.state.selectedLocId = match.id;
        const active = locations.find((l) => l.id === LR.state.selectedLocId) || locations[0];
        pinsLayer.innerHTML = renderMapPins(locations, active.id, LR.state.sector, viewState.searchQuery);
        glassPanel.innerHTML = renderGlassPanel(active, avg, LR.state.sector);
        bindPinEvents();
        bindGlassButtons();
      });

      // Sector filter
      document.querySelectorAll("#peta-sector-filter .pill-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          LR.state.sector = btn.dataset.sector;
          LR.tabs.peta.render(container, data);
        });
      });

      // Adu Wilayah selectors & trend metric toggle
      document.getElementById("adu-loc-a").addEventListener("change", (e) => {
        viewState.locA = e.target.value;
        LR.tabs.peta.render(container, data);
      });
      document.getElementById("adu-loc-b").addEventListener("change", (e) => {
        viewState.locB = e.target.value;
        LR.tabs.peta.render(container, data);
      });
      document.querySelectorAll("#adu-trend-metric .pill-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          viewState.trendMetric = btn.dataset.metric;
          LR.tabs.peta.render(container, data);
        });
      });

      bindPinEvents();
      bindGlassButtons();
      bindRadarAndLineTooltips();
    }
  };
})();
