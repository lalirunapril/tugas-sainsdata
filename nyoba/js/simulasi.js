(function () {
  "use strict";

  const LR = (window.LokaRadar = window.LokaRadar || {});
  LR.tabs = LR.tabs || {};

  const PRESETS = {
    coffee: {
      label: "Coffee Shop Mahasiswa",
      sector: "coffee",
      modalJt: 140,
      luasM2: 60,
      marginPct: 26,
      renovPerM2: 0.72,
      revBaseJt: 48
    },
    laundry: {
      label: "Laundry Kiloan",
      sector: "laundry",
      modalJt: 95,
      luasM2: 45,
      marginPct: 32,
      renovPerM2: 0.65,
      revBaseJt: 30
    },
    retail: {
      label: "Minimarket / Retail",
      sector: "retail",
      modalJt: 210,
      luasM2: 85,
      marginPct: 18,
      renovPerM2: 0.78,
      revBaseJt: 84
    }
  };

  const state = {
    preset: "coffee",
    sector: "coffee",
    modalJt: 140,
    luasM2: 60,
    marginPct: 26
  };

  function buildCircularRingSVG(score, colorHex) {
    const r = 29;
    const c = 2 * Math.PI * r;
    const clamped = Math.max(0, Math.min(100, score));
    const offset = c - (clamped / 100) * c;

    return `
      <svg viewBox="0 0 74 74" width="74" height="74" aria-label="Skor kelayakan ${clamped}">
        <circle cx="37" cy="37" r="${r}" fill="none" stroke="rgba(148,163,184,0.18)" stroke-width="6.5"></circle>
        <circle cx="37" cy="37" r="${r}" fill="none" stroke="${colorHex}" stroke-width="6.5"
          stroke-linecap="round"
          stroke-dasharray="${c.toFixed(2)}"
          stroke-dashoffset="${offset.toFixed(2)}"
          transform="rotate(-90 37 37)">
        </circle>
        <text x="37" y="40" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="16" font-weight="700" fill="var(--text-primary)">${clamped}</text>
      </svg>
    `;
  }

  function evaluateTop3(locations) {
    const cfg = PRESETS[state.sector] || PRESETS.coffee;
    const sizeRatio = state.luasM2 / 60;

    const evaluated = locations
      .map((loc) => {
        const sectorScore = LR.getSectorScore(loc, state.sector);
        const komp = LR.getSectorCompetitors(loc, state.sector);

        const sewaJt = Number((loc.sewa_ruko_jt * sizeRatio).toFixed(1));
        const renovJt = Math.round(state.luasM2 * cfg.renovPerM2 * (0.9 + loc.umk_juta / 14));
        const sewaPlusRenov = sewaJt + renovJt;

        // Area capacity scales revenue mildly with sqrt(sizeRatio)
        const demandMult =
          (loc.daya_beli_index * 0.45 + loc.aksesibilitas * 0.35 + Math.min(100, loc.kepadatan_penduduk / 110) * 0.2) /
          80;
        const crowdingMult = Math.max(0.62, 1 - komp * 0.0065);
        const areaMult = 0.72 + 0.28 * Math.sqrt(sizeRatio);
        const estOmzetBln = cfg.revBaseJt * demandMult * crowdingMult * areaMult;
        const estLabaBln = Math.max(2.5, estOmzetBln * (state.marginPct / 100));

        const totalInvest = sewaPlusRenov * 1.24;
        const paybackMonths = Math.max(4, Math.min(48, Math.round(totalInvest / estLabaBln)));

        // Affordability & Feasibility Score (0-100)
        const budgetRatio = state.modalJt / Math.max(1, sewaPlusRenov);
        const budgetPenalty = budgetRatio < 0.95 ? -28 : budgetRatio < 1.08 ? -8 : 6;
        const kelayakan = Math.max(22, Math.min(98, Math.round(sectorScore + budgetPenalty - (paybackMonths > 22 ? 8 : 0))));

        let status;
        if (state.modalJt < sewaPlusRenov * 0.95) {
          status = { label: "Budget Tidak Cukup", cls: "badge-rose", ringHex: "#f43f5e", rankBoost: -45 };
        } else if (state.modalJt >= sewaPlusRenov * 1.08 && kelayakan >= 72) {
          status = { label: "Sangat Direkomendasikan", cls: "badge-emerald", ringHex: "#10b981", rankBoost: 16 };
        } else {
          status = { label: "Layak dengan Catatan", cls: "badge-amber", ringHex: "#f59e0b", rankBoost: 2 };
        }

        const sortScore = kelayakan + status.rankBoost - paybackMonths * 0.35;

        return {
          loc,
          sewaJt,
          renovJt,
          sewaPlusRenov,
          estOmzetBln,
          estLabaBln,
          paybackMonths,
          kelayakan,
          status,
          sortScore
        };
      })
      .sort((a, b) => b.sortScore - a.sortScore);

    return evaluated.slice(0, 3);
  }

  function renderResults(locations) {
    const top3 = evaluateTop3(locations);
    const best = top3[0];

    const modal = Math.max(30, state.modalJt);
    const sewaPct = Math.min(72, Math.round((best.sewaJt / modal) * 100));
    const renovPct = Math.min(94 - sewaPct, Math.round((best.renovJt / modal) * 100));
    const alatPct = Math.max(4, Math.round((100 - sewaPct - renovPct) * 0.65));
    const cadPct = Math.max(0, 100 - sewaPct - renovPct - alatPct);

    const sewaRp = (modal * sewaPct) / 100;
    const renovRp = (modal * renovPct) / 100;
    const alatRp = (modal * alatPct) / 100;
    const cadRp = (modal * cadPct) / 100;

    const rankMeta = [
      { title: "JUARA #1", pillStyle: "background:var(--indigo);color:#fff;", cardCls: "rank-1" },
      { title: "JUARA #2", pillStyle: "background:var(--amber-soft);color:var(--amber-text);border:1px solid rgba(245,158,11,0.4);", cardCls: "rank-2" },
      { title: "JUARA #3", pillStyle: "background:var(--bg-elevated);color:var(--text-secondary);border:1px solid var(--border-strong);", cardCls: "" }
    ];

    const podiumCards = top3
      .map((item, idx) => {
        const rm = rankMeta[idx];
        const gap = state.modalJt - item.sewaPlusRenov;
        return `
          <article class="podium-card ${rm.cardCls}">
            <div>
              <div class="podium-top">
                <span class="podium-rank-pill" style="${rm.pillStyle}">${rm.title}</span>
                <span class="badge ${item.status.cls}">${LR.esc(item.status.label)}</span>
              </div>

              <div class="podium-mid" style="margin-top:16px;">
                <div>
                  <div style="font-size:0.74rem;font-weight:700;color:#818cf8;text-transform:uppercase;">${LR.esc(item.loc.kota)}</div>
                  <h4 style="font-size:1.1rem;font-weight:700;margin-top:2px;line-height:1.25;">${LR.esc(item.loc.nama)}</h4>
                  <p style="font-size:0.75rem;color:var(--text-muted);margin-top:3px;">${LR.esc(item.loc.anchor)}</p>
                </div>
                <div style="flex-shrink:0;text-align:center;">
                  ${buildCircularRingSVG(item.kelayakan, item.status.ringHex)}
                  <div style="font-size:0.67rem;font-weight:700;color:var(--text-muted);margin-top:2px;">SKOR KELAYAKAN</div>
                </div>
              </div>
            </div>

            <div class="podium-metrics">
              <div class="podium-metric-item">
                <div style="font-size:0.7rem;color:var(--text-muted);">Payback Period</div>
                <div class="display-num" style="font-size:1.08rem;font-weight:700;color:${item.paybackMonths <= 15 ? "var(--emerald-text)" : "var(--amber-text)"};">
                  ${item.paybackMonths} bulan
                </div>
              </div>
              <div class="podium-metric-item">
                <div style="font-size:0.7rem;color:var(--text-muted);">Est. Laba / Bln</div>
                <div class="display-num" style="font-size:1.08rem;font-weight:700;">${LR.fmtRpJt(item.estLabaBln)}</div>
              </div>
              <div class="podium-metric-item">
                <div style="font-size:0.7rem;color:var(--text-muted);">Sewa (${state.luasM2}m²) + Renov</div>
                <div class="display-num" style="font-size:0.95rem;font-weight:700;">${LR.fmtRpJt(item.sewaPlusRenov)}</div>
              </div>
              <div class="podium-metric-item">
                <div style="font-size:0.7rem;color:var(--text-muted);">${gap >= 0 ? "Sisa Modal" : "Kurang Dana"}</div>
                <div class="display-num" style="font-size:0.95rem;font-weight:700;color:${gap >= 0 ? "var(--emerald-text)" : "var(--rose-text)"};">
                  ${gap >= 0 ? "+" : "-"}${LR.fmtRpJt(Math.abs(gap))}
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    return {
      allocationHtml: `
        <div class="card-header" style="margin-bottom:10px;">
          <div>
            <h3 class="card-title">Alokasi Modal (Acuan Juara #1: ${LR.esc(best.loc.nama)})</h3>
            <p class="card-subtitle">Modal tersedia <strong>${LR.fmtRpJt(state.modalJt)}</strong> untuk ruko <strong>${state.luasM2} m²</strong> • Sewa + Renovasi: <strong>${LR.fmtRpJt(best.sewaPlusRenov)}</strong></p>
          </div>
          <span class="badge ${best.status.cls}">${LR.esc(best.status.label)}</span>
        </div>

        <div class="progress-stacked" aria-label="Alokasi modal">
          <div class="progress-seg" style="width:${sewaPct}%;background:#6366f1;"></div>
          <div class="progress-seg" style="width:${renovPct}%;background:#f59e0b;"></div>
          <div class="progress-seg" style="width:${alatPct}%;background:#10b981;"></div>
          <div class="progress-seg" style="width:${cadPct}%;background:#64748b;"></div>
        </div>

        <div class="alloc-grid">
          <div class="alloc-box">
            <span class="legend-item"><span class="legend-dot" style="background:#6366f1;"></span>Sewa 1 Thn (${sewaPct}%)</span>
            <div class="display-num" style="font-weight:700;font-size:0.96rem;margin-top:3px;">${LR.fmtRpJt(sewaRp)}</div>
          </div>
          <div class="alloc-box">
            <span class="legend-item"><span class="legend-dot" style="background:#f59e0b;"></span>Renovasi (${renovPct}%)</span>
            <div class="display-num" style="font-weight:700;font-size:0.96rem;margin-top:3px;">${LR.fmtRpJt(renovRp)}</div>
          </div>
          <div class="alloc-box">
            <span class="legend-item"><span class="legend-dot" style="background:#10b981;"></span>Alat &amp; Stok (${alatPct}%)</span>
            <div class="display-num" style="font-weight:700;font-size:0.96rem;margin-top:3px;">${LR.fmtRpJt(alatRp)}</div>
          </div>
          <div class="alloc-box">
            <span class="legend-item"><span class="legend-dot" style="background:#64748b;"></span>Cadangan (${cadPct}%)</span>
            <div class="display-num" style="font-weight:700;font-size:0.96rem;margin-top:3px;">${LR.fmtRpJt(cadRp)}</div>
          </div>
        </div>
      `,
      podiumHtml: podiumCards
    };
  }

  LR.tabs.simulasi = {
    render(container, data) {
      const locations = data.lokasi;
      const out = renderResults(locations);

      container.innerHTML = `
        <header class="page-header">
          <div>
            <h2 class="page-title">Simulasi Ekspansi</h2>
            <p class="guiding-question">Di mana dan bagaimana keputusan buka usaha terbaik sesuai modal?</p>
          </div>
          <div class="controls-bar" id="sim-presets">
            <button type="button" class="btn ${state.preset === "coffee" ? "btn-indigo" : ""}" data-preset="coffee">☕ Coffee Shop Mahasiswa</button>
            <button type="button" class="btn ${state.preset === "laundry" ? "btn-indigo" : ""}" data-preset="laundry">🧺 Laundry Kiloan</button>
            <button type="button" class="btn ${state.preset === "retail" ? "btn-indigo" : ""}" data-preset="retail">🛒 Minimarket / Retail</button>
          </div>
        </header>

        <!-- Decision Calculator Sliders with Real-Time Pill Badges -->
        <section class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Kalkulator Keputusan Ekspansi UMKM</h3>
              <p class="card-subtitle">Geser parameter modal, luas ruko, dan target margin untuk memperbarui alokasi dana &amp; podium lokasi secara real-time.</p>
            </div>
            <select id="sim-sector" class="select-control" aria-label="Pilih sektor usaha">
              <option value="coffee" ${state.sector === "coffee" ? "selected" : ""}>Sektor: Coffee Shop / F&amp;B</option>
              <option value="laundry" ${state.sector === "laundry" ? "selected" : ""}>Sektor: Laundry Kiloan</option>
              <option value="retail" ${state.sector === "retail" ? "selected" : ""}>Sektor: Minimarket / Retail</option>
            </select>
          </div>

          <div class="sim-controls-grid">
            <div class="slider-card">
              <div class="slider-head">
                <label for="sim-modal" class="slider-label">Modal Awal (Rp)</label>
                <span class="value-pill" id="pill-modal">${LR.fmtRpJt(state.modalJt)}</span>
              </div>
              <input type="range" id="sim-modal" class="custom-range" min="30" max="400" step="5" value="${state.modalJt}" />
              <div style="display:flex;justify-content:space-between;font-size:0.72rem;color:var(--text-muted);">
                <span>Rp 30 jt</span><span>Rp 200 jt</span><span>Rp 400 jt</span>
              </div>
            </div>

            <div class="slider-card">
              <div class="slider-head">
                <label for="sim-luas" class="slider-label">Luas Ruko (m²)</label>
                <span class="value-pill amber" id="pill-luas">${state.luasM2} m²</span>
              </div>
              <input type="range" id="sim-luas" class="custom-range amber" min="20" max="180" step="5" value="${state.luasM2}" />
              <div style="display:flex;justify-content:space-between;font-size:0.72rem;color:var(--text-muted);">
                <span>20 m² (Booth)</span><span>60 m² (Standar)</span><span>180 m²</span>
              </div>
            </div>

            <div class="slider-card">
              <div class="slider-head">
                <label for="sim-margin" class="slider-label">Target Margin Bersih (%)</label>
                <span class="value-pill" id="pill-margin">${state.marginPct}%</span>
              </div>
              <input type="range" id="sim-margin" class="custom-range" min="10" max="45" step="1" value="${state.marginPct}" />
              <div style="display:flex;justify-content:space-between;font-size:0.72rem;color:var(--text-muted);">
                <span>10% (Volume)</span><span>25%</span><span>45% (Premium)</span>
              </div>
            </div>
          </div>
        </section>

        <!-- Capital Allocation Progress Bar -->
        <section class="card" id="sim-alloc-card">
          ${out.allocationHtml}
        </section>

        <!-- Top 3 Horizontal Podium Cards -->
        <section>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
            <h3 style="font-size:1.12rem;font-weight:700;">Podium Top 3 Lokasi Terbaik Jawa Tengah</h3>
            <span style="font-size:0.8rem;color:var(--text-muted);">Skor kelayakan &amp; estimasi balik modal diperhitungkan otomatis</span>
          </div>
          <div class="podium-grid" id="sim-podium-grid">
            ${out.podiumHtml}
          </div>
        </section>
      `;

      const allocCard = document.getElementById("sim-alloc-card");
      const podiumGrid = document.getElementById("sim-podium-grid");
      const pillModal = document.getElementById("pill-modal");
      const pillLuas = document.getElementById("pill-luas");
      const pillMargin = document.getElementById("pill-margin");

      function refreshLive() {
        pillModal.textContent = LR.fmtRpJt(state.modalJt);
        pillLuas.textContent = `${state.luasM2} m²`;
        pillMargin.textContent = `${state.marginPct}%`;
        const res = renderResults(locations);
        allocCard.innerHTML = res.allocationHtml;
        podiumGrid.innerHTML = res.podiumHtml;
      }

      document.querySelectorAll("#sim-presets .btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const p = btn.dataset.preset;
          if (PRESETS[p]) {
            state.preset = p;
            state.sector = PRESETS[p].sector;
            state.modalJt = PRESETS[p].modalJt;
            state.luasM2 = PRESETS[p].luasM2;
            state.marginPct = PRESETS[p].marginPct;
            LR.tabs.simulasi.render(container, data);
          }
        });
      });

      document.getElementById("sim-sector").addEventListener("change", (e) => {
        state.sector = e.target.value;
        state.preset = "manual";
        document.querySelectorAll("#sim-presets .btn").forEach((b) => b.classList.remove("btn-indigo"));
        refreshLive();
      });

      document.getElementById("sim-modal").addEventListener("input", (e) => {
        state.modalJt = Number(e.target.value);
        refreshLive();
      });
      document.getElementById("sim-luas").addEventListener("input", (e) => {
        state.luasM2 = Number(e.target.value);
        refreshLive();
      });
      document.getElementById("sim-margin").addEventListener("input", (e) => {
        state.marginPct = Number(e.target.value);
        refreshLive();
      });
    }
  };
})();
