(function () {
  "use strict";

  const LR = (window.LokaRadar = window.LokaRadar || {});
  LR.tabs = LR.tabs || {};

  const VALID_TABS = ["peta", "faktor", "proyeksi", "simulasi"];

  LR.state = {
    data: null,
    activeTab: "peta",
    selectedLocId: "purwokerto-utara",
    sector: "semua"
  };

  /* ---------------- Shared Helpers ---------------- */
  LR.esc = function (str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  };

  LR.fmtNum = function (n) {
    return new Intl.NumberFormat("id-ID").format(Math.round(n));
  };

  LR.fmtRpJt = function (jt) {
    return "Rp " + Number(jt).toFixed(jt % 1 === 0 ? 0 : 1).replace(".", ",") + " jt";
  };

  LR.getSectorScore = function (loc, sector) {
    if (!sector || sector === "semua") return loc.skor_peluang;
    return loc.skor_sektor[sector] ?? loc.skor_peluang;
  };

  LR.getSectorCompetitors = function (loc, sector) {
    if (!sector || sector === "semua") return loc.kompetitor_total;
    return loc.kompetitor[sector] ?? loc.kompetitor_total;
  };

  LR.getScoreStatus = function (score) {
    if (score >= 72) {
      return {
        key: "emerald",
        color: "var(--emerald-text)",
        hex: "#10b981",
        badgeClass: "badge-emerald",
        label: "Sangat Potensial"
      };
    }
    if (score >= 52) {
      return {
        key: "amber",
        color: "var(--amber-text)",
        hex: "#f59e0b",
        badgeClass: "badge-amber",
        label: "Moderat"
      };
    }
    return {
      key: "rose",
      color: "var(--rose-text)",
      hex: "#f43f5e",
      badgeClass: "badge-rose",
      label: "Jenuh / Sewa Tinggi"
    };
  };

  LR.computeJatengAverages = function (locations, sector) {
    const n = locations.length || 1;
    const sum = locations.reduce(
      (acc, l) => {
        acc.skor += LR.getSectorScore(l, sector);
        acc.kepadatan += l.kepadatan_penduduk;
        acc.kompetitor += LR.getSectorCompetitors(l, sector);
        acc.sewa += l.sewa_ruko_jt;
        acc.dayaBeli += l.daya_beli_index;
        acc.akses += l.aksesibilitas;
        return acc;
      },
      { skor: 0, kepadatan: 0, kompetitor: 0, sewa: 0, dayaBeli: 0, akses: 0 }
    );
    return {
      skor: sum.skor / n,
      kepadatan: sum.kepadatan / n,
      kompetitor: sum.kompetitor / n,
      sewa: sum.sewa / n,
      dayaBeli: sum.dayaBeli / n,
      akses: sum.akses / n
    };
  };

  /* ---------------- Shared Floating Tooltip ---------------- */
  const tooltipEl = document.getElementById("svg-tooltip");

  LR.showTooltip = function (evt, html) {
    if (!tooltipEl) return;
    tooltipEl.innerHTML = html;
    tooltipEl.hidden = false;
    const pad = 14;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rect = tooltipEl.getBoundingClientRect();
    let x = evt.clientX + pad;
    let y = evt.clientY + pad;
    if (x + rect.width > vw - 10) x = evt.clientX - rect.width - pad;
    if (y + rect.height > vh - 10) y = evt.clientY - rect.height - pad;
    tooltipEl.style.left = Math.max(8, x) + "px";
    tooltipEl.style.top = Math.max(8, y) + "px";
  };

  LR.hideTooltip = function () {
    if (tooltipEl) tooltipEl.hidden = true;
  };

  /* ---------------- Default Dark Mode + Theme Toggle ---------------- */
  function initTheme() {
    const saved = localStorage.getItem("lokaradar_theme_v2");
    const theme = saved === "light" ? "light" : "dark";
    applyTheme(theme);

    const btn = document.getElementById("theme-toggle");
    if (btn) {
      btn.addEventListener("click", () => {
        const cur = document.documentElement.getAttribute("data-theme") || "dark";
        applyTheme(cur === "dark" ? "light" : "dark");
      });
    }
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("lokaradar_theme_v2", theme);
    const label = document.querySelector("#theme-toggle .theme-label");
    if (label) label.textContent = theme === "dark" ? "Mode Terang" : "Mode Gelap";
  }

  /* ---------------- Hash Router (4 Tabs) ---------------- */
  function getTabFromHash() {
    const raw = (window.location.hash || "#peta").replace(/^#/, "").trim().toLowerCase();
    return VALID_TABS.includes(raw) ? raw : "peta";
  }

  function renderActiveTab() {
    const tabId = getTabFromHash();
    LR.state.activeTab = tabId;
    LR.hideTooltip();

    document.querySelectorAll("#main-tabs .nav-item").forEach((link) => {
      link.classList.toggle("active", link.dataset.tab === tabId);
    });

    const container = document.getElementById("app-content");
    if (!LR.state.data) return;

    const mod = LR.tabs[tabId];
    if (mod && typeof mod.render === "function") {
      mod.render(container, LR.state.data);
    } else {
      container.innerHTML = `<div class="card"><p>Halaman <strong>${LR.esc(tabId)}</strong> tidak ditemukan.</p></div>`;
    }
  }

  /* ---------------- Bootstrap ---------------- */
  async function init() {
    initTheme();
    const container = document.getElementById("app-content");

    try {
      const resp = await fetch("data/dasbor.json", { cache: "no-store" });
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const data = await resp.json();
      LR.state.data = data;

      const periodEl = document.getElementById("meta-period");
      if (periodEl && data.meta?.periode) {
        periodEl.innerHTML = `<span class="status-dot"></span><span>${LR.esc(data.meta.periode)}</span>`;
      }

      if (!window.location.hash || !VALID_TABS.includes(getTabFromHash())) {
        window.location.replace("#peta");
      }
      renderActiveTab();
      window.addEventListener("hashchange", () => {
        renderActiveTab();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    } catch (err) {
      container.innerHTML = `
        <div class="card error-state">
          <h2>Gagal Memuat Dataset</h2>
          <p style="color:var(--text-secondary);max-width:500px;">
            Jalankan aplikasi melalui server HTTP lokal (mis. <code>python -m http.server 8080</code> di folder <code>nyoba/</code>) agar <code>data/dasbor.json</code> dapat dibaca browser.
          </p>
          <p style="font-size:0.8rem;color:var(--rose-text);">Detail: ${LR.esc(err.message)}</p>
        </div>
      `;
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
