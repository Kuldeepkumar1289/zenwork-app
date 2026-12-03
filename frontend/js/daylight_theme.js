(function () {
  const PALETTES = {
    MORNING: {
      key: "MORNING",
      label: "Fresh morning light",
      skyTop: "#DCEFE7",
      skyMid: "#EDF7F2",
      skyBottom: "#F7FBF9",
      accent: "#1E6B52",
      accentHover: "#15523E",
      accentSoft: "#E6F4EA",
      accentInk: "#FFFFFF",
      headerText: "#0F172A",
      headerSub: "#475569",
      sunCore: "#F59E0B",
      sunMid: "rgba(245, 158, 11, 0.35)",
      sunOuter: "rgba(245, 158, 11, 0)"
    },
    DAYLIGHT: {
      key: "DAYLIGHT",
      label: "Balanced daylight",
      skyTop: "#D2EBFF",
      skyMid: "#E6F4FF",
      skyBottom: "#F5FAFF",
      accent: "#0284C7",
      accentHover: "#0369A1",
      accentSoft: "#E0F2FE",
      accentInk: "#FFFFFF",
      headerText: "#0F172A",
      headerSub: "#475569",
      sunCore: "#F59E0B",
      sunMid: "rgba(245, 158, 11, 0.30)",
      sunOuter: "rgba(245, 158, 11, 0)"
    },
    EVENING: {
      key: "EVENING",
      label: "Warm golden sunset",
      skyTop: "#FAD3B4",
      skyMid: "#FDE6D3",
      skyBottom: "#FFF6EE",
      accent: "#C2410C",
      accentHover: "#9A3412",
      accentSoft: "#FFEDD5",
      accentInk: "#FFFFFF",
      headerText: "#1C1917",
      headerSub: "#57534E",
      sunCore: "#EA580C",
      sunMid: "rgba(234, 88, 12, 0.42)",
      sunOuter: "rgba(234, 88, 12, 0)"
    },
    NIGHT: {
      key: "NIGHT",
      label: "Calm twilight night",
      skyTop: "#1E293B",
      skyMid: "#283548",
      skyBottom: "#334155",
      accent: "#2563EB",
      accentHover: "#1D4ED8",
      accentSoft: "#DBEAFE",
      accentInk: "#FFFFFF",
      headerText: "#F8FAFC",
      headerSub: "#CBD5E1",
      sunCore: "#E2E8F0",
      sunMid: "rgba(148, 163, 184, 0.38)",
      sunOuter: "rgba(148, 163, 184, 0)"
    }
  };

  let activePalette = PALETTES.DAYLIGHT;

  function getPaletteForDate(now = new Date()) {
    const h = now.getHours();
    if (h >= 5 && h < 12) return PALETTES.MORNING;
    if (h >= 12 && h < 17) return PALETTES.DAYLIGHT;
    if (h >= 17 && h < 20) return PALETTES.EVENING;
    return PALETTES.NIGHT;
  }

  // Recolor blue sky-orb canvas gradients/fills to match active time-of-day sun/moon
  function installCanvasSunHook() {
    if (window.__zenCanvasSunHooked) return;
    window.__zenCanvasSunHooked = true;

    const isBlueSunColor = (c) => {
      if (typeof c !== "string") return false;
      const v = c.toLowerCase().replace(/\s+/g, "");
      return (
        v.includes("#38bdf8") ||
        v.includes("#0ea5e9") ||
        v.includes("#60a5fa") ||
        v.includes("#3b82f6") ||
        v.includes("#0284c7") ||
        v.includes("56,189,248") ||
        v.includes("14,165,233") ||
        v.includes("59,130,246") ||
        v.includes("96,165,250")
      );
    };

    const origAddColorStop = CanvasGradient.prototype.addColorStop;
    CanvasGradient.prototype.addColorStop = function (offset, color) {
      if (isBlueSunColor(color)) {
        if (offset <= 0.25) color = activePalette.sunCore;
        else if (offset < 0.85) color = activePalette.sunMid;
        else color = activePalette.sunOuter;
      }
      return origAddColorStop.call(this, offset, color);
    };

    const fillDesc = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, "fillStyle");
    if (fillDesc && fillDesc.set) {
      Object.defineProperty(CanvasRenderingContext2D.prototype, "fillStyle", {
        get: fillDesc.get,
        set: function (val) {
          if (isBlueSunColor(val)) {
            const str = String(val).toLowerCase();
            val = (str.includes("rgba") && !str.includes(",1)"))
              ? activePalette.sunMid
              : activePalette.sunCore;
          }
          return fillDesc.set.call(this, val);
        }
      });
    }
  }

  function injectThemeAndLayoutStyles() {
    if (document.getElementById("zenCircadianThemeStyles")) return;
    const style = document.createElement("style");
    style.id = "zenCircadianThemeStyles";
    style.textContent = `
      html, body {
        background: linear-gradient(180deg, var(--sky-top) 0%, var(--sky-mid) 44%, var(--sky-bottom) 100%) fixed !important;
        background-image: linear-gradient(180deg, var(--sky-top) 0%, var(--sky-mid) 44%, var(--sky-bottom) 100%) !important;
        transition: background 0.5s ease;
      }

      body::before, body::after,
      .app-shell, .sky-backdrop, .sky-layer, .sky-gradient {
        background: transparent !important;
        background-image: none !important;
      }

      /* Header & Greeting Readability */
      #heroGreeting, #greetingText, #heroDate, #headerDate, #breadcrumbTitle, #topUserName {
        color: var(--header-text) !important;
      }
      .topbar-left, .topbar-left span, #topUserRole {
        color: var(--header-sub) !important;
      }

      /* Unified Accent Theme Across Buttons, Nav & Pills */
      .btn-primary,
      .nav-item.is-active,
      .seg button.on,
      #punchActionBtn:not(:disabled),
      #mobileCheckInBtn:not(:disabled),
      button[class*="bg-[#1E6B52]"],
      a[class*="bg-[#1E6B52]"] {
        background: var(--accent) !important;
        background-color: var(--accent) !important;
        background-image: none !important;
        border-color: var(--accent) !important;
        color: var(--accent-ink) !important;
      }

      .btn-primary:hover,
      .nav-item.is-active:hover,
      #punchActionBtn:not(:disabled):hover,
      button[class*="bg-[#1E6B52]"]:hover {
        background: var(--accent-hover) !important;
        background-color: var(--accent-hover) !important;
      }

      [class*="bg-[#EBF3EF]"],
      [class*="bg-[#E6F4EA]"] {
        background-color: var(--accent-soft) !important;
      }

      [class*="text-[#1E6B52]"] {
        color: var(--accent) !important;
      }

      /* Structured 4-Card KPI Row Alignment */
      #section-dashboard .kpi,
      #section-dashboard article.glass {
        display: flex !important;
        flex-direction: column !important;
        justify-content: space-between !important;
        min-height: 112px !important;
        padding: 16px 18px !important;
        border-radius: 18px !important;
        background: rgba(255, 255, 255, 0.94) !important;
        border: 1px solid rgba(15, 23, 42, 0.06) !important;
        box-shadow: 0 4px 16px rgba(15, 23, 42, 0.03) !important;
      }

      #statCompletedTasks,
      #statPerformance,
      #statHours,
      #statQueries {
        font-size: 22px !important;
        line-height: 1.2 !important;
        font-weight: 800 !important;
        letter-spacing: -0.02em !important;
        white-space: nowrap !important;
      }

      /* Structured Live Team Status Rows */
      #dashboardLiveTeamFeed {
        display: flex !important;
        flex-direction: column !important;
        gap: 8px !important;
      }

      #dashboardLiveTeamFeed .live-member-card {
        display: flex !important;
        align-items: center !important;
        justify-content: space-between !important;
        gap: 12px !important;
        padding: 10px 14px !important;
        border-radius: 14px !important;
        background: #F8FAFC !important;
        border: 1px solid #E2E8F0 !important;
      }

      #dashboardLiveTeamFeed .live-member-card > div {
        display: flex !important;
        align-items: center !important;
        justify-content: space-between !important;
        flex-wrap: wrap !important;
        gap: 8px !important;
        width: 100% !important;
      }

      #dashboardLiveTeamFeed .live-member-card small {
        margin: 0 !important;
        color: #64748B !important;
      }

      #dashboardLiveTeamFeed .live-member-card .mt-1 {
        margin-top: 0 !important;
        margin-left: auto !important;
      }

      /* Keep floating Team & Focus Tools pill compact so it never blocks cards */
      button[onclick*="Focus"],
      .focus-fab,
      #focusToolsFab {
        padding: 9px 14px !important;
        font-size: 12px !important;
        bottom: 14px !important;
        right: 14px !important;
        box-shadow: 0 8px 20px rgba(15, 23, 42, 0.16) !important;
      }
    `;
    document.head.appendChild(style);
  }

  function setVarsOnTarget(target, palette) {
    if (!target) return;
    target.style.setProperty("--sky-top", palette.skyTop, "important");
    target.style.setProperty("--sky-mid", palette.skyMid, "important");
    target.style.setProperty("--sky-bottom", palette.skyBottom, "important");
    target.style.setProperty("--accent", palette.accent, "important");
    target.style.setProperty("--accent-hover", palette.accentHover, "important");
    target.style.setProperty("--accent-soft", palette.accentSoft, "important");
    target.style.setProperty("--accent-ink", palette.accentInk, "important");
    target.style.setProperty("--header-text", palette.headerText, "important");
    target.style.setProperty("--header-sub", palette.headerSub, "important");
    target.style.setProperty("--sun-core", palette.sunCore, "important");
    target.style.setProperty("--sun-halo", palette.sunMid, "important");
  }

  function updateSkyLabel(palette) {
    if (!document.body) return;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (/(Balanced daylight|Fresh morning light|Warm golden sunset|Calm twilight night)/.test(node.nodeValue)) {
        node.nodeValue = node.nodeValue.replace(
          /(Balanced daylight|Fresh morning light|Warm golden sunset|Calm twilight night)/,
          palette.label
        );
      }
    }
  }

  function applyZenTimeTheme(customDate) {
    installCanvasSunHook();
    injectThemeAndLayoutStyles();

    const palette = getPaletteForDate(customDate || new Date());
    activePalette = palette;

    document.documentElement.dataset.zenTheme = palette.key;
    setVarsOnTarget(document.documentElement, palette);
    if (document.body) {
      document.body.dataset.zenTheme = palette.key;
      setVarsOnTarget(document.body, palette);
    }

    updateSkyLabel(palette);

    const loginBtn = document.querySelector('button[type="submit"]');
    if (loginBtn && window.location.pathname.includes("login")) {
      loginBtn.style.setProperty("background", palette.accent, "important");
      loginBtn.style.setProperty("border-color", palette.accent, "important");
      loginBtn.style.setProperty("color", palette.accentInk, "important");
    }

    // Trigger canvas redraw once so the sun/moon orb updates immediately
    try {
      window.dispatchEvent(new Event("resize"));
    } catch (_) {}

    return palette;
  }

  installCanvasSunHook();
  window.applyZenTimeTheme = applyZenTimeTheme;

  function bootTheme() {
    applyZenTimeTheme();
    setTimeout(() => applyZenTimeTheme(), 600);
    setInterval(() => applyZenTimeTheme(), 60000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootTheme);
  } else {
    bootTheme();
  }
})();
