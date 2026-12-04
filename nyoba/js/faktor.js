(function () {
  "use strict";

  const LR = (window.LokaRadar = window.LokaRadar || {});
  LR.tabs = LR.tabs || {};

  const state = {
    selectedMonthIdx: 7, // Agu (Tahun Ajaran Baru)
    selectedMetricKey: "indeks_pembukaan"
  };

  const HEATMAP_ROWS = [
    { key: "indeks_pembukaan", label: "Pembukaan Usaha" },
    { key: "coffee", label: "Trafik Coffee Shop" },
    { key: "laundry", label: "Trafik Laundry" },
    { key: "retail", label: "Trafik Retail" }
  ];

  function cellStyle(val) {
    if (val >= 90) return { bg: "rgba(99, 102, 241, 0.85)", fg: "#ffffff" };
    if (val >= 82) return { bg: "rgba(16, 185, 129, 0.72)", fg: "#ffffff" };
    if (val >= 74) return { bg: "rgba(245, 158, 11, 0.55)", fg: "#0f172a" };
    if (val >= 66) return { bg: "rgba(99, 102, 241, 0.25)", fg: "var(--text-primary)" };
    return { bg: "var(--bg-elevated)", fg: "var(--text-muted)" };
  }

  function renderYearlyBreakdown(kal, mIdx, metricKey) {
    const item = kal[mIdx];
    const rowObj = HEATMAP_ROWS.find((r) => r.key === metricKey) || HEATMAP_ROWS[0];
    const y25 = item.per_tahun["2025"];
    const y26 = item.per_tahun["2026"];
    const growthOpen = (((y26.pembukaan - y25.pembukaan) / y25.pembukaan) * 100).toFixed(1).replace(".", ",");
    const growthTraf = (((y26.trafik - y25.trafik) / y25.trafik) * 100).toFixed(1).replace(".", ",");

    return `
      <div style="margin-top:16px;padding:16px;border-radius:14px;background:var(--bg-elevated);border:1px solid var(--border-card);">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">
          <div>
            <span style="font-size:0.72rem;font-weight:700;color:var(--amber-text);text-transform:uppercase;letter-spacing:0.05em;">
              Rincian Per Tahun — Bulan ${LR.esc(item.bulan)}
            </span>
            <h4 style="font-size:1.05rem;font-weight:700;margin-top:2px;">${LR.esc(item.momen)}</h4>
          </div>
          <span class="badge badge-indigo">${LR.esc(rowObj.label)}: ${item[metricKey]}/100</span>
        </div>

        <p style="font-size:0.83rem;color:var(--text-secondary);margin-bottom:12px;">${LR.esc(item.catatan)}</p>

        <div class="split-2">
          <div style="padding:12px;border-radius:12px;background:var(--bg-card);border:1px solid var(--border-card);">
            <div style="font-size:0.74rem;font-weight:700;color:var(--text-muted);">TAHUN 2025 (${LR.esc(item.bulan)} 2025)</div>
            <div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:6px;">
              <span style="font-size:0.8rem;color:var(--text-secondary);">Indeks Pembukaan</span>
              <strong class="display-num" style="font-size:1.05rem;">${y25.pembukaan}/100</strong>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:4px;">
              <span style="font-size:0.8rem;color:var(--text-secondary);">Rata-rata Trafik Konsumen</span>
              <strong class="display-num" style="font-size:1.05rem;">${y25.trafik}/100</strong>
            </div>
            <div style="font-size:0.74rem;color:var(--text-muted);margin-top:6px;">Estimasi gerai baru: <b>${y25.gerai_baru} unit</b> se-Jateng</div>
          </div>

          <div style="padding:12px;border-radius:12px;background:var(--bg-card);border:1px solid rgba(99,102,241,0.35);">
            <div style="font-size:0.74rem;font-weight:700;color:#818cf8;">TAHUN 2026 (${LR.esc(item.bulan)} 2026)</div>
            <div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:6px;">
              <span style="font-size:0.8rem;color:var(--text-secondary);">Indeks Pembukaan</span>
              <strong class="display-num" style="font-size:1.05rem;color:var(--emerald-text);">${y26.pembukaan}/100 (+${growthOpen}%)</strong>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:4px;">
              <span style="font-size:0.8rem;color:var(--text-secondary);">Rata-rata Trafik Konsumen</span>
              <strong class="display-num" style="font-size:1.05rem;color:var(--emerald-text);">${y26.trafik}/100 (+${growthTraf}%)</strong>
            </div>
            <div style="font-size:0.74rem;color:var(--text-muted);margin-top:6px;">Estimasi gerai baru: <b>${y26.gerai_baru} unit</b> se-Jateng</div>
          </div>
        </div>
      </div>
    `;
  }

  function buildDumbbellSVG(korelasi) {
    const sorted = [...korelasi].sort(
      (a, b) => (b.skor_kampus_industri - b.skor_perumahan) - (a.skor_kampus_industri - a.skor_perumahan)
    );
    const W = 440;
    const rowH = 38;
    const pad = { top: 20, right: 44, bottom: 32, left: 108 };
    const H = pad.top + pad.bottom + sorted.length * rowH;
    const cw = W - pad.left - pad.right;

    const minX = 45;
    const maxX = 100;
    const xOf = (v) => pad.left + ((v - minX) / (maxX - minX)) * cw;

    const ticks = [50, 65, 80, 95];
    const grid = ticks
      .map(
        (t) => `
        <line x1="${xOf(t)}" y1="${pad.top}" x2="${xOf(t)}" y2="${H - pad.bottom}" stroke="var(--border-card)" stroke-dasharray="3 3"></line>
        <text x="${xOf(t)}" y="${H - 10}" text-anchor="middle" font-size="9.5" fill="var(--text-muted)">${t}</text>
      `
      )
      .join("");

    const rows = sorted
      .map((item, idx) => {
        const y = pad.top + idx * rowH + rowH / 2;
        const x1 = xOf(item.skor_perumahan);
        const x2 = xOf(item.skor_kampus_industri);
        const gap = item.skor_kampus_industri - item.skor_perumahan;
        const shortName = item.wilayah.replace("Kota ", "").replace("Kab. ", "");

        return `
          <g class="faktor-db-row"
             data-wilayah="${LR.esc(item.wilayah)}"
             data-ki="${item.skor_kampus_industri}"
             data-pr="${item.skor_perumahan}"
             data-gap="${gap}"
             data-faktor="${LR.esc(item.faktor_utama)}"
             style="cursor:pointer;">
            <rect x="0" y="${y - rowH / 2}" width="${W}" height="${rowH}" fill="transparent"></rect>
            <text x="${pad.left - 8}" y="${y + 3.5}" text-anchor="end" font-size="10.5" font-weight="600" fill="var(--text-primary)">${LR.esc(shortName)}</text>
            <line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="rgba(148,163,184,0.4)" stroke-width="3.5" stroke-linecap="round"></line>
            <circle cx="${x1}" cy="${y}" r="5.5" fill="#f59e0b" stroke="#0f172a" stroke-width="1.4"></circle>
            <circle cx="${x2}" cy="${y}" r="6" fill="#6366f1" stroke="#0f172a" stroke-width="1.4"></circle>
            <text x="${x2 + 9}" y="${y + 3.5}" font-size="9.5" font-weight="700" fill="#818cf8">+${gap}</text>
          </g>
        `;
      })
      .join("");

    return `
      <svg viewBox="0 0 ${W} ${H}" class="chart-svg" id="faktor-dumbbell-svg">
        ${grid}
        ${rows}
      </svg>
    `;
  }

  LR.tabs.faktor = {
    render(container, data) {
      const kal = data.kalender_musiman;
      const kor = data.korelasi_faktor;
      const avgGap = (
        kor.reduce((s, k) => s + (k.skor_kampus_industri - k.skor_perumahan), 0) / kor.length
      )
        .toFixed(1)
        .replace(".", ",");

      container.innerHTML = `
        <header class="page-header">
          <div>
            <h2 class="page-title">Faktor &amp; Musim</h2>
            <p class="guiding-question">Mengapa wilayah tertentu lebih potensial dan kapan waktu paling ramai?</p>
          </div>
        </header>

        <!-- Asymmetric Bento Grid: 60% Left, 40% Right -->
        <div class="bento-grid">
          <!-- Left Column (60%) -->
          <div class="bento-col">
            <div class="card">
              <div class="card-header">
                <div>
                  <h3 class="card-title">Heatmap Kalender Musiman (Jan–Des)</h3>
                  <p class="card-subtitle">Klik sel bulan apa saja untuk membandingkan lonjakan pembukaan usaha &amp; trafik per tahun (2025 vs 2026).</p>
                </div>
              </div>

              <div class="chart-box">
                <div class="heatmap-grid" id="faktor-heatmap">
                  <div></div>
                  ${kal.map((k, idx) => `<div class="hm-head">${LR.esc(k.bulan)}${idx === state.selectedMonthIdx ? " •" : ""}</div>`).join("")}
                  ${HEATMAP_ROWS.map((row) => {
                    const cells = kal
                      .map((k, mIdx) => {
                        const val = k[row.key];
                        const st = cellStyle(val);
                        const active = mIdx === state.selectedMonthIdx && row.key === state.selectedMetricKey;
                        return `
                          <button type="button"
                            class="hm-cell ${active ? "active" : ""}"
                            data-m-idx="${mIdx}"
                            data-m-key="${row.key}"
                            style="background:${st.bg};color:${st.fg};">
                            ${val}
                          </button>
                        `;
                      })
                      .join("");
                    return `<div class="hm-row-label">${LR.esc(row.label)}</div>${cells}`;
                  }).join("")}
                </div>
              </div>

              <div id="faktor-yearly-slot">
                ${renderYearlyBreakdown(kal, state.selectedMonthIdx, state.selectedMetricKey)}
              </div>
            </div>

            <div class="insight-accent emerald">
              <div class="insight-tag">Ringkasan Timing Ekspansi</div>
              <p style="font-size:0.86rem;color:var(--text-secondary);">
                Terdapat <strong>3 jendela puncak tahunan</strong> di Jawa Tengah: <b>Maret–April</b> (Ramadan &amp; arus mudik Lebaran),
                <b>Agustus–September</b> (kedatangan mahasiswa baru di Semarang, Solo, Salatiga, &amp; Purwokerto), serta <b>Desember</b> (libur akhir tahun).
                Bulan <b>Januari–Februari</b> adalah waktu terbaik untuk negosiasi sewa ruko sebelum harga naik menjelang Ramadan.
              </p>
            </div>
          </div>

          <!-- Right Column (40%) -->
          <div class="bento-col">
            <div class="card">
              <div class="card-header">
                <div>
                  <h3 class="card-title">Dumbbell Chart: Kampus/Industri vs Perumahan</h3>
                  <p class="card-subtitle">Selisih skor trafik harian (0–100) berdasarkan kedekatan pusat aktivitas.</p>
                </div>
              </div>

              <div style="display:flex;gap:16px;font-size:0.78rem;font-weight:600;margin-bottom:8px;">
                <span class="legend-item"><span class="legend-dot" style="background:#f59e0b;"></span>Perumahan Biasa</span>
                <span class="legend-item"><span class="legend-dot" style="background:#6366f1;"></span>Dekat Kampus / Industri</span>
              </div>

              <div class="chart-box">
                ${buildDumbbellSVG(kor)}
              </div>
            </div>

            <div class="insight-accent">
              <div class="insight-tag">Faktor Pendorong Lokasi</div>
              <p style="font-size:0.86rem;color:var(--text-secondary);">
                Radius &lt;1,5 km dari kampus negeri/swasta atau kawasan pabrik menghasilkan trafik rata-rata
                <strong>+${avgGap} poin lebih tinggi</strong> dibanding koridor perumahan biasa — paling terasa untuk Coffee Shop &amp; Laundry.
              </p>
            </div>

            <div class="insight-accent amber">
              <div class="insight-tag">Catatan Risiko Kejenuhan</div>
              <p style="font-size:0.86rem;color:var(--text-secondary);">
                Area kampus tua seperti Tembalang &amp; Kartasura sudah memiliki &gt;40 kompetitor; koridor kampus yang sedang tumbuh seperti
                <b>Purwokerto Utara</b> dan <b>Sidorejo Salatiga</b> menawarkan rasio trafik/kompetitor paling sehat.
              </p>
            </div>
          </div>
        </div>
      `;

      // Bind heatmap clicks
      document.querySelectorAll("#faktor-heatmap .hm-cell").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.selectedMonthIdx = Number(btn.dataset.mIdx);
          state.selectedMetricKey = btn.dataset.mKey;
          LR.tabs.faktor.render(container, data);
        });
      });

      // Bind dumbbell hover tooltips
      document.querySelectorAll("#faktor-dumbbell-svg .faktor-db-row").forEach((row) => {
        row.addEventListener("mousemove", (e) => {
          LR.showTooltip(
            e,
            `<strong>${LR.esc(row.dataset.wilayah)}</strong>
             <div style="color:#818cf8;">Dekat Kampus/Industri: <b>${row.dataset.ki}/100</b></div>
             <div style="color:#fbbf24;">Perumahan Biasa: <b>${row.dataset.pr}/100</b></div>
             <div>Selisih Trafik: <b>+${row.dataset.gap} poin</b></div>
             <div style="margin-top:3px;color:var(--text-muted);">${LR.esc(row.dataset.faktor)}</div>`
          );
        });
        row.addEventListener("mouseleave", LR.hideTooltip);
      });
    }
  };
})();
