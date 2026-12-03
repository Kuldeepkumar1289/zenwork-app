(function () {
  const PALETTES = {
    MORNING: {
      key: "MORNING",
      label: "Fresh morning light",
      skyTop: "#D6EFE4",
      skyMid: "#E6F5EE",
      skyBottom: "#F4FAF7",
      accent: "#1E6B52",
      accentHover: "#15523E",
      accentSoft: "#E6F4EA",
      accentInk: "#FFFFFF",
      headerText: "#0F172A",
      headerSub: "#475569",
      sunCore: "#F59E0B",
      sunHalo: "rgba(245, 158, 11, 0.34)"
    },
    DAYLIGHT: {
      key: "DAYLIGHT",
      label: "Balanced daylight",
      skyTop: "#C6E6FF",
      skyMid: "#DFF1FF",
      skyBottom: "#F2F9FF",
      accent: "#0369A1",
      accentHover: "#075985",
      accentSoft: "#E0F2FE",
      accentInk: "#FFFFFF",
      headerText: "#0F172A",
      headerSub: "#475569",
      sunCore: "#F59E0B",
      sunHalo: "rgba(245, 158, 11, 0.30)"
    },
    EVENING: {
      key: "EVENING",
      label: "Warm golden sunset",
      skyTop: "#F6BE84",
      skyMid: "#FAD9B4",
      skyBottom: "#FDF0E0",
      accent: "#C2410C",
      accentHover: "#9A3412",
      accentSoft: "#FFEDD5",
      accentInk: "#FFFFFF",
      headerText: "#1C1917",
      headerSub: "#57534E",
      sunCore: "#EA580C",
      sunHalo: "rgba(234, 88, 12, 0.42)"
    },
    NIGHT: {
      key: "NIGHT",
      label: "Calm twilight night",
      skyTop: "#1E293B",
      skyMid: "#293548",
      skyBottom: "#334155",
      accent: "#2563EB",
      accentHover: "#1D4ED8",
      accentSoft: "#DBEAFE",
      accentInk: "#FFFFFF",
      headerText: "#F8FAFC",
      headerSub: "#CBD5E1",
      sunCore: "#E2E8F0",
      sunHalo: "rgba(147, 197, 253, 0.42)"
    }
  };

  let __isApplyingTheme = false;

  function getPaletteForDate(now = new Date()) {
    const h = now.getHours();
    if (h >= 5 && h < 12) return PALETTES.MORNING;
    if (h >= 12 && h < 17) return PALETTES.DAYLIGHT;
    if (h >= 17 && h < 20) return PALETTES.EVENING;
    return PALETTES.NIGHT;
  }

  function injectThemeOverrideStyles() {
    if (document.getElementById("zenCircadianThemeStyles")) return;
    const style = document.createElement("style");
    style.id = "zenCircadianThemeStyles";
    style.textContent = `
      html, body {
        background: linear-gradient(180deg, var(--sky-top) 0%, var(--sky-mid) 42%, var(--sky-bottom) 100%) fixed !important;
        background-image: linear-gradient(180deg, var(--sky-top) 0%, var(--sky-mid) 42%, var(--sky-bottom) 100%) !important;
        transition: background 0.5s ease;
      }

      body::before, body::after,
      .app-shell, .sky-backdrop, .sky-layer, .sky-gradient {
        background: transparent !important;
        background-image: none !important;
      }

      #heroGreeting, #greetingText, #heroDate, #headerDate, #breadcrumbTitle, #topUserName {
        color: var(--header-text) !important;
      }
      .topbar-left, .topbar-left span, #topUserRole {
        color: var(--header-sub) !important;
      }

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

      #statHours {
        white-space: nowrap !important;
        font-size: clamp(1.2rem, 1.7vw, 1.6rem) !important;
      }

      /* Recolor any HTML/CSS sun orb elements */
      [class*="sun"], [id*="sun"], [class*="sky-orb"], [id*="skyOrb"] {
        background: var(--sun-core) !important;
        box-shadow: 0 0 0 6px var(--sun-halo), 0 0 22px var(--sun-halo) !important;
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
    target.style.setProperty("--sun-halo", palette.sunHalo, "important");
  }

  function syncSkySunOrb(palette) {
    // Update SVG gradients and larger sun/halo circles inside the sky arc SVG
    document.querySelectorAll("svg").forEach(svg => {
      const text = svg.textContent || "";
      if (!text.includes("12a") && !text.includes("12p")) return;

      svg.querySelectorAll("radialGradient stop").forEach((stop, idx) => {
        stop.setAttribute("stop-color", idx === 0 ? palette.sunCore : palette.sunHalo);
      });

      svg.querySelectorAll("circle").forEach(circle => {
        const r = parseFloat(circle.getAttribute("r") || "0");
        const fill = (circle.getAttribute("fill") || "").toLowerCase();
        const stroke = (circle.getAttribute("stroke") || "").toLowerCase();

        // Outer soft glow circle (r >= 12)
        if (r >= 12) {
          circle.setAttribute("fill", palette.sunHalo);
          circle.style.fill = palette.sunHalo;
        }
        // Main sun orb circle (r between 5 and 12, typically white-stroked)
        else if (r >= 5 || stroke === "#fff" || stroke === "#ffffff" || stroke === "white") {
          if (!fill.startsWith("url(")) {
            circle.setAttribute("fill", palette.sunCore);
            circle.style.fill = palette.sunCore;
          }
          circle.style.filter = `drop-shadow(0 0 8px ${palette.sunHalo})`;
        }
      });
    });
  }

  function applyZenTimeTheme(customDate) {
    if (__isApplyingTheme) return;
    __isApplyingTheme = true;
    try {
      injectThemeOverrideStyles();
      const palette = getPaletteForDate(customDate || new Date());

      document.documentElement.dataset.zenTheme = palette.key;
      setVarsOnTarget(document.documentElement, palette);
      if (document.body) {
        document.body.dataset.zenTheme = palette.key;
        setVarsOnTarget(document.body, palette);
      }

      syncSkySunOrb(palette);

      document.querySelectorAll("*").forEach(el => {
        if (el.children.length === 0 && typeof el.textContent === "string") {
          if (/(Balanced daylight|Fresh morning light|Warm golden sunset|Calm twilight night)/.test(el.textContent)) {
            el.textContent = el.textContent.replace(
              /(Balanced daylight|Fresh morning light|Warm golden sunset|Calm twilight night)/,
              palette.label
            );
          }
        }
      });

      const loginBtn = document.querySelector('button[type="submit"]');
      if (loginBtn && window.location.pathname.includes("login")) {
        loginBtn.style.setProperty("background", palette.accent, "important");
        loginBtn.style.setProperty("border-color", palette.accent, "important");
        loginBtn.style.setProperty("color", palette.accentInk, "important");
      }

      return palette;
    } finally {
      __isApplyingTheme = false;
    }
  }

  window.applyZenTimeTheme = applyZenTimeTheme;

  function initThemeObserver() {
    applyZenTimeTheme();
    if (document.body) {
      const observer = new MutationObserver(() => applyZenTimeTheme());
      observer.observe(document.body, {
        attributes: true,
        subtree: true,
        childList: true,
        attributeFilter: ["style", "class", "data-sky", "data-theme"]
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initThemeObserver);
  } else {
    initThemeObserver();
  }

  setInterval(() => applyZenTimeTheme(), 60000);
})();
