/* theme.js — Every-Hour Day-to-Night & Weather Color Engine (High-Contrast Safe) */
window.DaylightTheme = (() => {
  let activeWeather = { label: "Clear Sky", isRainy: false, isCloudy: false, temp: null };
  let lastAppliedHour = null;

  const HOURLY_STOPS = [
    { hour: 0,  name: "Midnight Sapphire",   cycleLine: "Night mode | Calm focus hours",     isNight: true,  sky1: "#0F172A", sky2: "#1E3A8A", sky3: "#1E40AF", accent: "#2563EB", sun1: "#E2E8F0", sun2: "#60A5FA", t1Bg: "#DBEAFE", t1Ink: "#1E40AF", t2Bg: "#E0E7FF", t2Ink: "#3730A3", t3Bg: "#FCE7F3", t3Ink: "#BE185D" },
    { hour: 1,  name: "Late Night Indigo",   cycleLine: "Quiet night | Low distraction",     isNight: true,  sky1: "#131836", sky2: "#222A5C", sky3: "#2B3674", accent: "#3B82F6", sun1: "#E0E7FF", sun2: "#818CF8", t1Bg: "#DBEAFE", t1Ink: "#1D4ED8", t2Bg: "#E0E7FF", t2Ink: "#3730A3", t3Bg: "#FCE7F3", t3Ink: "#BE185D" },
    { hour: 2,  name: "Cosmic Indigo",       cycleLine: "Deep night | Quiet lunar arc",      isNight: true,  sky1: "#1E1B4B", sky2: "#312E81", sky3: "#4338CA", accent: "#4F46E5", sun1: "#EDE9FE", sun2: "#818CF8", t1Bg: "#E0E7FF", t1Ink: "#3730A3", t2Bg: "#EDE9FE", t2Ink: "#5B21B6", t3Bg: "#FFE4E6", t3Ink: "#BE123C" },
    { hour: 3,  name: "Velvet Night Plum",   cycleLine: "Still hours | Late night focus",    isNight: true,  sky1: "#251447", sky2: "#3F1D6B", sky3: "#5B218A", accent: "#7C3AED", sun1: "#F3E8FF", sun2: "#A78BFA", t1Bg: "#EDE9FE", t1Ink: "#5B21B6", t2Bg: "#F3E8FF", t2Ink: "#6B21A8", t3Bg: "#FCE7F3", t3Ink: "#9D174D" },
    { hour: 4,  name: "Pre-Dawn Twilight",   cycleLine: "Early dawn | Preparing for sunrise",isNight: true,  sky1: "#2E1065", sky2: "#581C87", sky3: "#831843", accent: "#A21CAF", sun1: "#FAE8FF", sun2: "#E879F9", t1Bg: "#FAE8FF", t1Ink: "#86198F", t2Bg: "#FCE7F3", t2Ink: "#9D174D", t3Bg: "#FFEDD5", t3Ink: "#C2410C" },
    { hour: 5,  name: "First Light Rose",    cycleLine: "First light | Dawn approaching",    isNight: true,  sky1: "#3B154A", sky2: "#6B2158", sky3: "#9D2454", accent: "#C026D3", sun1: "#FCE7F3", sun2: "#F472B6", t1Bg: "#FCE7F3", t1Ink: "#9D174D", t2Bg: "#FAE8FF", t2Ink: "#86198F", t3Bg: "#FFEDD5", t3Ink: "#C2410C" },
    { hour: 6,  name: "Crisp Coral Sunrise", cycleLine: "Morning flow | Sunrise to noon",    isNight: false, sky1: "#FDBA74", sky2: "#FED7AA", sky3: "#FFFBEB", accent: "#D97706", sun1: "#FEF08A", sun2: "#F59E0B", t1Bg: "#FEF3C7", t1Ink: "#92400E", t2Bg: "#FFEDD5", t2Ink: "#C2410C", t3Bg: "#FCE7F3", t3Ink: "#9D174D" },
    { hour: 7,  name: "Warm Sunrise Glow",   cycleLine: "Early morning | Fresh start",       isNight: false, sky1: "#FCD34D", sky2: "#FDE68A", sky3: "#FFFBEB", accent: "#D97706", sun1: "#FEF9C3", sun2: "#F59E0B", t1Bg: "#FEF3C7", t1Ink: "#92400E", t2Bg: "#FFEDD5", t2Ink: "#9A3412", t3Bg: "#DCFCE7", t3Ink: "#166534" },
    { hour: 8,  name: "Bright Morning Gold", cycleLine: "Morning flow | Fresh daylight",     isNight: false, sky1: "#FDE047", sky2: "#FEF08A", sky3: "#FEFCE8", accent: "#CA8A04", sun1: "#FEF9C3", sun2: "#EAB308", t1Bg: "#FEF9C3", t1Ink: "#854D0E", t2Bg: "#FFEDD5", t2Ink: "#9A3412", t3Bg: "#DCFCE7", t3Ink: "#166534" },
    { hour: 9,  name: "Mint Morning Sun",    cycleLine: "Morning sprint | Crisp clarity",    isNight: false, sky1: "#A7F3D0", sky2: "#D1FAE5", sky3: "#F0FDF4", accent: "#15803D", sun1: "#FEF08A", sun2: "#F59E0B", t1Bg: "#DCFCE7", t1Ink: "#166534", t2Bg: "#FEF3C7", t2Ink: "#92400E", t3Bg: "#E0F2FE", t3Ink: "#075985" },
    { hour: 10, name: "Sunlit Spring Sky",   cycleLine: "Mid-morning | Bright clear sky",    isNight: false, sky1: "#6EE7B7", sky2: "#A7F3D0", sky3: "#ECFDF5", accent: "#059669", sun1: "#FDE047", sun2: "#F59E0B", t1Bg: "#D1FAE5", t1Ink: "#065F46", t2Bg: "#FEF3C7", t2Ink: "#92400E", t3Bg: "#E0F2FE", t3Ink: "#075985" },
    { hour: 11, name: "Aqua Late Morning",   cycleLine: "Pre-noon | High focus window",    isNight: false, sky1: "#67E8F9", sky2: "#A5F3FC", sky3: "#F0FDFA", accent: "#0D9488", sun1: "#FEF08A", sun2: "#F59E0B", t1Bg: "#CCFBF1", t1Ink: "#115E59", t2Bg: "#E0F2FE", t2Ink: "#075985", t3Bg: "#FEF3C7", t3Ink: "#92400E" },
    { hour: 12, name: "High Noon Crystal",   cycleLine: "Peak daylight | Noon sun",          isNight: false, sky1: "#38BDF8", sky2: "#7DD3FC", sky3: "#F0F9FF", accent: "#0284C7", sun1: "#FEF08A", sun2: "#F59E0B", t1Bg: "#E0F2FE", t1Ink: "#075985", t2Bg: "#FEF3C7", t2Ink: "#92400E", t3Bg: "#DCFCE7", t3Ink: "#166534" },
    { hour: 13, name: "Midday Sky Blue",     cycleLine: "Afternoon kick-off | Clear sky",    isNight: false, sky1: "#4CC3FA", sky2: "#89D7FC", sky3: "#F0F9FF", accent: "#0369A1", sun1: "#FEF08A", sun2: "#F59E0B", t1Bg: "#E0F2FE", t1Ink: "#075985", t2Bg: "#FEF3C7", t2Ink: "#92400E", t3Bg: "#FCE7F3", t3Ink: "#9D174D" },
    { hour: 14, name: "Vivid Afternoon Azure",cycleLine:"Peak daylight | Afternoon sprint",  isNight: false, sky1: "#60A5FA", sky2: "#93C5FD", sky3: "#EFF6FF", accent: "#2563EB", sun1: "#FEF08A", sun2: "#F59E0B", t1Bg: "#DBEAFE", t1Ink: "#1E40AF", t2Bg: "#FEF3C7", t2Ink: "#92400E", t3Bg: "#E0E7FF", t3Ink: "#3730A3" },
    { hour: 15, name: "Afternoon Royal Blue",cycleLine:"Mid-afternoon | Steady momentum",   isNight: false, sky1: "#79B4FC", sky2: "#A9CCFD", sky3: "#F3F7FF", accent: "#1D4ED8", sun1: "#FDE68A", sun2: "#F59E0B", t1Bg: "#DBEAFE", t1Ink: "#1E3A8A", t2Bg: "#FEF3C7", t2Ink: "#92400E", t3Bg: "#E0E7FF", t3Ink: "#3730A3" },
    { hour: 16, name: "Breezy Cobalt Sky",   cycleLine: "Late afternoon | Steady focus",     isNight: false, sky1: "#93C5FD", sky2: "#BFDBFE", sky3: "#F8FAFC", accent: "#1D4ED8", sun1: "#FDE68A", sun2: "#F97316", t1Bg: "#DBEAFE", t1Ink: "#1E3A8A", t2Bg: "#FEF3C7", t2Ink: "#92400E", t3Bg: "#FCE7F3", t3Ink: "#9D174D" },
    { hour: 17, name: "Warm Amber Dusk",     cycleLine: "Late day | Wrap-up & review",       isNight: false, sky1: "#FDBA74", sky2: "#FDE68A", sky3: "#FFF7ED", accent: "#C2410C", sun1: "#FEF08A", sun2: "#EA580C", t1Bg: "#FFEDD5", t1Ink: "#9A3412", t2Bg: "#FEF3C7", t2Ink: "#92400E", t3Bg: "#FCE7F3", t3Ink: "#9D174D" },
    { hour: 18, name: "Golden Hour Sunset",  cycleLine: "Golden hour | Wrapping up the day", isNight: false, sky1: "#FDA4AF", sky2: "#FED7AA", sky3: "#FFF1F2", accent: "#E11D48", sun1: "#FDE68A", sun2: "#F43F5E", t1Bg: "#FFE4E6", t1Ink: "#9F1239", t2Bg: "#FFEDD5", t2Ink: "#9A3412", t3Bg: "#FAE8FF", t3Ink: "#86198F" },
    { hour: 19, name: "Twilight Orchid",     cycleLine: "Evening dusk | Winding down",       isNight: true,  sky1: "#581C87", sky2: "#7E22CE", sky3: "#9333EA", accent: "#A855F7", sun1: "#F5D0FE", sun2: "#E879F9", t1Bg: "#F3E8FF", t1Ink: "#6B21A8", t2Bg: "#FCE7F3", t2Ink: "#9D174D", t3Bg: "#E0E7FF", t3Ink: "#3730A3" },
    { hour: 20, name: "Electric Dusk Violet",cycleLine: "Evening dusk | Winding down",       isNight: true,  sky1: "#4C1D95", sky2: "#6D28D9", sky3: "#7E22CE", accent: "#7C3AED", sun1: "#F5D0FE", sun2: "#C084FC", t1Bg: "#F3E8FF", t1Ink: "#6B21A8", t2Bg: "#FCE7F3", t2Ink: "#9D174D", t3Bg: "#E0E7FF", t3Ink: "#3730A3" },
    { hour: 21, name: "Evening Cobalt",      cycleLine: "Night shift | Calm wrap-up",        isNight: true,  sky1: "#2E1E6B", sky2: "#3B288A", sky3: "#4338CA", accent: "#4F46E5", sun1: "#E0E7FF", sun2: "#818CF8", t1Bg: "#E0E7FF", t1Ink: "#3730A3", t2Bg: "#EDE9FE", t2Ink: "#5B21B6", t3Bg: "#FCE7F3", t3Ink: "#BE185D" },
    { hour: 22, name: "Starlight Night Blue",cycleLine: "Night mode | Calm focus hours",     isNight: true,  sky1: "#172554", sky2: "#1E3A8A", sky3: "#1D4ED8", accent: "#1D4ED8", sun1: "#BAE6FD", sun2: "#38BDF8", t1Bg: "#DBEAFE", t1Ink: "#1E3A8A", t2Bg: "#E0F2FE", t2Ink: "#075985", t3Bg: "#EDE9FE", t3Ink: "#5B21B6" },
    { hour: 23, name: "Midnight Navy",       cycleLine: "Late evening | Quiet focus",        isNight: true,  sky1: "#121D3D", sky2: "#1B2E66", sky3: "#1E3A8A", accent: "#2563EB", sun1: "#BAE6FD", sun2: "#60A5FA", t1Bg: "#DBEAFE", t1Ink: "#1E40AF", t2Bg: "#E0E7FF", t2Ink: "#3730A3", t3Bg: "#FCE7F3", t3Ink: "#BE185D" }
  ];

  function setWeather(weatherObj) {
    if (weatherObj) {
      activeWeather = { ...activeWeather, ...weatherObj };
      apply(new Date().getHours(), true);
    }
  }

  function getPalette(hourFloat = new Date().getHours()) {
    const h = Math.floor(((Number(hourFloat) % 24) + 24) % 24);
    const stop = HOURLY_STOPS[h] || HOURLY_STOPS[12];
    const isNight = h >= 19 || h < 6;

    // Keep true hourly sky & sun/moon colors; only annotate cycleLine when raining
    const cycleLine = (!isNight && activeWeather.isRainy)
      ? `Rainy breeze | ${stop.cycleLine.split("|")[1]?.trim() || "Cozy indoor focus"}`
      : stop.cycleLine;

    return { ...stop, hour: h, isNight, cycleLine, accentInk: "#FFFFFF" };
  }


  function ensureGlobalContrastStyles() {
    let style = document.getElementById("zenGlobalContrastGuard");
    if (!style) {
      style = document.createElement("style");
      style.id = "zenGlobalContrastGuard";
      document.head.appendChild(style);
    }
    style.textContent = `
      html, body { max-width: 100%; overflow-x: hidden; }

      /* === DAYLIGHT THEME (body:not(.is-night)): Crisp dark text everywhere === */
      body:not(.is-night),
      body:not(.is-night) h1,
      body:not(.is-night) h2,
      body:not(.is-night) h3,
      body:not(.is-night) .brand,
      body:not(.is-night) .brand span,
      body:not(.is-night) .kicker,
      body:not(.is-night) #heroGreeting,
      body:not(.is-night) #heroDate,
      body:not(.is-night) #heroTime,
      body:not(.is-night) .crumb,
      body:not(.is-night) .crumb b,
      body:not(.is-night) #topUserName {
        color: #0F172A !important;
        text-shadow: none !important;
      }
      body:not(.is-night) .muted,
      body:not(.is-night) [class*="muted"],
      body:not(.is-night) #heroSubtitle,
      body:not(.is-night) #cycleStatusLabel,
      body:not(.is-night) #topUserRole,
      body:not(.is-night) small {
        color: #334155 !important;
        opacity: 1 !important;
        text-shadow: none !important;
      }

      /* === NIGHT / EVENING THEME (body.is-night): White only over dark sky === */
      body.is-night h1,
      body.is-night .brand,
      body.is-night .brand span,
      body.is-night .kicker,
      body.is-night #heroGreeting,
      body.is-night #heroDate,
      body.is-night #heroTime,
      body.is-night #cycleStatusLabel,
      body.is-night .crumb,
      body.is-night .crumb b,
      body.is-night #topUserName,
      body.is-night #topUserRole {
        color: #FFFFFF !important;
        text-shadow: 0 1px 4px rgba(15, 23, 42, 0.45);
      }
      body.is-night p,
      body.is-night .muted,
      body.is-night [class*="muted"] {
        color: rgba(255, 255, 255, 0.92) !important;
        opacity: 1 !important;
        text-shadow: 0 1px 3px rgba(15, 23, 42, 0.35);
      }

      /* === LIGHT / GLASS CARDS & SIDEBAR (BOTH DAY & NIGHT): Always dark readable ink === */
      aside.sidebar,
      aside.sidebar .brand,
      aside.sidebar .brand span,
      aside.sidebar #sidebarCompanyName,
      aside.sidebar .nav-item:not(.is-active),
      aside.sidebar .promo b,
      aside.sidebar .promo span,
      .glass,
      .auth-card,
      .feature-card,
      .bg-white,
      .card,
      .stat,
      .kpi,
      .modal-box,
      [class*="rounded-3xl"],
      [class*="rounded-2xl"]:not(.brand-mark) {
        color: #0F172A !important;
      }

      .glass h1, .glass h2, .glass h3, .glass b, .glass strong, .glass label,
      .auth-card h1, .auth-card h2, .auth-card h3, .auth-card b, .auth-card strong, .auth-card label,
      .feature-card b, .feature-card strong,
      .bg-white h1, .bg-white h2, .bg-white h3, .bg-white b, .bg-white strong, .bg-white label,
      .card h1, .card h2, .card h3, .card b, .card strong, .card label,
      .stat b, .kpi b,
      .modal-box h1, .modal-box h2, .modal-box h3, .modal-box b, .modal-box label {
        color: #0F172A !important;
        text-shadow: none !important;
      }

      .glass p, .glass small, .glass .muted, .glass [class*="muted"],
      .auth-card p, .auth-card small, .auth-card .muted, .auth-card [class*="muted"],
      .feature-card small, .feature-card p,
      .bg-white p, .bg-white small, .bg-white .muted,
      .card p, .card small, .card .muted,
      .stat span, .stat small, .kpi span, .kpi small,
      .modal-box p, .modal-box small,
      aside.sidebar small, aside.sidebar p {
        color: #475569 !important;
        opacity: 1 !important;
        text-shadow: none !important;
      }

      /* Keep white text on primary filled buttons and active nav pills */
      .btn-primary,
      button[type="submit"],
      .nav-item.is-active,
      .brand-mark {
        color: #FFFFFF !important;
        text-shadow: none !important;
      }

      body.is-night #timeOutput {
        background: rgba(15, 23, 42, 0.72) !important;
        color: #FFFFFF !important;
        border: 1px solid rgba(255, 255, 255, 0.35) !important;
        text-shadow: none !important;
      }
    `;
  }

  function apply(hourFloat = new Date().getHours(), force = false) {
    ensureGlobalContrastStyles();
    const p = getPalette(hourFloat);
    if (!force && lastAppliedHour === p.hour) return p;

    const root = document.documentElement.style;

    // Guaranteed high-contrast text & glass tokens
    root.setProperty("--ink", "#0F172A");
    root.setProperty("--muted", "#475569");
    root.setProperty("--line", "rgba(15, 23, 42, 0.12)");
    root.setProperty("--glass", "rgba(255, 255, 255, 0.88)");

    root.setProperty("--bg1", p.sky1);
    root.setProperty("--bg2", p.sky3);
    root.setProperty("--sky-top", p.sky1);
    root.setProperty("--sky-bot", p.sky3);
    root.setProperty("--accent", p.accent);
    root.setProperty("--accent-ink", p.accentInk);
    root.setProperty("--sun", p.sun2);

    root.setProperty("--tone-1-bg", p.t1Bg);
    root.setProperty("--tone-1-ink", p.t1Ink);
    root.setProperty("--tone-2-bg", p.t2Bg);
    root.setProperty("--tone-2-ink", p.t2Ink);
    root.setProperty("--tone-3-bg", p.t3Bg);
    root.setProperty("--tone-3-ink", p.t3Ink);

    document.body.classList.toggle("is-night", p.isNight);

    const bgValue = p.isNight
      ? `radial-gradient(ellipse 100% 390px at 50% 0%, ${p.sky1} 0%, ${p.sky2} 55%, transparent 92%), linear-gradient(180deg, ${p.sky1} 0%, ${p.sky2} 340px, #EEF2FF 520px, #F8FAFC 100%)`
      : `radial-gradient(ellipse 105% 380px at 50% 0%, ${p.sky1} 0%, transparent 78%), linear-gradient(160deg, ${p.sky1} 0%, ${p.sky2} 30%, ${p.sky3} 65%, #F8FAFC 100%)`;

    document.body.style.setProperty("background", bgValue, "important");

    // Keep login.html buttons & links synced to the exact same hourly accent
    if (window.location.pathname.includes("login")) {
      const submitBtn = document.querySelector('button[type="submit"]');
      if (submitBtn) {
        submitBtn.style.setProperty("background", p.accent, "important");
        submitBtn.style.setProperty("border-color", p.accent, "important");
        submitBtn.style.setProperty("color", p.accentInk, "important");
      }
      document.querySelectorAll("a").forEach(a => {
        a.style.setProperty("color", p.accent, "important");
      });
    }

    lastAppliedHour = p.hour;
    return p;
  }

  function syncHourly() {
    apply(new Date().getHours(), false);
  }

  if (typeof window !== "undefined") {
    window.addEventListener("DOMContentLoaded", () => {
      apply(new Date().getHours(), true);
      setInterval(syncHourly, 60 * 1000);
    });
  }

  return { STOPS: HOURLY_STOPS, HOURLY_STOPS, getPalette, setWeather, apply, syncHourly, getWeather: () => activeWeather };
})();
