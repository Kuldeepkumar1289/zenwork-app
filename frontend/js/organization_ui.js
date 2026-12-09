let orgViewMode = "tree";
let orgSearchQuery = "";
let cachedOrgUsers = [];
let cachedOrgTree = [];

const ROLE_META = [
  { key: "ADMIN",     level: "L1", title: "Workspace Admins",     desc: "Workspace setup, employee onboarding, roles & office Wi-Fi rules", badge: "bg-amber-50 text-amber-800 border-amber-200" },
  { key: "HR",        level: "L2", title: "Human Resources (HR)", desc: "People operations, attendance policies & leave/WFH approvals",     badge: "bg-purple-50 text-purple-800 border-purple-200" },
  { key: "MANAGER",   level: "L3", title: "Team Managers",        desc: "Department supervision, leave/WFH & regularization approvals",     badge: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  { key: "TEAM_LEAD", level: "L4", title: "Team Leads (TL)",      desc: "Squad coordination, task delegation & completion review",          badge: "bg-blue-50 text-blue-800 border-blue-200" },
  { key: "MEMBER",    level: "L5", title: "Team Members",         desc: "Core task execution, daily updates & shift attendance",            badge: "bg-gray-100 text-gray-800 border-gray-200" },
  { key: "INTERN",    level: "L6", title: "Interns",              desc: "Guided deliverables, mentorship & shift tracking",                 badge: "bg-slate-50 text-slate-700 border-slate-200" }
];

function _orgEsc(v) {
  return String(v ?? "").replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );
}

function _orgContactButtons(u) {
  if (typeof window.buildContactActionsHtml === "function") {
    return window.buildContactActionsHtml(u);
  }

  const emailHref = u.email ? `mailto:${encodeURIComponent(u.email)}` : "";
  let waHref = "";
  if (u.whatsapp_number) {
    let digits = String(u.whatsapp_number).replace(/\D/g, "");
    if (digits.startsWith("00")) digits = digits.slice(2);
    if (digits.length === 10 && /^[6-9]/.test(digits)) digits = `91${digits}`;
    if (digits) {
      const first = String(u.full_name || "").split(" ")[0];
      waHref = `https://wa.me/${digits}?text=${encodeURIComponent(`Hi ${first}, connecting from Zenwork!`)}`;
    }
  }

  let liHref = "";
  if (u.linkedin_url) {
    const raw = String(u.linkedin_url).trim();
    if (raw) liHref = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  }

  return `
    <div class="flex items-center gap-1.5 flex-wrap">
      ${emailHref ? `<a href="${emailHref}" onclick="event.stopPropagation()" title="Email ${_orgEsc(u.email)}"
        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#F8FAFC] hover:bg-[#EEF2F6] text-gray-800 border border-[#CBD5E1] transition whitespace-nowrap"><span></span><span>Email</span></a>` : ""}
      ${waHref ? `<a href="${waHref}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" title="WhatsApp (${_orgEsc(u.whatsapp_number)})"
        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#DCFCE7] hover:bg-[#BBF7D0] text-[#166534] border border-[#86EFAC] transition whitespace-nowrap"><span></span><span>WhatsApp</span></a>` : ""}
      ${liHref ? `<a href="${_orgEsc(liHref)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" title="Open LinkedIn Profile"
        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] border border-[#BFDBFE] transition whitespace-nowrap"><span class="font-bold">in</span><span>LinkedIn</span></a>` : ""}
    </div>
  `;
}

async function renderOrganizationSection() {
  const container = document.getElementById("section-dynamic");
  if (!container) return;

  const companyName = (typeof currentUser !== "undefined" && currentUser?.company_name) || "Workspace";

  container.innerHTML = `
    <div class="space-y-5"><!-- Page Header --><div class="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3"><div><p class="text-[10px] font-semibold uppercase tracking-wider text-[#1E6B52]">TEAM DIRECTORY &amp; HIERARCHY</p><h1 class="text-2xl font-bold text-gray-900 leading-tight mt-0.5">${_orgEsc(companyName)} Organization</h1><p class="text-xs text-gray-500 mt-0.5">Reporting tree, 6-tier role structure, live status, and one-click team contacts.</p></div><div class="flex flex-wrap items-center gap-2 shrink-0"><div class="seg"><button type="button" id="orgTabTree" class="${orgViewMode === "tree" ? "on" : ""}" onclick="switchOrgView('tree')">Reporting Tree</button><button type="button" id="orgTabRoles" class="${orgViewMode === "roles" ? "on" : ""}" onclick="switchOrgView('roles')">Role Structure</button></div><input type="search" id="orgSearch" value="${_orgEsc(orgSearchQuery)}" placeholder="Search name, role, ID..."
            oninput="filterOrgMembers(this.value)"
            class="w-44 sm:w-52 px-3 py-1.5 rounded-xl border border-[#DCE5DF] bg-white text-xs text-gray-800 focus:outline-none focus:border-[#1E6B52]"></div></div><!-- Compact KPI Summary Strip --><div id="orgKpiGrid" class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3"></div><!-- Main Org / Role Content --><div id="orgBodyContainer" class="space-y-4"><div class="bg-white rounded-2xl border border-[#E6ECE8] p-8 text-center text-xs text-gray-400">
          Loading organization workspace...
        </div></div></div>
  `;

  await loadOrganizationData();
}

function switchOrgView(mode) {
  orgViewMode = mode;
  document.getElementById("orgTabTree")?.classList.toggle("on", mode === "tree");
  document.getElementById("orgTabRoles")?.classList.toggle("on", mode === "roles");
  renderOrgBody();
}

function filterOrgMembers(q) {
  orgSearchQuery = (q || "").trim().toLowerCase();
  renderOrgBody();
}

function _flattenTreeWithManagers(nodes, parentNode = null, out = []) {
  (nodes || []).forEach(n => {
    const resolvedManagerId = n.manager_id ?? (parentNode ? parentNode.id : null);
    const resolvedManagerName = parentNode ? parentNode.full_name : null;
    out.push({
      ...n,
      manager_id: resolvedManagerId,
      _managerName: resolvedManagerName
    });
    if (Array.isArray(n.subordinates) && n.subordinates.length) {
      _flattenTreeWithManagers(n.subordinates, n, out);
    }
  });
  return out;
}

async function loadOrganizationData() {
  try {
    if (window.LivePresence && typeof window.LivePresence.refresh === "function") {
      await window.LivePresence.refresh(true);
    }

    const treeData = await apiRequest("/users/org-tree");
    cachedOrgTree = Array.isArray(treeData) ? treeData : [];
    cachedOrgUsers = _flattenTreeWithManagers(cachedOrgTree);

    renderOrgKpis();
    renderOrgBody();
  } catch (err) {
    const body = document.getElementById("orgBodyContainer");
    if (body) {
      body.innerHTML = `<div class="bg-white rounded-2xl border border-[#E6ECE8] p-5 flex items-center justify-between gap-3 text-xs"><span class="text-gray-600">Could not load organization data (${_orgEsc(err.message)}).</span><button type="button" onclick="loadOrganizationData()" class="px-3.5 py-1.5 rounded-xl bg-[#1E6B52] text-white font-semibold cursor-pointer shrink-0">Retry</button></div>`;
    }
  }
}

function renderOrgKpis() {
  const grid = document.getElementById("orgKpiGrid");
  if (!grid) return;

  const users = cachedOrgUsers;
  const total = users.length;

  const nonZeroRoles = ROLE_META
    .map(r => ({
      label: r.key === "TEAM_LEAD" ? "TL" : r.key === "MANAGER" ? "Mgr" : r.key === "ADMIN" ? "Admin" : r.key === "MEMBER" ? "Member" : r.key === "INTERN" ? "Intern" : r.key,
      count: users.filter(u => (u.role_tier || "").toUpperCase() === r.key).length
    }))
    .filter(item => item.count > 0);

  const roleBreakdownText = nonZeroRoles.length
    ? nonZeroRoles.map(i => `${i.count} ${i.label}`).join(" | ")
    : "No members yet";

  let checkedInCount = 0;
  let wfhLeaveCount = 0;

  users.forEach(u => {
    const st = window.LivePresence?.getStatus?.(u.id)?.state || "OFFLINE";
    if (st === "CHECKED_IN") checkedInCount++;
    if (st === "WFH" || st === "ON_LEAVE") wfhLeaveCount++;
  });

  const leadsCount = users.filter(u =>
    ["ADMIN", "MANAGER", "TEAM_LEAD", "HR"].includes((u.role_tier || "").toUpperCase())
  ).length;

  grid.innerHTML = `
    <div class="bg-white px-3.5 py-2.5 rounded-xl border border-[#E6ECE8] flex items-center justify-between gap-2.5"><div class="flex items-center gap-2.5 min-w-0"><div class="min-w-0"><p class="text-xs font-semibold text-gray-800 truncate">Total Members</p><p class="text-[10px] text-gray-400 truncate">${roleBreakdownText}</p></div></div><span class="text-xl font-extrabold text-gray-900 tabular-nums shrink-0">${total}</span></div><div class="bg-white px-3.5 py-2.5 rounded-xl border border-[#E6ECE8] flex items-center justify-between gap-2.5"><div class="flex items-center gap-2.5 min-w-0"><div class="min-w-0"><p class="text-xs font-semibold text-gray-800 truncate">Checked In</p><p class="text-[10px] text-gray-400 truncate">Active now</p></div></div><span class="text-xl font-extrabold text-[#1E6B52] tabular-nums shrink-0">${checkedInCount}</span></div><div class="bg-white px-3.5 py-2.5 rounded-xl border border-[#E6ECE8] flex items-center justify-between gap-2.5"><div class="flex items-center gap-2.5 min-w-0"><div class="min-w-0"><p class="text-xs font-semibold text-gray-800 truncate">WFH / Leave</p><p class="text-[10px] text-gray-400 truncate">Remote or off</p></div></div><span class="text-xl font-extrabold text-gray-900 tabular-nums shrink-0">${wfhLeaveCount}</span></div><div class="bg-white px-3.5 py-2.5 rounded-xl border border-[#E6ECE8] flex items-center justify-between gap-2.5"><div class="flex items-center gap-2.5 min-w-0"><div class="min-w-0"><p class="text-xs font-semibold text-gray-800 truncate">Leads</p><p class="text-[10px] text-gray-400 truncate">Admins, HR &amp; Mgrs</p></div></div><span class="text-xl font-extrabold text-gray-900 tabular-nums shrink-0">${leadsCount}</span></div>
  `;
}

function _userMatchesSearch(u) {
  if (!orgSearchQuery) return true;
  const idTag = window.LivePresence?.formatId?.(u) || `#${u.id}`;
  const hay = `${u.full_name} ${u.email} ${u.designation} ${u.role_tier} ${idTag}`.toLowerCase();
  return hay.includes(orgSearchQuery);
}

function _filterOrgTreeNodes(nodes) {
  const out = [];
  for (const n of nodes || []) {
    const filteredSubs = _filterOrgTreeNodes(n.subordinates || []);
    if (_userMatchesSearch(n) || filteredSubs.length > 0) {
      out.push({ ...n, subordinates: filteredSubs });
    }
  }
  return out;
}

window.toggleOrgTreeBranch = function(nodeId) {
  const branch = document.getElementById(`org-tree-branch-${nodeId}`);
  const icon = document.getElementById(`org-tree-arrow-${nodeId}`);
  if (!branch) return;
  const hidden = branch.classList.toggle("hidden");
  if (icon) icon.textContent = hidden ? "+" : "-";
};

window.toggleAllOrgTreeBranches = function(expand) {
  document.querySelectorAll("[id^='org-tree-branch-']").forEach(el => {
    el.classList.toggle("hidden", !expand);
  });
  document.querySelectorAll("[id^='org-tree-arrow-']").forEach(el => {
    el.textContent = expand ? "-" : "+";
  });
};

function _renderCleanMemberCard(u, managerName = null, opts = {}) {
  const { depth = 0, hasChildren = false, showTreeToggle = false } = opts;
  const roleKey = (u.role_tier || "MEMBER").toUpperCase();
  const meta = ROLE_META.find(r => r.key === roleKey) || ROLE_META[4];

  const userInitials = (u.full_name || "U")
    .split(" ")
    .map(p => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const avatarSrc = typeof resolveAvatarSrc === "function" ? resolveAvatarSrc(u.avatar_url) : "";
  const idTag = window.LivePresence?.formatId?.(u) || (u.employee_code || `#${u.id}`);
  const isSelf = typeof currentUser !== "undefined" && currentUser && currentUser.id === u.id;

  const statusHtml = window.LivePresence?.badgeHtml
    ? window.LivePresence.badgeHtml(u.id, true)
    : `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-600">Offline</span>`;

  const activeTasks = (Array.isArray(allTasks) ? allTasks : []).filter(
    t => t.assigned_to_id === u.id && t.status !== "COMPLETED"
  );
  const topTask = activeTasks[0];
  const reportsToLabel = managerName || "Top Leadership";
  const subCount = Array.isArray(u.subordinates) ? u.subordinates.length : 0;

  return `
    <div class="p-3.5 sm:p-4 rounded-2xl border border-[#E6ECE8] bg-[#FCFDFC] hover:border-[#C5D8CE] transition"><div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"><!-- Left: Tree Expand Toggle + Avatar + Details --><div class="flex items-start gap-3 min-w-0">
          ${(showTreeToggle && hasChildren) ? `
            <button type="button" onclick="toggleOrgTreeBranch(${u.id})" title="Show / Hide direct reports"
              class="w-7 h-7 mt-1 rounded-lg border border-[#DCE5DF] bg-white hover:bg-[#EBF3EF] text-gray-700 font-bold text-xs flex items-center justify-center shrink-0 cursor-pointer"><span id="org-tree-arrow-${u.id}">-</span></button>
          ` : ""}

          <div class="w-11 h-11 rounded-xl bg-[#1E6B52] text-white font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden">
            ${avatarSrc
              ? `<img src="${avatarSrc}" alt="" onerror="this.parentElement.textContent='${userInitials}'" class="w-full h-full object-cover">`
              : userInitials}
          </div><div class="min-w-0 space-y-1"><!-- Row 1: Name, Employee ID, Role Tier --><div class="flex flex-wrap items-center gap-1.5"><span class="text-sm font-bold text-gray-900 leading-snug">${_orgEsc(u.full_name)}</span><span class="text-[11px] font-mono px-2 py-0.5 rounded-md bg-gray-100 text-gray-600">${_orgEsc(idTag)}</span><span class="px-2.5 py-0.5 rounded-md border text-[10px] font-bold tracking-wide ${meta.badge}">
                ${meta.level} | ${roleKey.replace("_", " ")}
              </span>
              ${isSelf ? `<span class="px-2 py-0.5 rounded-md bg-[#E6F4EA] text-[#1E6B52] text-[10px] font-semibold">You</span>` : ""}
            </div><!-- Row 2: Designation & Reporting Manager --><div class="flex flex-wrap items-center gap-2 text-xs text-gray-600"><span>${_orgEsc(u.designation || "Team Member")}</span><span class="text-gray-300">|</span><span class="text-[11px] text-gray-500">
                Reports to: <strong class="text-gray-800 font-semibold">${_orgEsc(reportsToLabel)}</strong></span>
              ${subCount > 0 ? `
                <span class="text-gray-300">|</span><span class="text-[11px] font-semibold text-[#1E6B52]">${subCount} direct report${subCount > 1 ? "s" : ""}</span>
              ` : ""}
            </div><!-- Row 3: Live Status + Active Task --><div class="flex flex-wrap items-center gap-2 pt-0.5">
              ${statusHtml}
              ${topTask ? `
                <span class="px-2.5 py-0.5 rounded-lg bg-[#F2F8F5] text-[11px] text-[#1E6B52] font-medium truncate max-w-xs sm:max-w-md">
                  Working on: ${_orgEsc(topTask.title)}
                </span>
              ` : ""}
            </div></div></div><!-- Right: One-Click Contact Buttons (Email, WhatsApp, LinkedIn) --><div class="flex items-center lg:justify-end shrink-0 ${(showTreeToggle && hasChildren) ? "pl-10 lg:pl-0" : "pl-14 lg:pl-0"}">
          ${_orgContactButtons(u)}
        </div></div></div>
  `;
}

function _renderTreeBranch(node, depth = 0, parentName = null) {
  const subs = Array.isArray(node.subordinates) ? node.subordinates : [];
  const hasChildren = subs.length > 0;

  return `
    <div class="${depth > 0 ? "mt-2.5" : "mt-3 first:mt-0"}">
      ${_renderCleanMemberCard(node, parentName, {
        depth,
        hasChildren,
        showTreeToggle: true
      })}
      ${hasChildren ? `
        <div id="org-tree-branch-${node.id}" class="ml-4 sm:ml-8 pl-3.5 sm:pl-5 border-l-2 border-[#C5D8CE]">
          ${subs.map(child => _renderTreeBranch(child, depth + 1, node.full_name)).join("")}
        </div>
      ` : ""}
    </div>
  `;
}

function renderOrgBody() {
  const body = document.getElementById("orgBodyContainer");
  if (!body) return;

  const userNameById = Object.fromEntries(cachedOrgUsers.map(u => [u.id, u.full_name]));

  if (orgViewMode === "roles") {
    // 1. Complete 6-Tier Role Hierarchy Overview Strip
    const ladderHtml = `
      <section class="bg-white rounded-2xl border border-[#E6ECE8] p-4 sm:p-5 space-y-3"><div class="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-[#F0F4F2]"><div><h2 class="text-sm font-bold text-gray-900">Company Role Structure (L1 &rarr; L6)</h2><p class="text-[11px] text-gray-500">Authority levels and approval responsibilities across the workspace</p></div><span class="text-[11px] font-medium text-gray-400">6 Hierarchy Tiers</span></div><div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          ${ROLE_META.map(meta => {
            const count = cachedOrgUsers.filter(u => (u.role_tier || "").toUpperCase() === meta.key).length;
            return `
              <div class="p-3 rounded-xl border border-[#E6ECE8] bg-[#FCFDFC] flex items-start justify-between gap-2"><div class="min-w-0"><div class="flex items-center gap-1.5"><span class="px-2 py-0.5 rounded-md border text-[10px] font-bold ${meta.badge}">${meta.level}</span><span class="text-xs font-bold text-gray-900">${meta.title}</span></div><p class="text-[11px] text-gray-500 mt-1 leading-snug">${meta.desc}</p></div><span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#EBF3EF] text-[#1E6B52] shrink-0">
                  ${count}
                </span></div>
            `;
          }).join("")}
        </div></section>
    `;

    // 2. Members Grouped by Role Tier
    const activeGroups = ROLE_META.map(meta => {
      const members = cachedOrgUsers.filter(
        u => (u.role_tier || "").toUpperCase() === meta.key && _userMatchesSearch(u)
      );
      return { ...meta, members };
    }).filter(group => group.members.length > 0);

    if (!activeGroups.length) {
      body.innerHTML = ladderHtml + `
        <div class="bg-white rounded-2xl border border-[#E6ECE8] p-8 text-center text-xs text-gray-500">
          No teammates match "${_orgEsc(orgSearchQuery)}".
        </div>
      `;
      return;
    }

    body.innerHTML = ladderHtml + activeGroups.map(group => `
      <section class="bg-white rounded-2xl border border-[#E6ECE8] p-4 sm:p-5 space-y-3"><div class="flex items-start justify-between gap-3 pb-3 border-b border-[#F0F4F2]"><div><div class="flex items-center gap-2"><span class="px-2 py-0.5 rounded-md border text-[10px] font-bold ${group.badge}">${group.level}</span><h2 class="text-base font-bold text-gray-900">${group.title}</h2></div><p class="text-xs text-gray-500 mt-0.5">${group.desc}</p></div><span class="px-3 py-1 rounded-full text-xs font-semibold bg-[#EBF3EF] text-[#1E6B52] whitespace-nowrap shrink-0">
            ${group.members.length} ${group.members.length === 1 ? "person" : "people"}
          </span></div><div class="space-y-2.5">
          ${group.members.map(u => {
            const mgrName = u._managerName || (u.manager_id ? userNameById[u.manager_id] : null);
            return _renderCleanMemberCard(u, mgrName, { showTreeToggle: false });
          }).join("")}
        </div></section>
    `).join("");
    return;
  }

  // Nested Reporting Tree View
  const visibleTree = orgSearchQuery ? _filterOrgTreeNodes(cachedOrgTree) : cachedOrgTree;
  const hasAnyDirectReports = visibleTree.some(n => Array.isArray(n.subordinates) && n.subordinates.length > 0);

  if (!visibleTree.length) {
    body.innerHTML = `
      <div class="bg-white rounded-2xl border border-[#E6ECE8] p-8 text-center text-xs text-gray-500">
        ${orgSearchQuery ? `No teammates match "${_orgEsc(orgSearchQuery)}".` : "No teammates found in workspace."}
      </div>
    `;
    return;
  }

  body.innerHTML = `
    <section class="bg-white rounded-2xl border border-[#E6ECE8] p-4 sm:p-5 space-y-3"><div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-[#F0F4F2]"><div><h2 class="text-base font-bold text-gray-900">Reporting Tree &amp; Team Contacts</h2><p class="text-xs text-gray-500 mt-0.5">Visual manager-to-team hierarchy. Click Email, WhatsApp, or LinkedIn on any card to connect.</p></div><div class="flex items-center gap-2">
          ${hasAnyDirectReports ? `
          <button type="button" onclick="toggleAllOrgTreeBranches(true)"
            class="px-2.5 py-1.5 rounded-lg border border-[#DCE5DF] bg-white hover:bg-gray-50 text-[11px] font-semibold text-gray-700 cursor-pointer">
            Expand All
          </button><button type="button" onclick="toggleAllOrgTreeBranches(false)"
            class="px-2.5 py-1.5 rounded-lg border border-[#DCE5DF] bg-white hover:bg-gray-50 text-[11px] font-semibold text-gray-700 cursor-pointer">
            Collapse
          </button>
        ` : ""}
          <span class="px-3 py-1 rounded-full text-xs font-semibold bg-[#EBF3EF] text-[#1E6B52] whitespace-nowrap">
            ${cachedOrgUsers.length} active
          </span></div></div><div>
        ${visibleTree.map(rootNode => _renderTreeBranch(rootNode, 0, null)).join("")}
      </div></section>
  `;
}

if (typeof registerSection === "function") {
  registerSection("organization", renderOrganizationSection);
}

// Fast-load timeout & error safety for Organization view
window.__zenOrgFastGuard = true;
if (typeof loadOrganizationData === "function") {
  const __origLoadOrg = loadOrganizationData;
  loadOrganizationData = async function() {
    const body = document.getElementById("orgBodyContainer");
    try {
      await Promise.race([
        __origLoadOrg(),
        new Promise((_, reject) => setTimeout(() => reject(new Error("Organization load timed out")), 20000))
      ]);
    } catch (err) {
      if (body && body.textContent.includes("Loading organization")) {
        body.innerHTML = `<div class="bg-white rounded-2xl border border-[#E6ECE8] p-5 text-xs text-gray-600">Could not load full org tree quickly: ${_orgEsc(err.message)}. Click Organization again to retry.</div>`;
      }
    }
  };
}

// === ZEN_FETCH_RETRY_GUARD_START ===
(() => {
  if (window.__zenFetchRetryInstalled) return;
  window.__zenFetchRetryInstalled = true;

  const origApiRequest = window.apiRequest;
  if (typeof origApiRequest === "function") {
    window.apiRequest = async function (path, options = {}) {
      const maxAttempts = 3;
      let lastErr = null;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          return await origApiRequest.call(this, path, options);
        } catch (err) {
          lastErr = err;
          const msg = String(err && err.message ? err.message : err);
          const isTransient =
            msg.includes("Failed to fetch") ||
            msg.includes("NetworkError") ||
            msg.includes("Load failed") ||
            msg.includes("502") ||
            msg.includes("503") ||
            msg.includes("504");
          if (!isTransient || attempt === maxAttempts) break;
          await new Promise((r) => setTimeout(r, attempt * 1100));
        }
      }
      throw lastErr;
    };
  }
})();
// === ZEN_FETCH_RETRY_GUARD_END ===


// === ZEN_ORG_CACHE_SWR_START ===
(() => {
  if (window.__zenOrgCacheSwrInstalled) return;
  window.__zenOrgCacheSwrInstalled = true;

  const CACHE_KEY = "zenwork_org_tree_cache_v1";

  function readOrgCache() {
    try {
      const raw = sessionStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.data || (Date.now() - (parsed.ts || 0)) > 15 * 60 * 1000) {
        return null;
      }
      return parsed.data;
    } catch (_) {
      return null;
    }
  }

  function writeOrgCache(data) {
    try {
      if (data) {
        sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data }));
      }
    } catch (_) {}
  }

  const origApiRequest = window.apiRequest;
  if (typeof origApiRequest === "function") {
    window.apiRequest = async function (path, options = {}) {
      const isOrgTree = String(path || "").includes("/users/org-tree");
      try {
        const res = await origApiRequest.call(this, path, options);
        if (isOrgTree && res) {
          writeOrgCache(res);
        }
        return res;
      } catch (err) {
        if (isOrgTree) {
          const cached = readOrgCache();
          if (cached) {
            return cached;
          }
        }
        throw err;
      }
    };
  }
})();
// === ZEN_ORG_CACHE_SWR_END ===
