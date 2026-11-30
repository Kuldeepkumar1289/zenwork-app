/* frontend/js/zen_features.js — Unified UI for Zenwork Power Suite */
(() => {
  function getBaseUrl() {
    if (typeof API_BASE_URL !== "undefined" && API_BASE_URL) {
      return API_BASE_URL.replace(/\/$/, "");
    }
    if (window.API_BASE) {
      return window.API_BASE.replace(/\/$/, "");
    }
    const isLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
    return isLocal
      ? "http://127.0.0.1:8001/api/v1"
      : "https://zenwork-app.onrender.com/api/v1";
  }

  function resolveToken() {
    if (typeof getAuthToken === "function") {
      const t = getAuthToken();
      if (t) return t;
    }
    return (
      sessionStorage.getItem("zenwork_token") ||
      localStorage.getItem("zenwork_token") ||
      sessionStorage.getItem("access_token") ||
      localStorage.getItem("access_token") ||
      sessionStorage.getItem("token") ||
      localStorage.getItem("token") ||
      ""
    );
  }

  async function zenFetch(path, opts = {}) {
    if (typeof apiRequest === "function") {
      const method = (opts.method || "GET").toUpperCase();
      const body = opts.body ? JSON.parse(opts.body) : null;
      return await apiRequest(path, method, body);
    }

    const token = resolveToken();
    const res = await fetch(`${getBaseUrl()}${path}`, {
      ...opts,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opts.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || "Request failed");
    return data;
  }

  function injectLauncher() {
    if (document.getElementById("zenSuiteFab")) return;
    const fab = document.createElement("button");
    fab.id = "zenSuiteFab";
    fab.type = "button";
    fab.textContent = "Zen Power Suite";
    Object.assign(fab.style, {
      position: "fixed",
      right: "22px",
      bottom: "22px",
      zIndex: "9998",
      padding: "11px 18px",
      borderRadius: "999px",
      border: "1px solid rgba(15,23,42,0.12)",
      background: "var(--accent, #059669)",
      color: "#FFFFFF",
      fontWeight: "600",
      fontSize: "13px",
      letterSpacing: "0.01em",
      boxShadow: "0 10px 25px rgba(15,23,42,0.18)",
      cursor: "pointer",
    });
    fab.onclick = openZenSuiteModal;
    document.body.appendChild(fab);
  }

  async function openZenSuiteModal() {
    let modal = document.getElementById("zenSuiteModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "zenSuiteModal";
      Object.assign(modal.style, {
        position: "fixed",
        inset: "0",
        zIndex: "9999",
        background: "rgba(15, 23, 42, 0.45)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      });
      modal.onclick = (e) => {
        if (e.target === modal) modal.style.display = "none";
      };
      document.body.appendChild(modal);
    }

    modal.style.display = "flex";
    modal.innerHTML = `
      <div style="background:#FFFFFF;width:100%;max-width:880px;max-height:88vh;overflow:auto;border-radius:20px;padding:24px;box-shadow:0 24px 60px rgba(15,23,42,0.25);font-family:inherit;color:#0F172A;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #E2E8F0;padding-bottom:12px;margin-bottom:16px;">
          <div>
            <h2 style="margin:0;font-size:19px;">Zenwork Power Suite</h2>
            <p style="margin:3px 0 0;font-size:12px;color:#475569;">Deep Focus Mode | Live Workload Shield | Morning & EOD Pulse | Client Magic Links | Peer Kudos</p>
          </div>
          <button id="zenCloseBtn" style="border:1px solid #CBD5E1;background:#F8FAFC;border-radius:10px;padding:6px 14px;cursor:pointer;font-weight:600;font-size:12px;">Close</button>
        </div>
        <div id="zenSuiteBody" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(265px,1fr));gap:14px;">
          <div style="padding:14px;border:1px solid #E2E8F0;border-radius:14px;background:#F8FAFC;font-size:13px;">Loading live workspace intelligence...</div>
        </div>
      </div>
    `;
    document.getElementById("zenCloseBtn").onclick = () => (modal.style.display = "none");

    try {
      const [pulse, eod, capacity, kudosData, links] = await Promise.all([
        zenFetch("/zen/pulse/morning-digest"),
        zenFetch("/zen/pulse/eod-draft"),
        zenFetch("/zen/capacity"),
        zenFetch("/zen/kudos/leaderboard"),
        zenFetch("/zen/magic-links").catch(() => []),
      ]);

      const memberOptions = capacity
        .map((m) => `<option value="${m.user_id}">${m.full_name} (${m.workload_pct}% load | ${m.presence})</option>`)
        .join("");

      const capacityRows = capacity
        .map((m) => {
          const badgeColor =
            m.availability === "OVERLOADED"
              ? "#BE185D"
              : m.availability === "ON_LEAVE"
              ? "#92400E"
              : "#065F46";
          const focusTag = m.in_focus ? ` | Focus: ${m.focus_label}` : "";
          return `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid #E2E8F0;font-size:12px;">
              <div>
                <strong>${m.full_name}</strong>
                <div style="color:#64748B;">${m.presence}${focusTag}</div>
              </div>
              <span style="font-weight:700;color:${badgeColor};">${m.workload_pct}% (${m.active_tasks} tasks)</span>
            </div>
          `;
        })
        .join("");

      const topLeaders = kudosData.leaderboard
        .slice(0, 4)
        .map(
          (l, idx) => `
          <div style="display:flex;justify-content:space-between;font-size:12px;padding:6px 0;border-bottom:1px solid #E2E8F0;">
            <span>#${idx + 1} <strong>${l.full_name}</strong> (${l.on_time_streak} on-time streak)</span>
            <span style="font-weight:700;">${l.zen_points} pts</span>
          </div>
        `
        )
        .join("");

      const portalBaseUrl = window.location.href.split("?")[0].replace(/[^/]*$/, "portal.html");

      const linkRows = (links || [])
        .map((lk) => {
          const shareUrl = `${portalBaseUrl}?token=${encodeURIComponent(lk.token)}`;
          return `
            <div style="font-size:11px;padding:7px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:8px;margin-top:6px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
                <strong>${lk.title} (${lk.task_count} tasks)</strong>
                <a href="${shareUrl}" target="_blank" rel="noopener" style="color:#059669;font-weight:600;text-decoration:none;">Open Portal</a>
              </div>
              <code style="word-break:break-all;color:#0284C7;">${shareUrl}</code>
            </div>
          `;
        })
        .join("");

      document.getElementById("zenSuiteBody").innerHTML = `
        <div style="padding:14px;border:1px solid #E2E8F0;border-radius:14px;background:#F8FAFC;">
          <h3 style="margin:0 0 8px;font-size:14px;">1. Zen Deep Focus Mode</h3>
          <input id="zenFocusLabel" placeholder="Focus session label (e.g. API Security Sprint)" style="width:100%;padding:7px;border:1px solid #CBD5E1;border-radius:8px;margin-bottom:8px;font-size:12px;"/>
          <div style="display:flex;gap:6px;">
            <button id="zenStartFocus" style="flex:1;padding:7px;border:none;border-radius:8px;background:#059669;color:#FFFFFF;font-weight:600;cursor:pointer;font-size:12px;">Start 45m Focus</button>
            <button id="zenStopFocus" style="padding:7px 12px;border:1px solid #CBD5E1;border-radius:8px;background:#FFFFFF;cursor:pointer;font-size:12px;font-weight:600;">Stop</button>
          </div>
        </div>

        <div style="padding:14px;border:1px solid #E2E8F0;border-radius:14px;background:#F8FAFC;">
          <h3 style="margin:0 0 8px;font-size:14px;">2. Morning & Auto-EOD Pulse</h3>
          <p style="margin:0 0 6px;font-size:12px;color:#0369A1;font-weight:600;">${pulse.headline}</p>
          <textarea readonly rows="3" style="width:100%;padding:7px;border:1px solid #CBD5E1;border-radius:8px;font-size:11px;background:#FFFFFF;">${eod.auto_checkout_note}</textarea>
        </div>

        <div style="padding:14px;border:1px solid #E2E8F0;border-radius:14px;background:#F8FAFC;">
          <h3 style="margin:0 0 8px;font-size:14px;">3. Live Workload & Burnout Shield</h3>
          ${capacityRows || "<p style='font-size:12px;'>No members found.</p>"}
        </div>

        <div style="padding:14px;border:1px solid #E2E8F0;border-radius:14px;background:#F8FAFC;">
          <h3 style="margin:0 0 8px;font-size:14px;">4. Client Magic Progress Link</h3>
          <input id="zenMagicTitle" placeholder="Milestone title (e.g. Sprint 4 Client View)" style="width:100%;padding:7px;border:1px solid #CBD5E1;border-radius:8px;margin-bottom:6px;font-size:12px;"/>
          <button id="zenCreateMagic" style="width:100%;padding:7px;border:none;border-radius:8px;background:#2563EB;color:#FFFFFF;font-weight:600;cursor:pointer;font-size:12px;">Generate Zero-Login Link</button>
          ${linkRows}
        </div>

        <div style="padding:14px;border:1px solid #E2E8F0;border-radius:14px;background:#F8FAFC;grid-column:1/-1;">
          <h3 style="margin:0 0 8px;font-size:14px;">5. Peer Kudos & On-Time Streak Leaderboard</h3>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;">
            <div>${topLeaders}</div>
            <div>
              <select id="zenKudosUser" style="width:100%;padding:6px;border:1px solid #CBD5E1;border-radius:8px;margin-bottom:6px;font-size:12px;">${memberOptions}</select>
              <select id="zenKudosBadge" style="width:100%;padding:6px;border:1px solid #CBD5E1;border-radius:8px;margin-bottom:6px;font-size:12px;">
                <option value="BLOCKER_BUSTER">Badge: Blocker Buster</option>
                <option value="CLEAN_DELIVERY">Badge: Clean Delivery</option>
                <option value="FAST_REVIEWER">Badge: Fast Reviewer</option>
                <option value="TEAM_ANCHOR">Badge: Team Anchor</option>
              </select>
              <input id="zenKudosMsg" placeholder="Recognition note..." style="width:100%;padding:6px;border:1px solid #CBD5E1;border-radius:8px;margin-bottom:6px;font-size:12px;"/>
              <button id="zenSendKudos" style="width:100%;padding:7px;border:none;border-radius:8px;background:#7C3AED;color:#FFFFFF;font-weight:600;cursor:pointer;font-size:12px;">Send Kudos (+10 pts)</button>
            </div>
          </div>
        </div>
      `;

      document.getElementById("zenStartFocus").onclick = async () => {
        const label = document.getElementById("zenFocusLabel").value || "Deep Work Sprint";
        await zenFetch("/zen/focus/start", {
          method: "POST",
          body: JSON.stringify({ minutes: 45, label }),
        });
        openZenSuiteModal();
      };
      document.getElementById("zenStopFocus").onclick = async () => {
        await zenFetch("/zen/focus/stop", { method: "POST" });
        openZenSuiteModal();
      };
      document.getElementById("zenCreateMagic").onclick = async () => {
        const title = document.getElementById("zenMagicTitle").value || "Client Live Progress";
        await zenFetch("/zen/magic-links", {
          method: "POST",
          body: JSON.stringify({ title, expires_in_days: 7 }),
        });
        openZenSuiteModal();
      };
      document.getElementById("zenSendKudos").onclick = async () => {
        const receiver_id = Number(document.getElementById("zenKudosUser").value);
        const badge = document.getElementById("zenKudosBadge").value;
        const message = document.getElementById("zenKudosMsg").value || "Great teamwork!";
        await zenFetch("/zen/kudos", {
          method: "POST",
          body: JSON.stringify({ receiver_id, badge, message }),
        });
        openZenSuiteModal();
      };
    } catch (err) {
      document.getElementById("zenSuiteBody").innerHTML = `<div style="color:#BE185D;font-size:13px;">${err.message}</div>`;
    }
  }

  window.addEventListener("DOMContentLoaded", injectLauncher);
})();