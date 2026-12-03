// 1. Central API endpoint map
const API = {
  analytics: "/analytics/scorecard",
  orgTree:   "/users/org-tree",
  queries:   "/queries/",
  notices:   "/communications/",
  events:    "/events/"
};

// 2. Section Registry: maps sidebar tab names -> render functions
const SECTION_RENDERERS = {};
function registerSection(name, renderFn) {
  if (name === "organization" && typeof window.renderOrganizationSection === "function") {
    SECTION_RENDERERS[name] = window.renderOrganizationSection;
    return;
  }
  SECTION_RENDERERS[name] = renderFn;
}

// 3. Security & Formatting Helpers
function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );
}

function initials(name) {
  return String(name || "?").trim().split(/\s+/).map(p => p[0]).join("").slice(0, 2).toUpperCase();
}

function fmtDate(value, opts = { month: "short", day: "numeric" }) {
  return value ? new Date(value).toLocaleDateString("en-US", opts) : "—";
}

function fmtTime(value) {
  return value ? new Date(value).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "";
}

function sameDay(a, b) {
  return a && b && a.toDateString() === b.toDateString();
}

function inDays(n, hour = 10) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

function evStart(e) {
  const v = e?.starts_at || e?.start_time || e?.date;
  return v ? new Date(v) : null;
}

async function fetchOr(endpoint, fallback) {
  try {
    return (await apiRequest(endpoint)) ?? fallback;
  } catch (err) {
    return fallback;
  }
}

window.flattenOrgTree = window.flattenOrgTree || function(nodes, out = []) {
  for (const node of nodes || []) {
    out.push(node);
    if (Array.isArray(node.subordinates) && node.subordinates.length) {
      window.flattenOrgTree(node.subordinates, out);
    }
  }
  return out;
};

// Shared Clickable Contact Buttons Helper (Email, WhatsApp, Optional LinkedIn)
window.buildContactActionsHtml = function(person) {
  if (!person) return "";
  const emailHref = person.email ? `mailto:${encodeURIComponent(person.email)}` : "";

  let waHref = "";
  if (person.whatsapp_number) {
    let digits = String(person.whatsapp_number).replace(/\D/g, "");
    if (digits.startsWith("00")) digits = digits.slice(2);
    if (digits.length === 10 && /^[6-9]/.test(digits)) digits = `91${digits}`;
    if (digits) {
      const first = String(person.full_name || "").split(" ")[0];
      waHref = `https://wa.me/${digits}?text=${encodeURIComponent(`Hi ${first}, connecting from Zenwork!`)}`;
    }
  }

  let liHref = "";
  if (person.linkedin_url) {
    const raw = String(person.linkedin_url).trim();
    if (raw) liHref = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  }

  return `
    <div class="flex items-center gap-1.5 flex-wrap">
      ${emailHref ? `<a href="${emailHref}" onclick="event.stopPropagation()" title="Email ${esc(person.email)}"
        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#F8FAFC] hover:bg-[#EEF2F6] text-gray-800 border border-[#CBD5E1] transition whitespace-nowrap">
        <span>✉</span><span>Email</span>
      </a>` : ""}
      ${waHref ? `<a href="${waHref}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" title="Chat on WhatsApp (${esc(person.whatsapp_number)})"
        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#DCFCE7] hover:bg-[#BBF7D0] text-[#166534] border border-[#86EFAC] transition whitespace-nowrap">
        <span>💬</span><span>WhatsApp</span>
      </a>` : ""}
      ${liHref ? `<a href="${esc(liHref)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" title="Open LinkedIn Profile"
        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] border border-[#BFDBFE] transition whitespace-nowrap">
        <span class="font-bold">in</span><span>LinkedIn</span>
      </a>` : ""}
    </div>
  `;
};

// 4. Shared Live Teammate Status & Custom Employee ID Helper
window.LivePresence = (() => {
  let usersById = {};
  let statusById = {};
  let lastLoadedAt = 0;

  async function refresh(force = false) {
    if (!force && Date.now() - lastLoadedAt < 15000 && Object.keys(usersById).length) {
      return { usersById, statusById };
    }
    const [tree, statuses] = await Promise.all([
      fetchOr(API.orgTree, []),
      fetchOr("/attendance/team/live-status", {})
    ]);
    const list = window.flattenOrgTree(Array.isArray(tree) ? tree : []);
    const nextUsers = {};
    for (const u of list) nextUsers[String(u.id)] = u;
    usersById = nextUsers;
    statusById = statuses || {};

    if (typeof currentUser !== "undefined" && currentUser && typeof todayAttendance !== "undefined" && todayAttendance) {
      const uid = String(currentUser.id);
      if (todayAttendance.punch_in && !todayAttendance.punch_out) {
        statusById[uid] = {
          ...(statusById[uid] || {}),
          state: "CHECKED_IN",
          label: "Checked in",
          punch_in: todayAttendance.punch_in
        };
      } else if (todayAttendance.punch_out) {
        statusById[uid] = {
          ...(statusById[uid] || {}),
          state: "CHECKED_OUT",
          label: `Checked out (${todayAttendance.total_hours || 0}h)`,
          punch_in: todayAttendance.punch_in
        };
      }
    }
    lastLoadedAt = Date.now();
    return { usersById, statusById };
  }

  function getUser(userId) {
    return usersById[String(userId)] || null;
  }

  function formatId(personOrId) {
    if (!personOrId) return "";
    if (typeof personOrId === "object") {
      return personOrId.employee_code ? String(personOrId.employee_code) : `#${personOrId.id}`;
    }
    const u = getUser(personOrId);
    return u?.employee_code ? String(u.employee_code) : `#${personOrId}`;
  }

  function formatNameWithId(personOrId, fallbackPrefix = "User") {
    if (!personOrId) return "Unassigned";
    const u = typeof personOrId === "object" ? personOrId : getUser(personOrId);
    if (!u) return `${fallbackPrefix} #${personOrId}`;
    const code = u.employee_code ? ` (${u.employee_code})` : ` (#${u.id})`;
    return `${u.full_name}${code}`;
  }

  function getStatus(userId) {
    return statusById[String(userId)] || { state: "NOT_CHECKED_IN", label: "Not checked in" };
  }

  function badgeHtml(userId, compact = false) {
    const st = getStatus(userId);
    const styles = {
      CHECKED_IN:     "background:#DCFCE7;color:#166534;border:1px solid #86EFAC;",
      CHECKED_OUT:    "background:#E0F2FE;color:#075985;border:1px solid #7DD3FC;",
      WFH:            "background:#F3E8FF;color:#6B21A8;border:1px solid #D8B4FE;",
      ON_LEAVE:       "background:#FEF3C7;color:#92400E;border:1px solid #FDE68A;",
      NOT_CHECKED_IN: "background:#F1F5F9;color:#475569;border:1px solid #CBD5E1;"
    };
    const dots = {
      CHECKED_IN: "#16A34A",
      CHECKED_OUT: "#0284C7",
      WFH: "#9333EA",
      ON_LEAVE: "#D97706",
      NOT_CHECKED_IN: "#94A3B8"
    };
    let timeSuffix = "";
    if (!compact && st.state === "CHECKED_IN" && st.punch_in) {
      const iso = st.punch_in.endsWith("Z") ? st.punch_in : st.punch_in + "Z";
      const tStr = new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      timeSuffix = ` (${tStr})`;
    }
    const modeTag = (!compact && st.state === "CHECKED_IN" && st.mode === "WFH") ? " • WFH" : "";
    const pad = compact ? "2px 8px;font-size:10px;" : "4px 10px;font-size:11px;";
    return `<span style="display:inline-flex;align-items:center;gap:5px;padding:${pad}border-radius:999px;font-weight:600;white-space:nowrap;${styles[st.state] || styles.NOT_CHECKED_IN}">
      <span style="width:6px;height:6px;border-radius:999px;background:${dots[st.state] || "#94A3B8"};"></span>
      ${esc(st.label)}${timeSuffix}${modeTag}
    </span>`;
  }

  return { refresh, getUser, formatId, formatNameWithId, getStatus, badgeHtml };
})();

// 5. Structured Organization, Role Structure & Interactive Reporting Tree
const ZEN_ROLE_TIERS = [
  { key: "ADMIN",     label: "Super Admin",     desc: "Workspace owner & full control",   badge: "bg-amber-50 text-amber-800 border-amber-200" },
  { key: "HR",        label: "HR",              desc: "Leave/WFH & people operations",    badge: "bg-purple-50 text-purple-800 border-purple-200" },
  { key: "MANAGER",   label: "Manager",         desc: "Department head & approvals",      badge: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  { key: "TEAM_LEAD", label: "Team Lead",       desc: "Squad lead & task review",         badge: "bg-blue-50 text-blue-800 border-blue-200" },
  { key: "MEMBER",    label: "Member",          desc: "Core team contributor",            badge: "bg-gray-100 text-gray-800 border-gray-200" },
  { key: "INTERN",    label: "Intern",          desc: "Trainee & learning track",         badge: "bg-slate-50 text-slate-700 border-slate-200" }
];

let __orgRoleFilter = "ALL";
let __orgSearchQuery = "";
let __orgCachedTree = [];

window.toggleOrgBranch = function(nodeId) {
  const box = document.getElementById(`org-children-${nodeId}`);
  const arrow = document.getElementById(`org-arrow-${nodeId}`);
  if (!box) return;
  const isHidden = box.classList.toggle("hidden");
  if (arrow) arrow.textContent = isHidden ? "▸" : "▾";
};

window.expandAllOrgBranches = function(expand) {
  document.querySelectorAll("[id^='org-children-']").forEach(el => {
    el.classList.toggle("hidden", !expand);
  });
  document.querySelectorAll("[id^='org-arrow-']").forEach(el => {
    el.textContent = expand ? "▾" : "▸";
  });
};

window.setOrgRoleFilter = function(roleKey) {
  __orgRoleFilter = roleKey;
  renderOrgTreeBody();
};

window.setOrgSearchFilter = function(q) {
  __orgSearchQuery = String(q || "").trim().toLowerCase();
  renderOrgTreeBody();
};

function _orgNodeMatchesFilter(node) {
  const roleOk = __orgRoleFilter === "ALL" || node.role_tier === __orgRoleFilter;
  const q = __orgSearchQuery;
  const textOk = !q ||
    String(node.full_name || "").toLowerCase().includes(q) ||
    String(node.designation || "").toLowerCase().includes(q) ||
    String(node.email || "").toLowerCase().includes(q) ||
    String(node.employee_code || "").toLowerCase().includes(q) ||
    String(node.role_tier || "").toLowerCase().includes(q);
  return roleOk && textOk;
}

function _filterTreeKeepAncestors(nodes) {
  const out = [];
  for (const n of nodes || []) {
    const filteredSubs = _filterTreeKeepAncestors(n.subordinates || []);
    if (_orgNodeMatchesFilter(n) || filteredSubs.length > 0) {
      out.push({ ...n, subordinates: filteredSubs });
    }
  }
  return out;
}

function _renderOrgNodeCard(node, depth = 0, parentName = "") {
  const tierMeta = ZEN_ROLE_TIERS.find(r => r.key === node.role_tier) || ZEN_ROLE_TIERS[4];
  const empCode = node.employee_code || `#${node.id}`;
  const isSelf = typeof currentUser !== "undefined" && currentUser && currentUser.id === node.id;
  const hasSubs = Array.isArray(node.subordinates) && node.subordinates.length > 0;
  const highlighted = (__orgRoleFilter !== "ALL" || __orgSearchQuery) && _orgNodeMatchesFilter(node);

  const avatarHtml = node.avatar_url && typeof resolveAvatarSrc === "function"
    ? `<img src="${resolveAvatarSrc(node.avatar_url)}" alt="" onerror="this.parentElement.textContent='${initials(node.full_name)}'" class="w-full h-full object-cover">`
    : initials(node.full_name);

  const liveBadge = window.LivePresence ? window.LivePresence.badgeHtml(node.id, true) : "";
  const contactsHtml = window.buildContactActionsHtml(node);

  return `
    <div class="${depth > 0 ? "mt-2.5" : "mt-3 first:mt-0"}">
      <div class="p-3.5 sm:p-4 rounded-2xl border ${highlighted ? "border-[#1E6B52] bg-[#F4FBF8]" : "border-[#E6ECE8] bg-white"} hover:border-[#B7CFC3] transition">
        <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <!-- Left: Expand Toggle + Avatar + Identity -->
          <div class="flex items-start sm:items-center gap-3 min-w-0">
            ${hasSubs ? `
              <button type="button" onclick="toggleOrgBranch(${node.id})" title="Expand / Collapse direct reports"
                class="w-7 h-7 rounded-lg border border-[#DCE5DF] bg-[#F8FAFC] hover:bg-[#EBF3EF] text-gray-700 font-bold text-xs flex items-center justify-center shrink-0 cursor-pointer">
                <span id="org-arrow-${node.id}">▾</span>
              </button>
            ` : ""}

            <div class="w-11 h-11 rounded-xl bg-[#1E6B52] text-white font-bold text-sm flex items-center justify-center shrink-0 overflow-hidden">
              ${avatarHtml}
            </div>

            <div class="min-w-0 space-y-1">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="text-sm font-semibold text-gray-900">${esc(node.full_name)}</span>
                <span class="font-mono text-[10px] font-semibold px-2 py-0.5 rounded-md bg-gray-100 text-gray-600">${esc(empCode)}</span>
                <span class="px-2.5 py-0.5 rounded-md border text-[10px] font-semibold ${tierMeta.badge}">${esc(tierMeta.label)}</span>
                ${isSelf ? `<span class="px-2 py-0.5 rounded-md bg-[#E6F4EA] text-[#1E6B52] text-[10px] font-semibold">You</span>` : ""}
              </div>

              <div class="flex items-center gap-2 flex-wrap text-xs text-gray-500">
                <span>${esc(node.designation || tierMeta.label)}</span>
                ${parentName ? `<span class="text-gray-300">•</span><span class="text-[11px] text-gray-500">Reports to <strong class="text-gray-700">${esc(parentName)}</strong></span>` : `<span class="text-gray-300">•</span><span class="text-[11px] font-medium text-[#1E6B52]">Top Leadership</span>`}
                ${hasSubs ? `<span class="text-gray-300">•</span><span class="text-[11px] font-semibold text-gray-600">${node.subordinates.length} direct report${node.subordinates.length > 1 ? "s" : ""}</span>` : ""}
              </div>
            </div>
          </div>

          <!-- Right: Live Status + Clickable Contacts -->
          <div class="flex flex-wrap items-center gap-2 lg:justify-end ${hasSubs ? 'pl-10 lg:pl-0' : 'pl-14 lg:pl-0'}">
            ${liveBadge}
            ${contactsHtml}
          </div>
        </div>
      </div>

      ${hasSubs ? `
        <div id="org-children-${node.id}" class="ml-5 sm:ml-8 pl-3.5 sm:pl-5 border-l-2 border-[#C5D8CE]">
          ${node.subordinates.map(child => _renderOrgNodeCard(child, depth + 1, node.full_name)).join("")}
        </div>
      ` : ""}
    </div>
  `;
}

function renderOrgTreeBody() {
  const tierBar = document.getElementById("orgRoleStructureBar");
  const treeHost = document.getElementById("orgReportingTreeHost");
  if (!tierBar || !treeHost) return;

  const flatAll = window.flattenOrgTree(__orgCachedTree);
  const hasDirectReports = flatAll.some(m => Array.isArray(m.subordinates) && m.subordinates.length > 0);
  document.getElementById("orgTreeControls")?.classList.toggle("hidden", !hasDirectReports);
  const hasDirectReports = flatAll.some(m => Array.isArray(m.subordinates) && m.subordinates.length > 0);
  document.getElementById("orgTreeControls")?.classList.toggle("hidden", !hasDirectReports);
  const counts = {};
  for (const m of flatAll) {
    counts[m.role_tier] = (counts[m.role_tier] || 0) + 1;
  }

  tierBar.innerHTML = `
    <button type="button" onclick="setOrgRoleFilter('ALL')"
      class="p-3 rounded-xl border text-left transition cursor-pointer ${__orgRoleFilter === "ALL" ? "border-[#1E6B52] bg-[#EBF3EF]" : "border-[#E6ECE8] bg-[#FCFDFC] hover:border-[#C5D8CE]"}">
      <div class="flex items-center justify-between">
        <span class="text-[11px] font-bold text-gray-900">All Roles</span>
        <span class="text-xs font-bold text-[#1E6B52]">${flatAll.length}</span>
      </div>
      <p class="text-[10px] text-gray-500 mt-1">Full workspace directory</p>
    </button>
    ${ZEN_ROLE_TIERS.map((tier, idx) => {
      const cnt = counts[tier.key] || 0;
      const active = __orgRoleFilter === tier.key;
      return `
        <button type="button" onclick="setOrgRoleFilter('${tier.key}')"
          class="p-3 rounded-xl border text-left transition cursor-pointer ${active ? "border-[#1E6B52] bg-[#EBF3EF]" : "border-[#E6ECE8] bg-[#FCFDFC] hover:border-[#C5D8CE]"}">
          <div class="flex items-center justify-between gap-1">
            <span class="text-[10px] font-bold uppercase tracking-wider text-gray-400">L${idx + 1} • ${esc(tier.label)}</span>
            <span class="text-xs font-bold text-gray-900">${cnt}</span>
          </div>
          <p class="text-[10px] text-gray-500 mt-1 truncate">${esc(tier.desc)}</p>
        </button>
      `;
    }).join("")}
  `;

  const visibleTree = (__orgRoleFilter === "ALL" && !__orgSearchQuery)
    ? __orgCachedTree
    : _filterTreeKeepAncestors(__orgCachedTree);

  if (!visibleTree.length) {
    treeHost.innerHTML = `
      <div class="py-10 text-center rounded-2xl bg-[#F9FBFA] border border-dashed border-[#DCE5DF]">
        <p class="text-xs font-semibold text-gray-600">No members match the selected role or search filter.</p>
        <button type="button" onclick="__orgRoleFilter='ALL';__orgSearchQuery='';document.getElementById('orgSearchInput').value='';renderOrgTreeBody();"
          class="mt-2 px-3 py-1.5 rounded-lg bg-[#1E6B52] text-white text-xs font-semibold cursor-pointer">
          Reset Filters
        </button>
      </div>
    `;
    return;
  }

  treeHost.innerHTML = visibleTree.map(root => _renderOrgNodeCard(root, 0, "")).join("");
}

window.renderOrganizationSection = async function() {
  const container = document.getElementById("section-dynamic");
  if (!container) return;

  const companyName = (typeof currentUser !== "undefined" && currentUser?.company_name) || "Workspace";

  container.innerHTML = `
    <div class="space-y-5">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p class="text-[10px] font-semibold uppercase tracking-wider text-[#1E6B52]">TEAM DIRECTORY &amp; HIERARCHY</p>
          <h1 class="text-xl sm:text-2xl font-semibold text-gray-900 mt-0.5">${esc(companyName)} Organization</h1>
          <p class="text-xs text-gray-500 mt-0.5">Role structure, reporting lines, live presence, and direct team contacts.</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <input type="text" id="orgSearchInput" value="${esc(__orgSearchQuery)}" oninput="setOrgSearchFilter(this.value)"
            placeholder="Search name, role, or ID..."
            class="px-3 py-2 rounded-xl border border-[#DCE5DF] bg-white text-xs focus:outline-none focus:border-[#1E6B52]">
          <span id="orgTreeControls" class="hidden inline-flex items-center gap-2">
          <span id="orgTreeControls" class="hidden inline-flex items-center gap-2">
          <button type="button" onclick="expandAllOrgBranches(true)"
            class="px-3 py-2 rounded-xl border border-[#DCE5DF] bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 cursor-pointer">
            Expand All
          </button>
          <button type="button" onclick="expandAllOrgBranches(false)"
            class="px-3 py-2 rounded-xl border border-[#DCE5DF] bg-white hover:bg-gray-50 text-xs font-semibold text-gray-700 cursor-pointer">
            Collapse
          </button>
        </span>
        </span>
        </div>
      </div>

      <!-- 1. Role Structure Strip -->
      <div class="bg-white rounded-2xl border border-[#E6ECE8] p-4 sm:p-5">
        <div class="flex items-center justify-between flex-wrap gap-2 mb-3">
          <div>
            <h2 class="text-sm font-semibold text-gray-900">Role Structure (Hierarchy Levels)</h2>
            <p class="text-[11px] text-gray-500">Click any tier to filter members across the reporting tree.</p>
          </div>
          <span class="text-[11px] font-medium text-gray-400">L1 Top Authority &rarr; L6 Trainee</span>
        </div>
        <div id="orgRoleStructureBar" class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
          <div class="col-span-full py-4 text-center text-xs text-gray-400">Loading role structure...</div>
        </div>
      </div>

      <!-- 2. Reporting Tree -->
      <div class="bg-white rounded-2xl border border-[#E6ECE8] p-4 sm:p-5">
        <div class="flex items-center justify-between flex-wrap gap-2 pb-3 mb-3 border-b border-[#F0F4F2]">
          <div>
            <h2 class="text-sm font-semibold text-gray-900">Reporting Tree</h2>
            <p class="text-[11px] text-gray-500">Click Email, WhatsApp, or LinkedIn on any teammate card to connect immediately.</p>
          </div>
        </div>
        <div id="orgReportingTreeHost">
          <div class="py-8 text-center text-xs text-gray-400">Loading reporting tree...</div>
        </div>
      </div>
    </div>
  `;

  try {
    if (window.LivePresence) await window.LivePresence.refresh(true);
    const tree = await apiRequest(API.orgTree);
    __orgCachedTree = Array.isArray(tree) ? tree : [];
    renderOrgTreeBody();
  } catch (err) {
    const host = document.getElementById("orgReportingTreeHost");
    if (host) host.innerHTML = `<p class="py-6 text-center text-xs text-red-500">Could not load organization tree: ${esc(err.message)}</p>`;
  }
};

SECTION_RENDERERS["organization"] = window.renderOrganizationSection;
document.addEventListener("DOMContentLoaded", () => {
  SECTION_RENDERERS["organization"] = window.renderOrganizationSection;
});

// 6. Reusable HTML Component Builders
function pageHead(title, subtitle, actionHtml = "") {
  return `
    <div class="page-head">
      <div>
        <h1>${esc(title)}</h1>
        <p class="muted">${esc(subtitle)}</p>
      </div>
      ${actionHtml}
    </div>`;
}

function kpi(label, value, note = "") {
  return `
    <article class="kpi glass">
      <span>${esc(label)}</span>
      <b>${esc(value)}</b>
      <small>${esc(note)}</small>
    </article>`;
}

function emptyState(text) {
  return `<div class="empty-state">${esc(text)}</div>`;
}

function segmented(items, active, onclickFn) {
  return `
    <div class="seg">
      ${items.map(([key, label]) =>
        `<button type="button" class="${key === active ? "on" : ""}" onclick="${onclickFn}('${key}')">${esc(label)}</button>`
      ).join("")}
    </div>`;
}

function setSection(html) {
  const host = document.getElementById("section-dynamic");
  if (host) host.innerHTML = html;
}