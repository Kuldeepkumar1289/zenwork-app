
let orgViewMode = "tree";
let orgSearchQuery = "";
let cachedOrgUsers = [];
let cachedOrgTree = [];

const ROLE_META = [
  { key: "ADMIN",     title: "Workspace Admins",       desc: "Workspace setup, onboarding, roles & events" },
  { key: "HR",        title: "Human Resources (HR)",   desc: "People operations & leave/WFH governance" },
  { key: "MANAGER",   title: "Team Managers",          desc: "Leave/WFH approvals & team escalations" },
  { key: "TEAM_LEAD", title: "Team Leads (TL)",        desc: "Task delegation & completion report sign-off" },
  { key: "MEMBER",    title: "Team Members",           desc: "Core task execution, reports & attendance" },
  { key: "INTERN",    title: "Interns",                desc: "Guided deliverables & shift tracking" }
];

async function renderOrganizationSection() {
  const container = document.getElementById("section-dynamic");
  if (!container) return;

  container.innerHTML = `
    <div class="space-y-5">
      <!-- Page Header -->
      <div class="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 class="text-2xl sm:text-3xl font-bold text-gray-900 leading-tight">Organization &amp; Team</h1>
          <p class="text-xs text-gray-500 mt-1">Reporting hierarchy, live shift status, and active team roles.</p>
        </div>

        <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div class="seg self-start">
            <button type="button" id="orgTabTree" class="on" onclick="switchOrgView('tree')">Reporting Tree</button>
            <button type="button" id="orgTabRoles" onclick="switchOrgView('roles')">Role Structure</button>
          </div>
          <input type="search" id="orgSearch" placeholder="Find by name or ID..."
            oninput="filterOrgMembers(this.value)"
            class="search-box text-xs">
        </div>
      </div>

      <!-- KPI Summary Grid -->
      <div id="orgKpiGrid" class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"></div>

      <!-- Main Org / Role Content -->
      <div id="orgBodyContainer" class="space-y-4">
        <div class="bg-white rounded-2xl border border-[#E6ECE8] p-8 text-center text-xs text-gray-400">
          Loading organization workspace...
        </div>
      </div>
    </div>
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

function _flattenTree(nodes, out = []) {
  (nodes || []).forEach(n => {
    out.push(n);
    if (Array.isArray(n.subordinates) && n.subordinates.length) {
      _flattenTree(n.subordinates, out);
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

    if (window.LivePresence && typeof window.LivePresence.getAllUsers === "function") {
      const lpUsers = window.LivePresence.getAllUsers();
      cachedOrgUsers = lpUsers.length ? lpUsers : _flattenTree(cachedOrgTree);
    } else {
      cachedOrgUsers = _flattenTree(cachedOrgTree);
    }

    renderOrgKpis();
    renderOrgBody();
  } catch (err) {
    const body = document.getElementById("orgBodyContainer");
    if (body) {
      body.innerHTML = `<div class="bg-white rounded-2xl border border-red-200 p-5 text-xs text-red-600">Could not load organization data: ${err.message}</div>`;
    }
  }
}

function renderOrgKpis() {
  const grid = document.getElementById("orgKpiGrid");
  if (!grid) return;

  const users = cachedOrgUsers;
  const total = users.length;

  // Only list roles with count > 0 (hide all 0-count roles)
  const nonZeroRoles = ROLE_META
    .map(r => ({
      label: r.key === "TEAM_LEAD" ? "TL" : r.key === "MANAGER" ? "Mgr" : r.key === "ADMIN" ? "Admin" : r.key === "MEMBER" ? "Member" : r.key === "INTERN" ? "Intern" : r.key,
      count: users.filter(u => (u.role_tier || "").toUpperCase() === r.key).length
    }))
    .filter(item => item.count > 0);

  const roleBreakdownText = nonZeroRoles.length
    ? nonZeroRoles.map(i => `${i.count} ${i.label}`).join(" • ")
    : "No members yet";

  let checkedInCount = 0;
  let wfhLeaveCount = 0;

  users.forEach(u => {
    const st = window.LivePresence?.getStatus?.(u.id)?.state || "OFFLINE";
    if (st === "CHECKED_IN") checkedInCount++;
    if (st === "WFH" || st === "ON_LEAVE") wfhLeaveCount++;
  });

  const leadsCount = users.filter(u =>
    ["MANAGER", "TEAM_LEAD", "HR"].includes((u.role_tier || "").toUpperCase())
  ).length;

  grid.innerHTML = `
    <div class="bg-white p-4 rounded-2xl border border-[#E6ECE8]">
      <span class="text-xs text-gray-500">Total Members</span>
      <p class="text-2xl font-extrabold text-gray-900 mt-1.5">${total}</p>
      <p class="text-[11px] text-gray-500 mt-1 leading-snug">${roleBreakdownText}</p>
    </div>

    <div class="bg-white p-4 rounded-2xl border border-[#E6ECE8]">
      <span class="text-xs text-gray-500">Checked In Now</span>
      <p class="text-2xl font-extrabold text-[#1E6B52] mt-1.5">${checkedInCount}</p>
      <p class="text-[11px] text-gray-500 mt-1">Active in workspace</p>
    </div>

    ${wfhLeaveCount > 0 ? `
      <div class="bg-white p-4 rounded-2xl border border-[#E6ECE8]">
        <span class="text-xs text-gray-500">WFH / On Leave</span>
        <p class="text-2xl font-extrabold text-gray-900 mt-1.5">${wfhLeaveCount}</p>
        <p class="text-[11px] text-gray-500 mt-1">Remote or approved off</p>
      </div>
    ` : ""}

    ${leadsCount > 0 ? `
      <div class="bg-white p-4 rounded-2xl border border-[#E6ECE8]">
        <span class="text-xs text-gray-500">Leads &amp; Reviewers</span>
        <p class="text-2xl font-extrabold text-gray-900 mt-1.5">${leadsCount}</p>
        <p class="text-[11px] text-gray-500 mt-1">Managers, TLs &amp; HR</p>
      </div>
    ` : ""}
  `;
}

function _userMatchesSearch(u) {
  if (!orgSearchQuery) return true;
  const idTag = window.LivePresence?.formatId?.(u) || `#${u.id}`;
  const hay = `${u.full_name} ${u.email} ${u.designation} ${u.role_tier} ${idTag}`.toLowerCase();
  return hay.includes(orgSearchQuery);
}

function _renderCleanMemberCard(u, managerName = null) {
  const initials = (u.full_name || "U")
    .split(" ")
    .map(p => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const idTag = window.LivePresence?.formatId?.(u) || `#${u.id}`;
  const statusHtml = window.LivePresence?.badgeHtml
    ? window.LivePresence.badgeHtml(u.id, true)
    : `<span class="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-600">Offline</span>`;

  const activeTasks = (Array.isArray(allTasks) ? allTasks : []).filter(
    t => t.assigned_to_id === u.id && t.status !== "COMPLETED"
  );
  const topTask = activeTasks[0];

  return `
    <div class="p-3.5 sm:p-4 rounded-2xl border border-[#E6ECE8] bg-[#FCFDFC] hover:border-[#C5D8CE] transition">
      <div class="flex items-start gap-3">
        <!-- Avatar -->
        <div class="w-10 h-10 rounded-full bg-[#1E6B52] text-white font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
          ${initials}
        </div>

        <!-- Clean Vertical Info Stack (Prevents word squishing on mobile) -->
        <div class="flex-1 min-w-0">
          <!-- Line 1: Full Name + ID + Role Pill -->
          <div class="flex flex-wrap items-center justify-between gap-1.5">
            <div class="flex flex-wrap items-center gap-1.5 min-w-0">
              <span class="text-sm font-bold text-gray-900 leading-snug">${u.full_name}</span>
              <span class="text-[11px] font-mono text-gray-400">[${idTag}]</span>
            </div>
            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide bg-[#1E6B52] text-white shrink-0">
              ${(u.role_tier || "MEMBER").replace("_", " ")}
            </span>
          </div>

          <!-- Line 2: Designation & Email -->
          <p class="text-xs text-gray-600 mt-0.5 break-all">
            ${u.designation || "Team Member"} • <span class="text-gray-400">${u.email}</span>
          </p>

          <!-- Line 3: Live Check-in Pill + Reporting Line -->
          <div class="flex flex-wrap items-center gap-2 mt-2">
            ${statusHtml}
            <span class="text-[11px] text-gray-500">
              Reports to: <strong class="text-gray-700 font-medium">${managerName || "Workspace Leadership"}</strong>
            </span>
          </div>

          ${topTask ? `
            <div class="mt-2 px-2.5 py-1.5 rounded-xl bg-[#F2F8F5] text-[11px] text-[#1E6B52] font-medium truncate">
              Working on: ${topTask.title}
            </div>
          ` : ""}
        </div>
      </div>
    </div>
  `;
}

function renderOrgBody() {
  const body = document.getElementById("orgBodyContainer");
  if (!body) return;

  if (orgViewMode === "roles") {
    // Only render role sections that have at least 1 matching member (zero 0-count cards)
    const activeGroups = ROLE_META.map(meta => {
      const members = cachedOrgUsers.filter(
        u => (u.role_tier || "").toUpperCase() === meta.key && _userMatchesSearch(u)
      );
      return { ...meta, members };
    }).filter(group => group.members.length > 0);

    if (!activeGroups.length) {
      body.innerHTML = `
        <div class="bg-white rounded-2xl border border-[#E6ECE8] p-8 text-center text-xs text-gray-500">
          No teammates match "${orgSearchQuery}".
        </div>
      `;
      return;
    }

    const userNameById = Object.fromEntries(cachedOrgUsers.map(u => [u.id, u.full_name]));

    body.innerHTML = activeGroups.map(group => `
      <section class="bg-white rounded-2xl border border-[#E6ECE8] p-4 sm:p-5 space-y-3">
        <div class="flex items-start justify-between gap-3 pb-3 border-b border-[#F0F4F2]">
          <div>
            <h2 class="text-base font-bold text-gray-900">${group.title}</h2>
            <p class="text-xs text-gray-500 mt-0.5">${group.desc}</p>
          </div>
          <span class="px-3 py-1 rounded-full text-xs font-semibold bg-[#EBF3EF] text-[#1E6B52] whitespace-nowrap shrink-0">
            ${group.members.length} ${group.members.length === 1 ? "person" : "people"}
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          ${group.members.map(u => _renderCleanMemberCard(u, u.manager_id ? userNameById[u.manager_id] : null)).join("")}
        </div>
      </section>
    `).join("");
    return;
  }

  // Reporting Tree View
  const filteredUsers = cachedOrgUsers.filter(_userMatchesSearch);
  if (!filteredUsers.length) {
    body.innerHTML = `
      <div class="bg-white rounded-2xl border border-[#E6ECE8] p-8 text-center text-xs text-gray-500">
        No teammates found in workspace.
      </div>
    `;
    return;
  }

  const userNameById = Object.fromEntries(cachedOrgUsers.map(u => [u.id, u.full_name]));

  body.innerHTML = `
    <section class="bg-white rounded-2xl border border-[#E6ECE8] p-4 sm:p-5 space-y-3">
      <div class="flex items-center justify-between gap-2 pb-3 border-b border-[#F0F4F2]">
        <div>
          <h2 class="text-base font-bold text-gray-900">Workspace Directory &amp; Hierarchy</h2>
          <p class="text-xs text-gray-500 mt-0.5">Active members and reporting structure</p>
        </div>
        <span class="px-3 py-1 rounded-full text-xs font-semibold bg-[#EBF3EF] text-[#1E6B52] whitespace-nowrap shrink-0">
          ${filteredUsers.length} active
        </span>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        ${filteredUsers.map(u => _renderCleanMemberCard(u, u.manager_id ? userNameById[u.manager_id] : null)).join("")}
      </div>
    </section>
  `;
}
if (typeof registerSection === "function") { registerSection("organization", renderOrganizationSection); }

// Fast-load timeout & error safety for Organization view
window.__zenOrgFastGuard = true;
if (typeof loadOrganizationData === "function") {
  const __origLoadOrg = loadOrganizationData;
  loadOrganizationData = async function() {
    const body = document.getElementById("orgBodyContainer");
    try {
      await Promise.race([
        __origLoadOrg(),
        new Promise((_, reject) => setTimeout(() => reject(new Error("Organization load timed out")), 6000))
      ]);
    } catch (err) {
      if (body && body.textContent.includes("Loading organization")) {
        body.innerHTML = `<div class="bg-white rounded-2xl border border-[#E6ECE8] p-5 text-xs text-gray-600">Could not load full org tree quickly: ${err.message}. Click Organization again to retry.</div>`;
      }
    }
  };
}
