function flattenOrgTree(nodes, list = []) {
    for (const node of nodes) {
        list.push(node);
        if (node.subordinates && node.subordinates.length > 0) {
            flattenOrgTree(node.subordinates, list);
        }
    }
    return list;
}

const ADMIN_ROLE_ORDER = {
    ADMIN: 1,
    HR: 2,
    MANAGER: 3,
    TEAM_LEAD: 4,
    MEMBER: 5,
    INTERN: 6
};

function buildManagerSelectOptions(users, selectedManagerId, excludeUserId = null) {
    const supervisors = users
        .filter(u => u.id !== excludeUserId && ["ADMIN", "HR", "MANAGER", "TEAM_LEAD"].includes(u.role_tier))
        .sort((a, b) => (ADMIN_ROLE_ORDER[a.role_tier] || 99) - (ADMIN_ROLE_ORDER[b.role_tier] || 99));

    const topLabel = selectedManagerId == null ? "selected" : "";
    let opts = `<option value="" ${topLabel}>Top Level (No Manager)</option>`;

    for (const sup of supervisors) {
        const code = sup.employee_code ? `[${sup.employee_code}] ` : "";
        const sel = Number(selectedManagerId) === Number(sup.id) ? "selected" : "";
        opts += `<option value="${sup.id}" ${sel}>${code}${sup.full_name} | ${sup.role_tier}</option>`;
    }
    return opts;
}

async function renderAdminSection() {
    const container = document.getElementById("section-dynamic");

    if (!currentUser || currentUser.role_tier !== "ADMIN") {
        container.innerHTML = `<div class="bg-red-50 border border-red-200 p-6 rounded-2xl text-red-700 text-sm">
            Access Denied: Super Admin privileges required.
        </div>`;
        return;
    }

    container.innerHTML = `
        <div class="flex items-center justify-between flex-wrap gap-3"><div><span class="text-[10px] font-semibold uppercase tracking-wider text-amber-600">MASTER CONTROL</span><h1 class="text-2xl font-semibold text-gray-900">Super Admin Panel</h1><p class="text-xs text-gray-500 mt-0.5">Onboard employees into <b>${currentUser.company_name}</b>, manage roles &amp; reporting lines, and configure Office Wi-Fi check-in rules.</p></div></div><!-- 5 Global Master KPI Cards --><div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-4"><div class="bg-white p-4 rounded-2xl border border-[#E6ECE8]"><p class="text-[11px] text-gray-500">Total Members</p><p id="admTotalUsers" class="text-2xl font-bold text-gray-900 mt-1">0</p></div><div class="bg-white p-4 rounded-2xl border border-[#E6ECE8]"><p class="text-[11px] text-gray-500">Total Tasks</p><p id="admTotalTasks" class="text-2xl font-bold text-gray-900 mt-1">0</p></div><div class="bg-white p-4 rounded-2xl border border-[#E6ECE8]"><p class="text-[11px] text-gray-500">Active Blockers</p><p id="admBlockers" class="text-2xl font-bold text-red-600 mt-1">0</p></div><div class="bg-white p-4 rounded-2xl border border-[#E6ECE8]"><p class="text-[11px] text-gray-500">Pending Leaves/WFH</p><p id="admLeaves" class="text-2xl font-bold text-amber-600 mt-1">0</p></div><div class="bg-white p-4 rounded-2xl border border-[#E6ECE8] col-span-2 sm:col-span-1"><p class="text-[11px] text-gray-500">Open Queries</p><p id="admQueries" class="text-2xl font-bold text-[#1E6B52] mt-1">0</p></div></div><!-- Office Wi-Fi & Attendance Security Card --><div class="bg-white rounded-2xl border border-[#E6ECE8] p-4 sm:p-5 mt-4"><div class="flex items-center justify-between flex-wrap gap-2 mb-3"><div><h2 class="text-sm font-semibold text-gray-900">Office Wi-Fi IP &amp; Attendance Verification</h2><p class="text-[11px] text-gray-500">
                        In-office employees must connect to an allowed Office Wi-Fi IP (plus camera face match for check-in; Wi-Fi IP only for check-out).
                    </p></div><span id="admDetectedIpBadge" class="text-xs font-mono font-semibold px-3 py-1 rounded-full bg-[#EBF3EF] text-[#1E6B52]">
                    Current IP: detecting...
                </span></div><form onsubmit="handleSaveOfficeWifi(event)" class="flex flex-col sm:flex-row gap-2.5 text-xs"><input type="text" id="admOfficeAllowedIps" required placeholder="e.g. 49.36.120.14 or 49.36.120.14, 103.21.54."
                    class="flex-1 px-3 py-2.5 rounded-xl border border-gray-200 font-mono"><button type="button" onclick="fillCurrentWifiIp()" class="px-3.5 py-2.5 rounded-xl border border-[#DCE5DF] bg-[#F9FBFA] hover:bg-gray-100 text-gray-800 font-semibold cursor-pointer">
                    Use Current Wi-Fi IP
                </button><button type="submit" id="admSaveWifiBtn" class="px-5 py-2.5 rounded-xl bg-[#1E6B52] hover:bg-[#15523E] text-white font-semibold cursor-pointer">
                    Save Office IP
                </button></form></div><!-- Onboard New Employee Card --><div class="bg-white rounded-2xl border border-[#E6ECE8] p-4 sm:p-5 mt-4"><div class="flex items-center justify-between flex-wrap gap-2 mb-3"><div><h2 class="text-sm font-semibold text-gray-900">Onboard New Employee</h2><p class="text-[11px] text-gray-400">
                        Creates an employee locked to <b>${currentUser.company_name}</b> (${currentUser.company_code || "ORG"}) with your entered Employee ID and an auto-generated temporary password.
                    </p></div><span class="chip">Organization Locked</span></div><form id="adminAddEmployeeForm" onsubmit="handleAdminAddEmployee(event)" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs"><div><label class="block font-medium text-gray-700 mb-1">Employee ID</label><input type="text" id="admNewEmpCode" required placeholder="e.g. EMP-101"
                        class="w-full px-3 py-2 rounded-xl border border-gray-200 uppercase"></div><div><label class="block font-medium text-gray-700 mb-1">Employee Full Name</label><input type="text" id="admNewEmpName" required placeholder="Priya Verma"
                        class="w-full px-3 py-2 rounded-xl border border-gray-200"></div><div><label class="block font-medium text-gray-700 mb-1">Work Email</label><input type="email" id="admNewEmpEmail" required placeholder="priya@company.com"
                        class="w-full px-3 py-2 rounded-xl border border-gray-200"></div><div><label class="block font-medium text-gray-700 mb-1">Designation</label><input type="text" id="admNewEmpDesig" required placeholder="Backend Developer"
                        class="w-full px-3 py-2 rounded-xl border border-gray-200"></div><div><label class="block font-medium text-gray-700 mb-1">Role Tier</label><select id="admNewEmpRole" class="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"><option value="INTERN">INTERN (L6)</option><option value="MEMBER" selected>MEMBER (L5)</option><option value="TEAM_LEAD">TEAM_LEAD (L4)</option><option value="MANAGER">MANAGER (L3)</option><option value="HR">HR (L2)</option></select></div><div><label class="block font-medium text-gray-700 mb-1">Reporting Manager / Lead</label><select id="admNewEmpMgr" class="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"><option value="">Top Level (No Manager)</option></select></div><div class="sm:col-span-2 lg:col-span-3 flex justify-end pt-1"><button type="submit" id="admAddEmpBtn" class="w-full sm:w-auto py-2.5 px-5 rounded-xl bg-[#1E6B52] hover:bg-[#15523E] text-white font-semibold cursor-pointer">
                        + Create Employee Account
                    </button></div></form><div id="admCreatedCredsBox" class="hidden mt-4 p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#065F46]"></div></div><!-- User Role & Reporting Structure Table --><div class="bg-white rounded-2xl border border-[#E6ECE8] p-4 sm:p-5 mt-4"><div class="flex items-center justify-between flex-wrap gap-2 mb-4"><div><h2 class="text-sm font-semibold text-gray-900">Workspace Members, Role Structure &amp; Reporting Lines</h2><p class="text-[11px] text-gray-400">Assign reporting managers, update role tiers (Max 3 Admins), or reset an employee's Face ID</p></div><span id="adminSlotBadge" class="text-xs font-medium px-3 py-1 rounded-full bg-[#EBF3EF] text-[#1E6B52]">Admins: 1 / 3</span></div><div class="overflow-x-auto"><table class="w-full min-w-[740px] text-left border-collapse"><thead><tr class="border-b border-[#F0F4F2] text-[11px] font-semibold uppercase tracking-wider text-gray-400"><th class="py-2.5">ID</th><th class="py-2.5">Employee</th><th class="py-2.5">Designation</th><th class="py-2.5">Reports To</th><th class="py-2.5">Role Tier</th><th class="py-2.5 text-right">Actions</th></tr></thead><tbody id="adminUsersTableBody" class="divide-y divide-[#F0F4F2] text-xs"><tr><td colspan="6" class="py-6 text-center text-gray-400">Loading workspace members...</td></tr></tbody></table></div></div>
    `;

    await Promise.all([loadAdminDashboardData(), loadOfficeWifiConfig()]);
}

let __admDetectedIp = "";

async function loadOfficeWifiConfig() {
    const badge = document.getElementById("admDetectedIpBadge");
    const input = document.getElementById("admOfficeAllowedIps");
    try {
        const net = await apiRequest("/attendance/office-network");
        __admDetectedIp = net.current_ip || "";
        if (badge) badge.textContent = `Current IP: ${__admDetectedIp || "unknown"}`;
        if (input && net.allowed_ips) input.value = net.allowed_ips;
    } catch (err) {
        console.error("Office Wi-Fi load error:", err);
        try {
            const res = await fetch("https://api.ipify.org?format=json");
            const ipData = await res.json();
            __admDetectedIp = ipData.ip || "";
            if (badge) badge.textContent = `Current IP: ${__admDetectedIp} (Backend syncing)`;
        } catch (_) {
            if (badge) badge.textContent = `Error: ${err.message || "Backend unavailable"}`;
        }
    }
}

function fillCurrentWifiIp() {
    const input = document.getElementById("admOfficeAllowedIps");
    if (!input || !__admDetectedIp) return;
    const existing = input.value
        .split(",")
        .map(s => s.trim())
        .filter(Boolean);
    if (!existing.includes(__admDetectedIp)) {
        existing.push(__admDetectedIp);
    }
    input.value = existing.join(", ");
}

async function handleSaveOfficeWifi(e) {
    e.preventDefault();
    const btn = document.getElementById("admSaveWifiBtn");
    const allowed_ips = document.getElementById("admOfficeAllowedIps").value.trim();
    if (!allowed_ips) return;

    btn.disabled = true;
    btn.textContent = "Saving...";
    try {
        await apiRequest("/attendance/office-network", "PUT", { allowed_ips });
        if (typeof showToast === "function") showToast("Office Wi-Fi IP saved!", "success");
    } catch (err) {
        if (typeof showToast === "function") showToast(err.message || "Could not save Office IP.", "error");
    } finally {
        btn.disabled = false;
        btn.textContent = "Save Office IP";
    }
}

async function resetEmployeeFaceId(userId, name) {
    if (!confirm(`Reset registered Face ID for ${name}? They will register their face again on next check-in.`)) return;
    try {
        await apiRequest(`/attendance/face/${userId}`, "DELETE");
        if (typeof showToast === "function") showToast(`Face ID reset for ${name}.`, "success");
    } catch (err) {
        if (typeof showToast === "function") showToast(err.message || "Could not reset Face ID.", "error");
    }
}

async function handleAdminAddEmployee(e) {
    e.preventDefault();
    const btn = document.getElementById("admAddEmpBtn");
    const credsBox = document.getElementById("admCreatedCredsBox");
    btn.disabled = true;
    btn.textContent = "Creating...";

    try {
        const mgrVal = document.getElementById("admNewEmpMgr").value.trim();
        const empCodeVal = document.getElementById("admNewEmpCode").value.trim();
        const res = await apiRequest("/users/admin/add-employee", "POST", {
            employee_code: empCodeVal,
            full_name: document.getElementById("admNewEmpName").value.trim(),
            email: document.getElementById("admNewEmpEmail").value.trim(),
            designation: document.getElementById("admNewEmpDesig").value.trim(),
            role_tier: document.getElementById("admNewEmpRole").value,
            manager_id: mgrVal ? parseInt(mgrVal, 10) : null
        });

        e.target.reset();
        if (credsBox) {
            credsBox.classList.remove("hidden");
            credsBox.innerHTML = `
                <b> Employee Account Created!</b> Share these first-login credentials with <b>${res.employee.full_name}</b> (${res.employee.employee_code || "#" + res.employee.id}):<br><div class="mt-1.5 font-mono text-[12px] bg-white px-3 py-2 rounded-lg border border-[#A7F3D0]">
                    Employee ID: <b>${res.employee.employee_code || "#" + res.employee.id}</b> &nbsp;|&nbsp; Email: <b>${res.employee.email}</b> &nbsp;|&nbsp; Temporary Password: <b>${res.temp_password}</b></div><span class="block mt-1 text-[11px] opacity-80">The employee will set their own personal password upon first sign-in.</span>
            `;
        }
        if (typeof showToast === "function") showToast("Employee account created!", "success");
        await loadAdminDashboardData();
    } catch (err) {
        if (typeof showToast === "function") showToast(err.message || "Could not create employee.", "error");
    } finally {
        btn.disabled = false;
        btn.textContent = "+ Create Employee Account";
    }
}

async function loadAdminDashboardData() {
    try {
        const [overview, orgTree] = await Promise.all([
            apiRequest("/admin/overview"),
            apiRequest("/users/org-tree")
        ]);

        const users = flattenOrgTree(orgTree).sort(
            (a, b) => (ADMIN_ROLE_ORDER[a.role_tier] || 99) - (ADMIN_ROLE_ORDER[b.role_tier] || 99)
        );

        document.getElementById("admTotalUsers").textContent = overview.total_users;
        document.getElementById("admTotalTasks").textContent = overview.total_tasks;
        document.getElementById("admBlockers").textContent = overview.active_blockers;
        document.getElementById("admLeaves").textContent = overview.pending_leaves;
        document.getElementById("admQueries").textContent = overview.open_queries;

        const adminCount = users.filter(u => u.role_tier === "ADMIN").length;
        document.getElementById("adminSlotBadge").textContent = `Admins: ${adminCount} / 3`;

        const newEmpMgrSelect = document.getElementById("admNewEmpMgr");
        if (newEmpMgrSelect) {
            newEmpMgrSelect.innerHTML = buildManagerSelectOptions(users, currentUser.id, null);
        }

        const tbody = document.getElementById("adminUsersTableBody");
        tbody.innerHTML = users.map(u => {
            const isSelf = u.id === currentUser.id;
            const displayId = u.employee_code || `#${parseInt(u.id, 10) || u.id}`;
            const mgrOptions = buildManagerSelectOptions(users, u.manager_id, u.id);

            return `
                <tr class="hover:bg-[#F9FBFA]"><td class="py-3 text-gray-700 font-mono font-semibold">${displayId}</td><td class="py-3"><p class="font-semibold text-gray-900">${u.full_name} ${isSelf ? '<span class="text-[10px] text-[#1E6B52]">(You)</span>' : ''}</p><p class="text-[11px] text-gray-400">${u.email}</p></td><td class="py-3 text-gray-600">${u.designation}</td><td class="py-3"><select id="mgr-${u.id}" class="max-w-[200px] px-2.5 py-1 rounded-lg border border-gray-200 bg-white text-xs">
                            ${mgrOptions}
                        </select></td><td class="py-3"><select id="role-${u.id}" class="px-2.5 py-1 rounded-lg border border-gray-200 text-xs font-medium ${u.role_tier === 'ADMIN' ? 'bg-amber-50 text-amber-800 border-amber-200' : ''}"><option value="INTERN" ${u.role_tier === 'INTERN' ? 'selected' : ''}>INTERN</option><option value="MEMBER" ${u.role_tier === 'MEMBER' ? 'selected' : ''}>MEMBER</option><option value="TEAM_LEAD" ${u.role_tier === 'TEAM_LEAD' ? 'selected' : ''}>TEAM_LEAD</option><option value="MANAGER" ${u.role_tier === 'MANAGER' ? 'selected' : ''}>MANAGER</option><option value="HR" ${u.role_tier === 'HR' ? 'selected' : ''}>HR</option><option value="ADMIN" ${u.role_tier === 'ADMIN' ? 'selected' : ''}>ADMIN</option></select></td><td class="py-3 text-right whitespace-nowrap space-x-1.5"><button onclick="saveUserAdminChanges(${u.id})" class="px-3 py-1 rounded-lg bg-[#1E6B52] hover:bg-[#15523E] text-white text-[11px] font-medium cursor-pointer">
                            Save
                        </button><button onclick="resetEmployeeFaceId(${u.id}, '${String(u.full_name || '').replace(/'/g, "\\'")}')" class="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 text-[11px] hover:bg-amber-100 cursor-pointer">
                            Reset Face
                        </button>
                        ${!isSelf ? `
                            <button onclick="deleteUserByAdmin(${u.id}, '${String(u.full_name || '').replace(/'/g, "\\'")}')" class="px-2.5 py-1 rounded-lg bg-red-50 text-red-600 text-[11px] hover:bg-red-100 cursor-pointer">
                                Remove
                            </button>
                        ` : ''}
                    </td></tr>
            `;
        }).join("");
    } catch (err) {
        console.error("Admin load error:", err);
    }
}

async function saveUserAdminChanges(userId) {
    const role_tier = document.getElementById(`role-${userId}`).value;
    const mgrVal = document.getElementById(`mgr-${userId}`).value;
    const payload = {
        role_tier,
        manager_id: mgrVal ? parseInt(mgrVal, 10) : null
    };

    try {
        await apiRequest(`/admin/users/${userId}`, "PATCH", payload);
        if (window.LivePresence) await window.LivePresence.refresh(true);
        if (typeof showToast === "function") showToast("Role & reporting manager updated!", "success");
        await loadAdminDashboardData();
    } catch (err) {
        if (typeof showToast === "function") showToast(err.message, "error");
        await loadAdminDashboardData();
    }
}

async function deleteUserByAdmin(userId, name) {
    if (!confirm(`Are you sure you want to remove ${name} from the workspace?`)) return;
    try {
        await apiRequest(`/admin/users/${userId}`, "DELETE");
        if (typeof showToast === "function") showToast(`${name} removed from workspace.`, "info");
        await loadAdminDashboardData();
    } catch (err) {
        if (typeof showToast === "function") showToast(err.message, "error");
    }
}


// === ZEN_ADMIN_SHIFT_START ===
async function saveZenShiftAndWorkingHours(e) {
  e.preventDefault();
  if (!currentUser || !["ADMIN", "HR"].includes(currentUser.role_tier)) return;

  const selVal = document.getElementById("admShiftHoursSelect")?.value || "8";
  const customVal = parseFloat(document.getElementById("admCustomHoursInput")?.value || "");
  const hours = Number.isFinite(customVal) && customVal > 0 ? customVal : parseFloat(selVal) || 8;
  const shift8to8 = Boolean(document.getElementById("admShift8to8Toggle")?.checked);

  localStorage.setItem("zenwork_daily_working_hours_v1", String(hours));
  localStorage.setItem("zenwork_shift_8am_8pm_v1", String(shift8to8));
  const deptName = (document.getElementById("admWkndDeptInput")?.value || "DEFAULT").trim().toUpperCase() || "DEFAULT";
  const checkedDays = Array.from(document.querySelectorAll(".adm-wknd-day:checked")).map(el => el.value);
  const wDaysFinal = checkedDays.length ? checkedDays : ["SUNDAY"];
  const wkTargetRaw = parseFloat(document.getElementById("admWeeklyTargetInput")?.value || "");
  const wkTarget = Number.isFinite(wkTargetRaw) && wkTargetRaw > 0 ? wkTargetRaw : null;

  let deptMap = {};
  try { deptMap = JSON.parse(localStorage.getItem("zenwork_dept_weekends_v1") || "{}"); } catch (_) {}
  deptMap[deptName] = { weekend_days: wDaysFinal, weekend_count: wDaysFinal.length, weekly_target_hours: wkTarget };
  localStorage.setItem("zenwork_dept_weekends_v1", JSON.stringify(deptMap));
  try {
    await apiRequest("/attendance/shift-policy", "PUT", {
      shift_hours: hours,
      shift_start: shift8to8 ? "08:00" : "09:00",
      shift_end: shift8to8 ? "20:00" : "17:00",
      department_weekends: { [deptName]: deptMap[deptName] }
    });
  } catch (_) {}

  try {
    await apiRequest("/admin/working-hours", "PUT", {
      daily_working_hours: hours,
      grace_minutes: 15,
      office_timing: shift8to8 ? "8am-8pm" : "Custom"
    });
  } catch (_) {}

  if (typeof showToast === "function") showToast(`Saved ${hours}h daily working hours!`, "success");
  await renderAdminSection();
}

function injectZenAdminShiftCard() {
  const container = document.getElementById("section-dynamic");
  if (!container || !currentUser || !["ADMIN", "HR"].includes(currentUser.role_tier)) return;
  if (document.getElementById("zenAdmShiftPolicyCard")) return;

  const wh = typeof getZenShiftHours === "function" ? getZenShiftHours() : 8;
  const shift8to8 = typeof isZen8to8ShiftEnabled === "function" ? isZen8to8ShiftEnabled() : true;

  const card = document.createElement("div");
  card.id = "zenAdmShiftPolicyCard";
  card.className = "bg-white rounded-2xl border border-[#E6ECE8] p-4 sm:p-5 mt-4";
  card.innerHTML = `
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-[#F0F4F2]">
      <div>
        <h2 class="text-sm font-semibold text-gray-900">Shift &amp; Daily Working Hours</h2>
        <p class="text-xs text-gray-500 mt-0.5">
          ${shift8to8 ? "Shift Window: <strong class='text-gray-900'>8:00 AM – 8:00 PM</strong> · " : ""}Daily Login Target: <strong class="text-gray-900">${wh}h</strong>
        </p>
      </div>
      <div class="flex items-center gap-2 flex-wrap">
        ${shift8to8 ? `<span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#EBF3EF] text-[#1E6B52]">8am – 8pm Shift</span>` : ""}
        <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-800">${wh}h / day</span>
      </div>
    </div>
    <form onsubmit="saveZenShiftAndWorkingHours(event)" class="mt-3.5 space-y-3 text-xs">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block font-medium text-gray-700 mb-1">Daily Working Hours (8h / 9h / 10h)</label>
          <select id="admShiftHoursSelect" class="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white">
            <option value="8" ${wh === 8 ? "selected" : ""}>8h Daily</option>
            <option value="9" ${wh === 9 ? "selected" : ""}>9h Daily</option>
            <option value="10" ${wh === 10 ? "selected" : ""}>10h Daily</option>
          </select>
        </div>
        <div>
          <label class="block font-medium text-gray-700 mb-1">Custom Working Hours</label>
          <input id="admCustomHoursInput" type="number" step="0.5" min="1" max="16" placeholder="e.g. 8.5 or 11"
            class="w-full px-3 py-2 rounded-xl border border-gray-200">
        </div>
      </div>

      <div class="pt-3 border-t border-[#F0F4F2] space-y-2.5">
        <div class="flex items-center justify-between flex-wrap gap-2">
          <label class="block font-semibold text-gray-800">Department Weekend Rules &amp; Weekly Target</label>
          <span class="text-[11px] text-gray-500">Marks selected days as "Weekend" &amp; sets last-working-day hours check</span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block font-medium text-gray-700 mb-1">Department Name (e.g. DEV, HR, SALES, DEFAULT)</label>
            <input id="admWkndDeptInput" type="text" value="DEFAULT" placeholder="e.g. DEV"
              class="w-full px-3 py-2 rounded-xl border border-gray-200 uppercase">
          </div>
          <div>
            <label class="block font-medium text-gray-700 mb-1">Weekly Target Hours Override (Optional, e.g. 39)</label>
            <input id="admWeeklyTargetInput" type="number" step="0.5" min="1" max="120" placeholder="Auto: working days × shift hours"
              class="w-full px-3 py-2 rounded-xl border border-gray-200">
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2 pt-1">
          ${["MONDAY","TUESDAY","WEDNESDAY","THURSDAY","FRIDAY","SATURDAY","SUNDAY"].map(d => `
            <label class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-gray-200 bg-[#F9FBFA] cursor-pointer text-[11px] font-medium text-gray-700">
              <input type="checkbox" value="${d}" ${d === "SUNDAY" ? "checked" : ""} class="adm-wknd-day w-3.5 h-3.5">
              <span>${d.slice(0,3)}</span>
            </label>
          `).join("")}
        </div>
      </div>
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
        <label class="inline-flex items-center gap-2 cursor-pointer text-gray-700 font-medium">
          <input type="checkbox" id="admShift8to8Toggle" ${shift8to8 ? "checked" : ""} class="w-4 h-4">
          <span>Enable 8am – 8pm shift</span>
        </label>
        <button type="submit" class="px-4 py-2 rounded-xl bg-[#1E6B52] hover:bg-[#15523E] text-white font-semibold cursor-pointer">
          Save Working Hours
        </button>
      </div>
    </form>
  `;

  const ipCard = document.getElementById("admOfficeAllowedIps")?.closest("div.bg-white");
  if (ipCard && ipCard.parentElement) {
    ipCard.insertAdjacentElement("afterend", card);
  } else {
    container.appendChild(card);
  }
}

const _origRenderAdminSection = renderAdminSection;
renderAdminSection = async function () {
  await _origRenderAdminSection();
  injectZenAdminShiftCard();
};
// === ZEN_ADMIN_SHIFT_END ===

window.addEventListener("DOMContentLoaded", () => {
  const origRender = window.renderAdminSection;
  if (typeof origRender === "function" && !origRender._zenHrWrapped) {
    const wrapped = async function () {
      if (typeof currentUser !== "undefined" && currentUser && currentUser.role_tier === "HR") {
        const container = document.getElementById("section-dynamic");
        if (container) {
          container.innerHTML = `<div id="admOfficeAllowedIps" class="hidden"></div><div id="zenHrPolicyHost"></div>`;
          if (typeof injectZenAdminShiftCard === "function") injectZenAdminShiftCard();
          return;
        }
      }
      return await origRender.apply(this, arguments);
    };
    wrapped._zenHrWrapped = true;
    window.renderAdminSection = wrapped;
  }
});
