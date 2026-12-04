(() => {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const tip = $("#tip");
  const rp = v => v == null ? "-" : "Rp" + Math.round(v).toLocaleString("id-ID");
  const num = v => v == null ? "-" : Math.round(v).toLocaleString("id-ID");

  let D = null;
  let state = {
    jenis: "kafe",
    segmen: "umum",
    selectedKec: "Semarang Tengah",
    weights: { kepadatan: 0.25, kompetitor_inv: 0.20, aksesibilitas: 0.25, daya_beli: 0.30 },
    thrHijau: 65,
    thrKuning: 40,
    biz: {
      modal_sewa: 60000000,
      harga_rata_porsi: 28000,
      margin_kotor: 0.62,
      gaji_bulanan: 12000000,
      biaya_lain_bulanan: 4500000,
      biaya_renovasi_alat: 85000000,
      tangkapan_pasar: 0.0008,
      hari_buka: 28
    }
  };

  function showTip(e, html) {
    tip.innerHTML = html;
    tip.style.opacity = 1;
    tip.style.left = Math.min(window.innerWidth - 270, e.clientX + 12) + "px";
    tip.style.top = Math.max(10, e.clientY - 12) + "px";
  }
  function hideTip() { tip.style.opacity = 0; }

  function switchTab(tabId) {
    $$("#nav button").forEach(x => x.classList.toggle("on", x.dataset.tab === tabId));
    $$(".view").forEach(v => v.classList.toggle("on", v.id === tabId));
    window.scrollTo(0, 0);
  }

  $("#themeBtn").onclick = () => {
    const r = document.documentElement;
    const next = r.dataset.theme === "dark" ? "light" : "dark";
    r.dataset.theme = next;
    $("#themeBtn").textContent = next === "dark" ? "☀ Mode Terang" : "◐ Mode Gelap";
  };

  $$("#nav button").forEach(b => {
    b.onclick = () => switchTab(b.dataset.tab);
  });

  function computeScore(row) {
    const st = D.meta.data_status;
    const w = state.weights;
    const wKep = st.bps_filled ? w.kepadatan : 0;
    const wTot = (wKep + w.kompetitor_inv + w.aksesibilitas + w.daya_beli) || 1;
    const base = (
      wKep * row.idx_kepadatan +
      w.kompetitor_inv * row["idx_komp_inv_" + state.jenis] +
      w.aksesibilitas * row.idx_akses +
      w.daya_beli * row.idx_daya_beli
    ) / wTot;

    const segCfg = D.config.bobot_segmen[state.segmen];
    let bonus = 0, wSeg = 0;
    if (segCfg.bonus_kampus > 0) { bonus = row.idx_kampus; wSeg = segCfg.bonus_kampus; }
    else if (segCfg.bonus_kantor_industri > 0) { bonus = row.idx_kantor_industri; wSeg = segCfg.bonus_kantor_industri; }
    return Math.max(0, Math.min(100, +(((1 - wSeg) * base + wSeg * bonus).toFixed(2))));
  }

  function catOf(score) {
    if (score >= state.thrHijau) return { cls: "g", label: "Potensial", fill: "var(--g)" };
    if (score >= state.thrKuning) return { cls: "y", label: "Sedang", fill: "url(#pat-yellow)" };
    return { cls: "r", label: "Jenuh / Rendah", fill: "url(#pat-red)" };
  }

  function renderStatusBanner() {
    const st = D.meta.data_status;
    const yrs = st.bps_years && st.bps_years.length ? `${st.bps_years[0]}–${st.bps_years[st.bps_years.length - 1]}` : "-";
    $("#coverageChip").textContent = `16 Kec · BPS ${yrs} · 3.341 POI`;
    $("#statusBanner").innerHTML = "";
  }

  function renderWeightSliders() {
    const items = [
      ["kepadatan", "Kepadatan Penduduk"],
      ["kompetitor_inv", "Kompetitor (Terbalik)"],
      ["aksesibilitas", "Aksesibilitas"],
      ["daya_beli", "Daya Beli Proksi"]
    ];
    $("#weightSliders").innerHTML = items.map(([k, lbl]) => `
      <div class="sl">
        <label for="w_${k}">${lbl} <span>${Math.round(state.weights[k] * 100)}%</span></label>
        <input type="range" id="w_${k}" min="0" max="1" step="0.05" value="${state.weights[k]}">
      </div>
    `).join("");
    items.forEach(([k]) => {
      $("#w_" + k).oninput = e => {
        state.weights[k] = +e.target.value;
        e.target.previousElementSibling.querySelector("span").textContent = Math.round(state.weights[k] * 100) + "%";
        renderAll();
      };
    });
  }

  function renderDescriptive(scored) {
    const top = scored[0];
    const bot = scored[scored.length - 1];
    const potCount = scored.filter(r => r.skor >= state.thrHijau).length;
    const totalKomp = scored.reduce((s, r) => s + r["komp_" + state.jenis], 0);
    const totalUmkm = scored.reduce((s, r) => s + (r.jumlah_umkm || 0), 0);

    const jenisLbl = D.config.bobot_dasar[state.jenis].label;
    const segLbl = D.config.bobot_segmen[state.segmen].label;
    $("#activeScenarioBadge").textContent = `${jenisLbl} · ${segLbl}`;
    $("#descConcl").textContent = `Untuk ${jenisLbl} (segmen ${segLbl}), skor tertinggi berada di ${top.kecamatan} (${top.skor}) dan terendah di ${bot.kecamatan} (${bot.skor}), dengan ${potCount} kecamatan masuk kategori Potensial.`;

    $("#descKpis").innerHTML = `
      <div class="kpi"><b>${top.kecamatan} (${top.skor})</b><span>Skor kelayakan tertinggi</span></div>
      <div class="kpi"><b>${potCount} / 16</b><span>Kecamatan kategori Potensial</span></div>
      <div class="kpi"><b>${num(totalKomp)}</b><span>Kompetitor sejenis (OSM)</span></div>
      <div class="kpi"><b>${num(totalUmkm)}</b><span>Total unit UMKM terdaftar</span></div>
    `;

    const { width, height, polygons } = D.svg;
    const byKec = Object.fromEntries(scored.map(r => [r.kecamatan, r]));
    let svg = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Peta skor kelayakan 16 kecamatan Kota Semarang">
      <defs>
        <pattern id="pat-yellow" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="8" height="8" fill="var(--y)" opacity="0.78"/>
          <line x1="0" y1="0" x2="0" y2="8" stroke="#fff" stroke-width="2" opacity="0.5"/>
        </pattern>
        <pattern id="pat-red" width="7" height="7" patternUnits="userSpaceOnUse">
          <rect width="7" height="7" fill="var(--r)" opacity="0.82"/>
          <circle cx="3.5" cy="3.5" r="1.4" fill="#fff" opacity="0.65"/>
        </pattern>
      </defs>`;
    polygons.forEach(p => {
      const r = byKec[p.kecamatan];
      const cat = catOf(r.skor);
      const isSel = p.kecamatan === state.selectedKec;
      svg += `<path class="kec-poly${isSel ? " sel" : ""}" data-kec="${p.kecamatan}" d="${p.d}" fill="${cat.fill}" tabindex="0" role="button" aria-label="${p.kecamatan}, skor ${r.skor}, kategori ${cat.label}"/>`;
    });
    polygons.forEach(p => {
      svg += `<text x="${p.cx}" y="${p.cy}" text-anchor="middle" font-size="9.5" font-weight="700" fill="var(--ink)" style="pointer-events:none;paint-order:stroke;stroke:var(--panel);stroke-width:3px">${p.kecamatan.replace("Semarang ", "Smg ")}</text>`;
    });
    svg += `</svg>`;
    $("#mapBox").innerHTML = svg;

    $$(".kec-poly").forEach(el => {
      const kec = el.dataset.kec;
      const r = byKec[kec];
      const cat = catOf(r.skor);
      el.onmousemove = e => showTip(e, `<b>${kec}</b><br>Skor: <b>${r.skor}</b> (${cat.label})<br>Kompetitor sejenis: ${r["komp_" + state.jenis]}<br>Median sewa: ${rp(r.sewa_median_tahun)}/thn`);
      el.onmouseleave = hideTip;
      el.onclick = () => { state.selectedKec = kec; renderAll(); };
      el.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); state.selectedKec = kec; renderAll(); } };
    });

    $("#mapLegend").innerHTML = `
      <span class="leg-item"><span class="swatch" style="background:var(--g)"></span>Potensial (&ge; ${state.thrHijau})</span>
      <span class="leg-item"><span class="swatch" style="background:repeating-linear-gradient(45deg,var(--y),var(--y) 4px,#fff 4px,#fff 6px)"></span>Sedang (${state.thrKuning}–${state.thrHijau - 1})</span>
      <span class="leg-item"><span class="swatch" style="background:radial-gradient(#fff 1.5px,var(--r) 1.5px);background-size:6px 6px"></span>Jenuh/Rendah (&lt; ${state.thrKuning})</span>
    `;

    const det = byKec[state.selectedKec] || scored[0];
    const detCat = catOf(det.skor);
    $("#detailPanel").innerHTML = `
      <div class="detail-hero">
        <span class="pill ${detCat.cls}">${detCat.label}</span>
        <h2 style="margin:8px 0 2px;font-size:21px">${det.kecamatan}</h2>
        <div class="detail-score">${det.skor} <span style="font-size:14px;font-weight:600;color:var(--mut)">/ 100</span></div>
        <div class="detail-actions">
          <button type="button" class="btn-ghost" id="btnGoDiag">Dekomposisi Skor →</button>
          <button type="button" class="btn-ghost" id="btnGoPresc">Hitung Payback →</button>
        </div>
      </div>
      <table>
        <tr><td>Kompetitor sejenis (OSM)</td><td class="r"><b>${det["komp_" + state.jenis]}</b></td></tr>
        <tr><td>Total F&amp;B (OSM)</td><td class="r">${det.komp_total_fb}</td></tr>
        <tr><td>Halte BRT / Stasiun</td><td class="r">${det.osm_halte_stasiun}</td></tr>
        <tr><td>Segmen Jalan Arteri</td><td class="r">${det.osm_jalan_arteri}</td></tr>
        <tr><td>Kampus / Perguruan Tinggi</td><td class="r">${det.osm_kampus}</td></tr>
        <tr><td>Kantor &amp; Kawasan Industri</td><td class="r">${det.osm_kantor_industri}</td></tr>
        <tr><td>Bank &amp; Retail Modern</td><td class="r">${det.osm_bank} bank · ${det.osm_retail_modern} retail</td></tr>
        <tr><td>Penduduk (2025)</td><td class="r">${num(det.penduduk)} (${num(det.kepadatan_per_km2)}/km²)</td></tr>
        <tr><td>Jumlah UMKM</td><td class="r">${num(det.jumlah_umkm)}</td></tr>
        <tr><td>Median Sewa Ruko/Thn</td><td class="r"><b>${rp(det.sewa_median_tahun)}</b></td></tr>
      </table>
    `;

    $("#btnGoDiag").onclick = () => switchTab("diagnostik");
    $("#btnGoPresc").onclick = () => switchTab("preskriptif");

    $("#rankTable tbody").innerHTML = scored.map((r, i) => {
      const c = catOf(r.skor);
      const selCls = r.kecamatan === state.selectedKec ? " sel-row" : "";
      return `<tr class="click${selCls}" data-kec="${r.kecamatan}">
        <td>${i + 1}</td>
        <td><b>${r.kecamatan}</b></td>
        <td class="r">
          <div class="score-bar">
            <span class="score-track"><span class="score-fill" style="width:${r.skor}%"></span></span>
            <b>${r.skor}</b>
          </div>
        </td>
        <td><span class="pill ${c.cls}">${c.label}</span></td>
        <td class="r">${r["komp_" + state.jenis]}</td>
        <td class="r">${r.osm_halte_stasiun}</td>
        <td class="r">${num(r.penduduk)}</td>
        <td class="r">${num(r.jumlah_umkm)}</td>
        <td class="r">${rp(r.sewa_median_tahun)}</td>
      </tr>`;
    }).join("");

    $$("#rankTable tr.click").forEach(tr => {
      tr.onclick = () => { state.selectedKec = tr.dataset.kec; renderAll(); };
    });
  }

  function renderDiagnostics(scored) {
    const det = scored.find(r => r.kecamatan === state.selectedKec) || scored[0];
    $("#diagKecBadge").textContent = det.kecamatan;
    $("#diagConcl").textContent = `Dekomposisi pada ${det.kecamatan} menunjukkan skor dibentuk oleh indeks kepadatan (${det.idx_kepadatan.toFixed(1)}), akses (${det.idx_akses.toFixed(1)}), daya beli (${det.idx_daya_beli.toFixed(1)}), dan kompetisi terbalik (${det["idx_komp_inv_" + state.jenis].toFixed(1)}).`;

    const vars = [
      ["Kepadatan Penduduk", det.idx_kepadatan, "#6d28d9"],
      ["Kompetitor Terbalik", det["idx_komp_inv_" + state.jenis], "#9333ea"],
      ["Aksesibilitas", det.idx_akses, "#0d9488"],
      ["Daya Beli Proksi", det.idx_daya_beli, "#d97706"],
      ["Kampus (Segmen Mhs)", det.idx_kampus, "#c026d3"],
      ["Kantor & Industri", det.idx_kantor_industri, "#4f46e5"]
    ];

    const W = 460, rowH = 32, padL = 148, padR = 48, H = vars.length * rowH + 14;
    let svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">`;
    vars.forEach(([lbl, val, col], i) => {
      const y = 8 + i * rowH;
      const bw = Math.max(2, (val / 100) * (W - padL - padR));
      svg += `<text x="${padL - 10}" y="${y + 17}" text-anchor="end" font-size="12" font-weight="600" fill="var(--ink)">${lbl}</text>`;
      svg += `<rect x="${padL}" y="${y + 4}" width="${W - padL - padR}" height="18" rx="5" fill="var(--surface)"/>`;
      svg += `<rect x="${padL}" y="${y + 4}" width="${bw}" height="18" rx="5" fill="${col}"/>`;
      svg += `<text x="${padL + bw + 7}" y="${y + 17}" font-size="11.5" font-weight="800" fill="var(--ink)">${val.toFixed(1)}</text>`;
    });
    svg += `</svg>`;
    $("#decompChart").innerHTML = svg;

    const sens = [...D.diagnostics.sensitivity].sort((a, b) => a.rank_median - b.rank_median);
    const SW = 460, sH = sens.length * 21 + 22, sPadL = 128, sPadR = 22;
    const xS = r => sPadL + ((r - 1) / 15) * (SW - sPadL - sPadR);
    let sSvg = `<svg viewBox="0 0 ${SW} ${sH}" style="width:100%;height:auto">`;
    sens.forEach((s, i) => {
      const y = 10 + i * 21;
      const isSel = s.kecamatan === state.selectedKec;
      const col = isSel ? "var(--b2)" : "var(--b)";
      sSvg += `<text x="${sPadL - 8}" y="${y + 12}" text-anchor="end" font-size="10.8" font-weight="${isSel ? "800" : "500"}" fill="${isSel ? "var(--b)" : "var(--ink)"}">${s.kecamatan}</text>`;
      sSvg += `<line x1="${xS(s.rank_min)}" y1="${y + 8}" x2="${xS(s.rank_max)}" y2="${y + 8}" stroke="${col}" stroke-width="${isSel ? "4.5" : "3"}" stroke-linecap="round" opacity="${isSel ? "0.9" : "0.42"}"/>`;
      sSvg += `<circle cx="${xS(s.rank_median)}" cy="${y + 8}" r="${isSel ? "5" : "3.8"}" fill="${col}"/>`;
    });
    sSvg += `</svg>`;
    $("#sensChart").innerHTML = sSvg;

    const cv = D.diagnostics.corr_vars;
    const cm = D.diagnostics.correlations;
    const shortName = v => v.replace("idx_", "").replace("_", " ");
    let tbl = `<table><thead><tr><th>Variabel</th>${cv.map(v => `<th class="r">${shortName(v)}</th>`).join("")}</tr></thead><tbody>`;
    cv.forEach(r => {
      tbl += `<tr><td><b>${shortName(r)}</b></td>${cv.map(c => {
        const val = cm[r][c];
        const alpha = Math.min(0.32, Math.abs(val) * 0.28);
        const bg = val >= 0
          ? `rgba(109,40,217,${alpha.toFixed(2)})`
          : `rgba(190,18,60,${alpha.toFixed(2)})`;
        return `<td class="r" style="background:${bg};font-weight:${Math.abs(val) >= 0.5 ? "700" : "500"}">${val.toFixed(3)}</td>`;
      }).join("")}</tr>`;
    });
    tbl += `</tbody></table>`;
    $("#corrTable").innerHTML = tbl;
  }

  function renderPredictive() {
    const p = D.projections;
    if (!p.available) {
      $("#predConcl").textContent = "Data deret tahunan belum tersedia untuk proyeksi.";
      $("#predContent").innerHTML = "";
      return;
    }

    const sortedGrowth = [...p.items].map(it => {
      const pct = ((it.proj_pop[2] - it.last_pop) / it.last_pop) * 100;
      return { ...it, growthPct: pct };
    }).sort((a, b) => b.growthPct - a.growthPct);

    const fastest = sortedGrowth[0];
    const avgMape = sortedGrowth.reduce((s, it) => s + it.mape_linear, 0) / sortedGrowth.length;
    $("#predConcl").textContent = `Proyeksi 2026–2028 menempatkan ${fastest.kecamatan} sebagai kecamatan dengan laju pertumbuhan tercepat (+${fastest.growthPct.toFixed(1)}%), dengan rata-rata error backtest linear (MAPE) ${avgMape.toFixed(2)}%.`;

    // Horizontal growth chart (2025 -> 2028)
    const CW = 760, rowH = 24, padL = 135, padR = 72, CH = sortedGrowth.length * rowH + 20;
    const maxAbs = Math.max(1, ...sortedGrowth.map(x => Math.abs(x.growthPct)));
    const barMax = CW - padL - padR;
    let gSvg = `<svg viewBox="0 0 ${CW} ${CH}" style="width:100%;height:auto">`;
    sortedGrowth.forEach((it, i) => {
      const y = 10 + i * rowH;
      const bw = (Math.abs(it.growthPct) / maxAbs) * barMax;
      const col = it.growthPct >= 0 ? "var(--b)" : "var(--r)";
      const isSel = it.kecamatan === state.selectedKec;
      gSvg += `<text x="${padL - 8}" y="${y + 15}" text-anchor="end" font-size="11.5" font-weight="${isSel ? "800" : "600"}" fill="${isSel ? "var(--b)" : "var(--ink)"}">${it.kecamatan}</text>`;
      gSvg += `<rect x="${padL}" y="${y + 4}" width="${barMax}" height="14" rx="4" fill="var(--surface)"/>`;
      gSvg += `<rect x="${padL}" y="${y + 4}" width="${Math.max(3, bw)}" height="14" rx="4" fill="${col}" opacity="${isSel ? "1" : "0.82"}"/>`;
      gSvg += `<text x="${padL + Math.max(3, bw) + 8}" y="${y + 15}" font-size="11.5" font-weight="700" fill="var(--ink)">${it.growthPct >= 0 ? "+" : ""}${it.growthPct.toFixed(2)}%</text>`;
    });
    gSvg += `</svg>`;

    $("#predContent").innerHTML = `
      <div class="card" style="margin-bottom:18px">
        <div class="card-hd">
          <h2>Laju Proyeksi Pertumbuhan Penduduk 2025 → 2028 (%)</h2>
          <span class="badge-soft">Model Tren Linear</span>
        </div>
        ${gSvg}
      </div>
      <div class="card">
        <h2>Tabel Proyeksi Penduduk &amp; Kepadatan 16 Kecamatan</h2>
        <div class="scroll">
          <table>
            <thead>
              <tr>
                <th>Kecamatan</th>
                <th class="r">Penduduk 2025</th>
                <th class="r">Proyeksi 2028</th>
                <th class="r">Perubahan</th>
                <th class="r">Kepadatan 2028</th>
                <th class="r">MAPE Linear</th>
                <th class="r">MAPE CAGR</th>
                <th class="r">MAPE Naif</th>
              </tr>
            </thead>
            <tbody>
              ${sortedGrowth.map(it => `<tr class="click${it.kecamatan === state.selectedKec ? " sel-row" : ""}" data-kec="${it.kecamatan}">
                <td><b>${it.kecamatan}</b></td>
                <td class="r">${num(it.last_pop)}</td>
                <td class="r"><b>${num(it.proj_pop[2])}</b></td>
                <td class="r">${it.growthPct >= 0 ? "+" : ""}${it.growthPct.toFixed(2)}%</td>
                <td class="r">${num(it.proj_dens[2])}/km²</td>
                <td class="r">${it.mape_linear.toFixed(2)}%</td>
                <td class="r">${it.mape_cagr.toFixed(2)}%</td>
                <td class="r">${it.mape_naive.toFixed(2)}%</td>
              </tr>`).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    $$("#predContent tr.click").forEach(tr => {
      tr.onclick = () => { state.selectedKec = tr.dataset.kec; renderAll(); };
    });
  }

  function renderBizParams() {
    const b = state.biz;
    const fields = [
      ["modal_sewa", "Budget Sewa/Tahun (Rp)", 5000000],
      ["harga_rata_porsi", "Harga Rata/Porsi (Rp)", 1000],
      ["margin_kotor", "Margin Kotor (0–1)", 0.02],
      ["gaji_bulanan", "Gaji/Bulan (Rp)", 500000],
      ["biaya_lain_bulanan", "Biaya Lain/Bulan (Rp)", 250000],
      ["biaya_renovasi_alat", "Renovasi & Alat (Rp)", 5000000],
      ["tangkapan_pasar", "Tangkapan Pasar", 0.0001],
      ["hari_buka", "Hari Buka/Bulan", 1]
    ];
    $("#bizParams").innerHTML = fields.map(([k, lbl, step]) => `
      <div class="sl">
        <label for="bz_${k}">${lbl}</label>
        <input type="number" id="bz_${k}" value="${b[k]}" step="${step}" min="0" style="width:100%">
      </div>
    `).join("");
    fields.forEach(([k]) => {
      $("#bz_" + k).oninput = e => {
        state.biz[k] = +e.target.value || 0;
        renderPrescriptive(getScored());
      };
    });
  }

  function renderPrescriptive(scored) {
    $("#sewaBanner").innerHTML = "";
    const b = state.biz;
    const filtered = scored.filter(r => r.sewa_median_tahun != null && r.sewa_median_tahun <= b.modal_sewa && r.skor >= state.thrKuning);
    $("#prescConcl").textContent = filtered.length
      ? `Ditemukan ${filtered.length} kecamatan yang masuk budget sewa (${rp(b.modal_sewa)}/thn) dan ambang skor minimal (${state.thrKuning}), dipimpin oleh ${filtered[0].kecamatan}.`
      : `Belum ada kecamatan yang memenuhi budget sewa ${rp(b.modal_sewa)}/thn dan ambang skor ${state.thrKuning}. Coba naikkan budget sewa atau turunkan ambang skor.`;

    const calcPaybackVal = (row, mult) => {
      const sewa = row.sewa_median_tahun;
      const modalAwal = sewa + b.biaya_renovasi_alat;
      const txHari = (row.penduduk || 80000) * (row.skor / 100) * b.tangkapan_pasar * mult;
      const pendBln = txHari * b.harga_rata_porsi * b.hari_buka;
      const labaBln = (pendBln * b.margin_kotor) - b.gaji_bulanan - (sewa / 12) - b.biaya_lain_bulanan;
      if (labaBln <= 0) return null;
      return modalAwal / labaBln;
    };

    const fmtPb = v => v == null ? `<span class="pill r">tidak balik modal</span>` : `${v.toFixed(1)} bln`;

    $("#prescResults").innerHTML = filtered.length ? `<table>
      <thead><tr><th>Kecamatan</th><th class="r">Skor</th><th class="r">Sewa Median/Thn</th><th class="r">Modal Awal</th><th class="r">Pesimis</th><th class="r">Dasar</th><th class="r">Optimis</th></tr></thead>
      <tbody>${filtered.map(r => {
        const modalAwal = r.sewa_median_tahun + b.biaya_renovasi_alat;
        const pbBase = calcPaybackVal(r, 1.0);
        const pbCls = pbBase == null ? "r" : (pbBase <= 14 ? "g" : "y");
        return `<tr class="click${r.kecamatan === state.selectedKec ? " sel-row" : ""}" data-kec="${r.kecamatan}">
          <td><b>${r.kecamatan}</b></td>
          <td class="r"><b>${r.skor}</b></td>
          <td class="r">${rp(r.sewa_median_tahun)}</td>
          <td class="r">${rp(modalAwal)}</td>
          <td class="r">${fmtPb(calcPaybackVal(r, 0.75))}</td>
          <td class="r">${pbBase == null ? fmtPb(null) : `<span class="pill ${pbCls}">${pbBase.toFixed(1)} bln</span>`}</td>
          <td class="r">${fmtPb(calcPaybackVal(r, 1.25))}</td>
        </tr>`;
      }).join("")}</tbody></table>` : `<p class="note">Naikkan budget sewa atau sesuaikan ambang skor kuning untuk menampilkan kandidat kecamatan.</p>`;

    $$("#prescResults tr.click").forEach(tr => {
      tr.onclick = () => { state.selectedKec = tr.dataset.kec; renderAll(); };
    });
  }

  function getScored() {
    return D.kecamatan.map(r => ({ ...r, skor: computeScore(r) })).sort((a, b) => b.skor - a.skor);
  }

  function renderAll() {
    const scored = getScored();
    renderDescriptive(scored);
    renderDiagnostics(scored);
    renderPredictive();
    renderPrescriptive(scored);
  }

  (window.__DASHBOARD_DATA
    ? Promise.resolve(window.__DASHBOARD_DATA)
    : fetch("data/dashboard.json").then(r => { if (!r.ok) throw new Error("Gagal memuat dashboard.json"); return r.json(); }))
    .then(json => {
      D = json;
      renderStatusBanner();
      renderWeightSliders();
      renderBizParams();

      $$("#jenisPills button").forEach(btn => {
        btn.onclick = () => {
          state.jenis = btn.dataset.jenis;
          $$("#jenisPills button").forEach(b => b.classList.toggle("on", b === btn));
          const bw = D.config.bobot_dasar[state.jenis];
          state.weights = { kepadatan: bw.kepadatan, kompetitor_inv: bw.kompetitor_inv, aksesibilitas: bw.aksesibilitas, daya_beli: bw.daya_beli };
          const bp = D.config.parameter_bisnis_awal[state.jenis];
          Object.assign(state.biz, bp);
          renderWeightSliders();
          renderBizParams();
          renderAll();
        };
      });

      $$("#segmenPills button").forEach(btn => {
        btn.onclick = () => {
          state.segmen = btn.dataset.segmen;
          $$("#segmenPills button").forEach(b => b.classList.toggle("on", b === btn));
          renderAll();
        };
      });

      $("#thrHijau").oninput = e => { state.thrHijau = +e.target.value || 65; renderAll(); };
      $("#thrKuning").oninput = e => { state.thrKuning = +e.target.value || 40; renderAll(); };

      renderAll();
    })
    .catch(err => {
      $("#statusBanner").innerHTML = `<div class="banner-warn">Gagal memuat data: ${err.message}. Jalankan lewat server lokal (mis. <code>python3 -m http.server -d docs 8080</code>).</div>`;
    });
})();
