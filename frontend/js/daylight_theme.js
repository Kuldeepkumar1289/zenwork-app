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
      headerSub: "#475569"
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
      headerSub: "#475569"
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
      headerSub: "#57534E"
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
      headerSub: "#CBD5E1"
    }
  };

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
      :root {
        --sky-top: #C6E6FF;
        --sky-mid: #DFF1FF;
        --sky-bottom: #F2F9FF;
        --accent: #0369A1;
        --accent-hover: #075985;
        --accent-soft: #E0F2FE;
        --accent-ink: #FFFFFF;
        --header-text: #0F172A;
        --header-sub: #475569;
      }

      html, body {
        background: linear-gradient(180deg, var(--sky-top) 0%, var(--sky-mid) 45%, var(--sky-bottom) 100%) fixed !important;
        transition: background 0.6s ease, color 0.4s ease;
      }

      /* Header & Sky Text Adaptation */
      #heroGreeting, #greetingText, #heroDate, #headerDate, #breadcrumbTitle {
        color: var(--header-text) !important;
      }
      .topbar-left, .topbar-left span {
        color: var(--header-sub) !important;
      }
      #topUserName {
        color: var(--header-text) !important;
      }
      #topUserRole {
        color: var(--header-sub) !important;
      }

      /* Unified Accent Across Buttons, Active Tabs & Badges */
      .btn-primary,
      .nav-item.is-active,
      .seg button.on,
      button[class*="bg-[#1E6B52]"],
      a[class*="bg-[#1E6B52]"] {
        background-color: var(--accent) !important;
        border-color: var(--accent) !important;
        color: var(--accent-ink) !important;
      }

      .btn-primary:hover,
      button[class*="bg-[#1E6B52]"]:hover {
        background-color: var(--accent-hover) !important;
      }

      [class*="bg-[#EBF3EF]"],
      [class*="bg-[#E6F4EA]"] {
        background-color: var(--accent-soft) !important;
      }

      [class*="text-[#1E6B52]"] {
        color: var(--accent) !important;
      }

      /* Keep dashboard attendance timer on a single line */
      #statHours {
        white-space: nowrap !important;
        font-size: clamp(1.25rem, 1.8vw, 1.65rem) !important;
      }
    `;
    document.head.appendChild(style);
  }

  function applyZenTimeTheme(customDate) {
    injectThemeOverrideStyles();
    const palette = getPaletteForDate(customDate || new Date());
    const root = document.documentElement;

    root.dataset.zenTheme = palette.key;
    root.style.setProperty("--sky-top", palette.skyTop);
    root.style.setProperty("--sky-mid", palette.skyMid);
    root.style.setProperty("--sky-bottom", palette.skyBottom);
    root.style.setProperty("--accent", palette.accent);
    root.style.setProperty("--accent-hover", palette.accentHover);
    root.style.setProperty("--accent-soft", palette.accentSoft);
    root.style.setProperty("--accent-ink", palette.accentInk);
    root.style.setProperty("--header-text", palette.headerText);
    root.style.setProperty("--header-sub", palette.headerSub);

    // Sync sky phase label if present on dashboard
    document.querySelectorAll("*").forEach(el => {
      if (el.children.length === 0 && typeof el.textContent === "string") {
        if (el.textContent.includes("Balanced daylight") ||
            el.textContent.includes("Fresh morning light") ||
            el.textContent.includes("Warm golden sunset") ||
            el.textContent.includes("Calm twilight night")) {
          el.textContent = el.textContent.replace(
            /(Balanced daylight|Fresh morning light|Warm golden sunset|Calm twilight night)/,
            palette.label
          );
        }
      }
    });

    // Sync login.html primary button if on login screen
    const loginBtn = document.querySelector('button[type="submit"]');
    if (loginBtn && window.location.pathname.includes("login")) {
      loginBtn.style.backgroundColor = palette.accent;
      loginBtn.style.borderColor = palette.accent;
      loginBtn.style.color = palette.accentInk;
    }

    return palette;
  }

  window.applyZenTimeTheme = applyZenTimeTheme;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => applyZenTimeTheme());
  } else {
    applyZenTimeTheme();
  }

  // Re-check every 60 seconds so theme shifts automatically as time passes
  setInterval(() => applyZenTimeTheme(), 60000);
})();
