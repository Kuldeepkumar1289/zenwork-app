
// __zenLockPunchBtnHelper: lock punch button after checkout until next day
function __zenSyncPunchButtonState(att) {
  const btn = document.getElementById("punchActionBtn");
  const statusLabel = document.getElementById("shiftStatusLabel");
  const pulseDot = document.getElementById("livePulseDot");
  if (!btn) return;

  if (!att) {
    btn.textContent = "Check in";
    btn.disabled = false;
    btn.className = btn.className.replace(/opacity-60|cursor-not-allowed/g, "").trim();
    if (statusLabel) statusLabel.textContent = "Not checked in";
  } else if (!att.punch_out) {
    btn.textContent = "Check out";
    btn.disabled = false;
    btn.className = btn.className.replace(/opacity-60|cursor-not-allowed/g, "").trim();
    if (statusLabel) statusLabel.textContent = "Checked in";
    if (pulseDot) pulseDot.className = "w-1.5 h-1.5 rounded-full bg-[#1E6B52] animate-pulse";
  } else {
    btn.textContent = "Shift Completed";
    btn.disabled = true;
    if (!btn.className.includes("opacity-60")) btn.className += " opacity-60 cursor-not-allowed";
    if (statusLabel) statusLabel.textContent = "Checked out for today";
    if (pulseDot) pulseDot.className = "w-1.5 h-1.5 rounded-full bg-gray-400";
  }
}

/* =========================================================
   attendance_ui.js — Scannable Daily Hours Cards & Mobile-First Leaves
   ========================================================= */

let currentLeaveFilter = "ALL";
let cachedLeavesList = [];

function _fmtHrsPretty(hrs) {
  const totalMins = Math.max(0, Math.round((Number(hrs) || 0) * 60));
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h 00m`;
  return `${m} min`;
}

async function renderAttendanceSection() {
  const container = document.getElementById("section-dynamic");
  if (!container) return;

  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  container.innerHTML = `
    <div class="space-y-5">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 class="text-xl sm:text-2xl font-semibold text-gray-900">Attendance &amp; Leaves</h1>
          <p class="text-xs text-gray-500 mt-0.5">Per-day check-in hours, shift logs, and WFH / leave status.</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          ${typeof openRegularizeModal === "function" ? `
            <button onclick="openRegularizeModal()" class="px-3.5 py-2 rounded-xl border border-[#DCE5DF] bg-white hover:bg-gray-50 text-gray-700 text-xs font-medium transition cursor-pointer">
              Regularize
            </button>
          ` : ""}
          <button onclick="openLeaveModal('WFH')" class="px-3.5 py-2 rounded-xl bg-[#EBF3EF] hover:bg-[#DCECE4] text-[#1E6B52] text-xs font-semibold transition cursor-pointer">
            + Apply WFH
          </button>
          <button onclick="openLeaveModal('CASUAL')" class="px-4 py-2 rounded-xl bg-[#1E6B52] hover:bg-[#15523E] text-white text-xs font-semibold transition cursor-pointer">
            + Apply Leave
          </button>
        </div>
      </div>

      <!-- 4 Responsive KPI Cards (2x2 on Mobile, 4x1 on Desktop) -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div class="bg-white p-4 rounded-2xl border border-[#E6ECE8]">
          <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#E6F4EA] text-[#1E6B52]">Today's Shift</span>
          <p id="attTabTimer" class="text-xl sm:text-2xl font-bold text-gray-900 mt-2">0 min</p>
          <p id="attTabHours" class="text-[11px] text-gray-400 mt-0.5">0.00 hrs logged</p>
        </div>

        <div class="bg-white p-4 rounded-2xl border border-[#E6ECE8]">
          <div class="flex items-center justify-between">
            <span class="text-xs text-gray-500">Leave Balance</span>
            <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">+2 / mo</span>
          </div>
          <p id="attLeaveBal" class="text-xl sm:text-2xl font-bold text-gray-900 mt-2">-- days</p>
          <p class="text-[11px] text-gray-400 mt-0.5">Carry-forward (min -5)</p>
        </div>

        <div class="bg-white p-4 rounded-2xl border border-[#E6ECE8]">
          <div class="flex items-center justify-between">
            <span class="text-xs text-gray-500">Monthly WFH</span>
            <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-purple-50 text-purple-700">Resets monthly</span>
          </div>
          <p id="attWfhBal" class="text-xl sm:text-2xl font-bold text-gray-900 mt-2">-- / 2</p>
          <p class="text-[11px] text-gray-400 mt-0.5">Refreshes every month</p>
        </div>

        <div class="bg-white p-4 rounded-2xl border border-[#E6ECE8]">
          <span class="text-xs text-gray-500">Today's Mode</span>
          <p id="attTabMode" class="text-xl sm:text-2xl font-bold text-[#1E6B52] mt-2">Office</p>
          <p class="text-[11px] text-gray-400 mt-0.5">Active workspace status</p>
        </div>
      </div>

      <!-- PER-DAY CHECK-IN HOURS LOG (Visual Day Cards instead of SQL Table) -->
      <div class="bg-white rounded-2xl border border-[#E6ECE8] p-4 sm:p-5">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-[#F0F4F2]">
          <div>
            <h2 class="text-sm font-semibold text-gray-900">Daily Check-In &amp; Work Hours</h2>
            <p id="monthlySummarySub" class="text-xs text-gray-500 mt-0.5">Loading monthly summary...</p>
          </div>
          <div class="flex items-center gap-2">
            <label for="attMonthPicker" class="text-xs text-gray-500 font-medium">Month:</label>
            <input type="month" id="attMonthPicker" value="${defaultMonth}"
              onchange="loadMonthlyAttendanceHistory(this.value)"
              class="px-3 py-1.5 rounded-xl border border-[#DCE5DF] text-xs font-medium text-gray-800 bg-[#F9FBFA] focus:outline-none focus:border-[#1E6B52]">
          </div>
        </div>

        <div id="monthlyHistoryCards" class="mt-4 space-y-2.5">
          <div class="py-8 text-center text-xs text-gray-400">Loading daily check-in hours...</div>
        </div>
      </div>

      <!-- LEAVE & WFH APPROVAL QUEUE (Clean Scannable Cards) -->
      <div class="bg-white rounded-2xl border border-[#E6ECE8] p-4 sm:p-5">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-[#F0F4F2]">
          <div>
            <h2 class="text-sm font-semibold text-gray-900">Leave &amp; WFH Requests</h2>
            <p class="text-xs text-gray-500 mt-0.5">Balances update automatically on Manager or HR approval.</p>
          </div>
          <div class="flex items-center gap-1.5 text-xs">
            <button onclick="setLeaveTabFilter('ALL')" id="leave-tab-ALL" class="leave-tab-btn px-3 py-1.5 rounded-lg bg-[#EBF3EF] text-[#1E6B52] font-semibold">All</button>
            <button onclick="setLeaveTabFilter('LEAVE')" id="leave-tab-LEAVE" class="leave-tab-btn px-3 py-1.5 rounded-lg text-gray-500 hover:bg-gray-50">Leaves</button>
            <button onclick="setLeaveTabFilter('WFH')" id="leave-tab-WFH" class="leave-tab-btn px-3 py-1.5 rounded-lg text-gray-500 hover:bg-gray-50">WFH</button>
          </div>
        </div>

        <div id="leavesCardsList" class="mt-4 space-y-2.5">
          <div class="py-8 text-center text-xs text-gray-400">Loading requests...</div>
        </div>
      </div>
    </div>

    <!-- Apply Leave / WFH Modal -->
    <div id="leaveModal" class="hidden fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div class="bg-white rounded-2xl border border-[#E6ECE8] w-full max-w-md p-5 sm:p-6 shadow-xl">
        <div class="flex items-center justify-between mb-4">
          <h3 class="text-base font-semibold text-gray-900">Apply for Leave or WFH</h3>
          <button onclick="closeLeaveModal()" class="text-gray-400 hover:text-gray-700 text-lg cursor-pointer">&times;</button>
        </div>
        <form id="applyLeaveForm" class="space-y-3.5 text-xs">
          <div>
            <label class="block font-medium text-gray-700 mb-1">Request Category</label>
            <select id="leaveType" class="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-white focus:border-[#1E6B52] focus:outline-none">
              <option value="WFH">Work From Home (WFH)</option>
              <option value="CASUAL">Casual Leave</option>
              <option value="SICK">Sick Leave</option>
              <option value="EARNED">Earned Leave</option>
            </select>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-medium text-gray-700 mb-1">Start Date</label>
              <input type="date" id="leaveStartDate" required class="w-full px-3 py-2 rounded-xl border border-gray-200">
            </div>
            <div>
              <label class="block font-medium text-gray-700 mb-1">End Date</label>
              <input type="date" id="leaveEndDate" required class="w-full px-3 py-2 rounded-xl border border-gray-200">
            </div>
          </div>
          <div>
            <label class="block font-medium text-gray-700 mb-1">Short Reason</label>
            <textarea id="leaveReason" rows="2" required placeholder="Brief reason or WFH plan..."
              class="w-full px-3 py-2 rounded-xl border border-gray-200 focus:border-[#1E6B52] focus:outline-none"></textarea>
          </div>
          <div class="pt-2 flex justify-end gap-2">
            <button type="button" onclick="closeLeaveModal()" class="px-4 py-2 rounded-xl border border-gray-200 text-gray-600 cursor-pointer">Cancel</button>
            <button type="submit" class="px-4 py-2 rounded-xl bg-[#1E6B52] hover:bg-[#15523E] text-white font-semibold cursor-pointer">Submit</button>
          </div>
        </form>
      </div>
    </div>
  `;

  document.getElementById("applyLeaveForm").addEventListener("submit", handleLeaveSubmit);

  await Promise.all([
    loadQuotasData(),
    loadMonthlyAttendanceHistory(defaultMonth),
    loadLeavesData()
  ]);
}

async function loadQuotasData() {
  try {
    const q = await apiRequest("/attendance/quotas");
    const leaveEl = document.getElementById("attLeaveBal");
    const wfhEl = document.getElementById("attWfhBal");
    if (leaveEl && q.leave_balance !== undefined) leaveEl.textContent = `${q.leave_balance} days`;
    if (wfhEl && q.wfh_balance !== undefined) wfhEl.textContent = `${q.wfh_balance} / 2`;
  } catch (_) {}
}

async function loadMonthlyAttendanceHistory(monthStr) {
  const listEl = document.getElementById("monthlyHistoryCards");
  const subEl = document.getElementById("monthlySummarySub");
  if (!listEl) return;

  try {
    const res = await apiRequest(`/attendance/me/history?month=${encodeURIComponent(monthStr)}`);
    const records = res?.records || [];

    if (subEl) {
      subEl.innerHTML = `Total: <strong class="text-gray-900">${_fmtHrsPretty(res.total_hours || 0)}</strong> across <strong class="text-gray-900">${res.present_days || 0} day(s)</strong>`;
    }

    const todayIso = new Date().toISOString().split("T")[0];
    const todayRec = records.find(r => r.date === todayIso);
    if (todayRec) {
      const hrsEl = document.getElementById("attTabHours");
      const timerEl = document.getElementById("attTabTimer");
      if (hrsEl) hrsEl.textContent = `${Number(todayRec.total_hours || 0).toFixed(2)} hrs logged`;
      if (timerEl) timerEl.textContent = _fmtHrsPretty(todayRec.total_hours);
    }

    if (!records.length) {
      listEl.innerHTML = `
        <div class="py-8 text-center rounded-2xl bg-[#F9FBFA] border border-dashed border-[#DCE5DF]">
          <p class="text-xs font-medium text-gray-600">No check-ins logged in ${monthStr}</p>
          <p class="text-[11px] text-gray-400 mt-1">Click Check in on the right panel to start tracking your shift.</p>
        </div>
      `;
      return;
    }

    const fmtClock = (iso) => {
      if (!iso) return `<span class="text-emerald-700 font-semibold">Active Shift</span>`;
      const s = iso.endsWith("Z") ? iso : iso + "Z";
      return new Date(s).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    };

    const fmtDate = (dStr) => {
      const d = new Date(dStr + "T00:00:00");
      return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    };

    const statusStyles = {
      PRESENT: "bg-[#E6F4EA] text-[#1E6B52]",
      HALF_DAY: "bg-amber-50 text-amber-700",
      ON_LEAVE: "bg-purple-50 text-purple-700",
      ABSENT: "bg-red-50 text-red-700"
    };

    listEl.innerHTML = records.map(r => {
      const hrs = Number(r.total_hours || 0);
      const isLive = !r.punch_out && Boolean(r.punch_in);
      const pct = Math.min(100, Math.round((hrs / 8) * 100));
      const cleanNote = r.notes && r.notes !== "Checked in via Zenwork" ? r.notes : "";

      return `
        <div class="p-3.5 sm:p-4 rounded-2xl border border-[#E6ECE8] bg-[#FCFDFC] hover:border-[#C5D8CE] transition">
          <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <!-- Left: Date + Status + Shift Time Pills -->
            <div class="space-y-1.5">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-sm font-semibold text-gray-900">${fmtDate(r.date)}</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${statusStyles[r.status] || "bg-gray-100 text-gray-700"}">
                  ${(r.status || "PRESENT").replace("_", " ")}
                </span>
                ${isLive ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">● Live</span>` : ""}
              </div>

              <div class="flex flex-wrap items-center gap-2 text-xs text-gray-600">
                <span class="px-2.5 py-1 rounded-lg bg-white border border-[#E6ECE8] font-medium">
                  In: <strong class="text-gray-900">${fmtClock(r.punch_in)}</strong>
                </span>
                <span class="text-gray-400">→</span>
                <span class="px-2.5 py-1 rounded-lg bg-white border border-[#E6ECE8] font-medium">
                  Out: ${fmtClock(r.punch_out)}
                </span>
                ${cleanNote ? `<span class="text-[11px] text-gray-500 truncate max-w-xs">• ${cleanNote}</span>` : ""}
              </div>
            </div>

            <!-- Right: Prominent Per-Day Check-In Hours + Target Bar -->
            <div class="sm:text-right sm:min-w-[145px] pt-2 sm:pt-0 border-t sm:border-t-0 border-[#F0F4F2]">
              <div class="flex sm:justify-end items-baseline gap-1.5">
                <span class="text-base font-bold text-[#1E6B52]">${_fmtHrsPretty(hrs)}</span>
                <span class="text-[11px] text-gray-400">/ 8h</span>
              </div>
              <div class="w-full sm:w-32 h-1.5 bg-gray-100 rounded-full overflow-hidden mt-1.5 sm:ml-auto">
                <div class="h-full bg-[#1E6B52] rounded-full transition-all" style="width: ${pct}%"></div>
              </div>
            </div>
          </div>
        </div>
      `;
    }).join("");
  } catch (err) {
    listEl.innerHTML = `<p class="py-5 text-center text-xs text-red-500">Could not load attendance log: ${err.message || ""}</p>`;
  }
}

function openLeaveModal(defaultType = "WFH") {
  const modal = document.getElementById("leaveModal");
  const select = document.getElementById("leaveType");
  if (select) select.value = defaultType;
  if (modal) modal.classList.remove("hidden");
}

function closeLeaveModal() {
  document.getElementById("leaveModal")?.classList.add("hidden");
}

async function handleLeaveSubmit(e) {
  e.preventDefault();
  const payload = {
    leave_type: document.getElementById("leaveType").value,
    start_date: document.getElementById("leaveStartDate").value,
    end_date: document.getElementById("leaveEndDate").value,
    reason: document.getElementById("leaveReason").value.trim()
  };

  try {
    await apiRequest("/attendance/leaves", "POST", payload);
    closeLeaveModal();
    e.target.reset();
    await loadLeavesData();
  } catch (err) {
    alert("Failed to submit: " + err.message);
  }
}

function setLeaveTabFilter(filterKey) {
  currentLeaveFilter = filterKey;
  document.querySelectorAll(".leave-tab-btn").forEach(btn => {
    btn.classList.remove("bg-[#EBF3EF]", "text-[#1E6B52]", "font-semibold");
    btn.classList.add("text-gray-500");
  });
  const active = document.getElementById(`leave-tab-${filterKey}`);
  if (active) {
    active.classList.add("bg-[#EBF3EF]", "text-[#1E6B52]", "font-semibold");
    active.classList.remove("text-gray-500");
  }
  renderLeavesCards();
}

async function loadLeavesData() {
  try {
    const leaves = await apiRequest("/attendance/leaves");
    cachedLeavesList = Array.isArray(leaves) ? leaves : [];

    const todayStr = new Date().toISOString().split("T")[0];
    const activeWfh = cachedLeavesList.find(
      l => l.leave_type === "WFH" && l.status === "APPROVED" && l.start_date <= todayStr && l.end_date >= todayStr
    );
    const modeEl = document.getElementById("attTabMode");
    if (modeEl && activeWfh) modeEl.textContent = "WFH";

    renderLeavesCards();
  } catch (err) {
    console.error(err);
  }
}

function renderLeavesCards() {
  const listEl = document.getElementById("leavesCardsList");
  if (!listEl) return;

  const filtered = cachedLeavesList.filter(item => {
    if (currentLeaveFilter === "ALL") return true;
    if (currentLeaveFilter === "WFH") return item.leave_type === "WFH";
    return item.leave_type !== "WFH";
  });

  if (!filtered.length) {
    listEl.innerHTML = `
      <div class="py-7 text-center rounded-2xl bg-[#F9FBFA] border border-dashed border-[#DCE5DF]">
        <p class="text-xs text-gray-500">No requests in this view.</p>
      </div>
    `;
    return;
  }

  const canApprove = Boolean(
    currentUser && (currentUser.role_tier === "MANAGER" || currentUser.role_tier === "HR")
  );

  const statusBadges = {
    PENDING: "bg-amber-50 text-amber-700 border border-amber-200",
    APPROVED: "bg-[#E6F4EA] text-[#1E6B52]",
    REJECTED: "bg-red-50 text-red-700"
  };

  listEl.innerHTML = filtered.map(item => {
    const applicantName = item.applicant ? item.applicant.full_name : `Member #${item.user_id}`;
    const isWfh = item.leave_type === "WFH";
    const categoryChip = isWfh
      ? `<span class="px-2 py-0.5 rounded-md bg-[#EBF3EF] text-[#1E6B52] font-semibold text-[10px]">WFH</span>`
      : `<span class="px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 font-semibold text-[10px]">${item.leave_type}</span>`;

    return `
      <div class="p-3.5 rounded-2xl border border-[#E6ECE8] bg-[#FCFDFC] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div class="space-y-1 min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-xs font-semibold text-gray-900">${applicantName}</span>
            ${categoryChip}
            <span class="text-[11px] text-gray-500 font-medium">${item.start_date} → ${item.end_date} (${item.days_count}d)</span>
          </div>
          <p class="text-xs text-gray-600 truncate">${item.reason}</p>
        </div>

        <div class="flex items-center justify-between sm:justify-end gap-2 shrink-0">
          <span class="px-2.5 py-1 rounded-full text-[10px] font-semibold ${statusBadges[item.status] || "bg-gray-100 text-gray-600"}">
            ${item.status}
          </span>
          ${(canApprove && item.status === "PENDING") ? `
            <button onclick="reviewLeaveAction(${item.id}, 'APPROVED')" class="px-3 py-1.5 rounded-xl bg-[#1E6B52] text-white text-[11px] font-semibold hover:bg-[#15523E] cursor-pointer">Approve</button>
            <button onclick="reviewLeaveAction(${item.id}, 'REJECTED')" class="px-3 py-1.5 rounded-xl bg-red-50 text-red-600 text-[11px] font-semibold hover:bg-red-100 cursor-pointer">Reject</button>
          ` : (currentUser?.role_tier === "ADMIN" && item.status === "PENDING") ? `
            <span class="text-[10px] text-gray-400">Manager / HR</span>
          ` : ""}
        </div>
      </div>
    `;
  }).join("");
}

async function reviewLeaveAction(requestId, status) {
  try {
    await apiRequest(`/attendance/leaves/${requestId}/review`, "PATCH", { status });
    await Promise.all([loadLeavesData(), loadQuotasData()]);
  } catch (err) {
    alert(err.message);
  }
}


// __zenCleanPunchState: sync punch button cleanly without DOM mutation loops
function zenApplyPunchState(att) {
  const btn = document.getElementById("punchActionBtn");
  const statusLabel = document.getElementById("shiftStatusLabel");
  const pulseDot = document.getElementById("livePulseDot");
  if (!btn) return;

  if (!att) {
    btn.textContent = "Check in";
    btn.disabled = false;
    btn.removeAttribute("disabled");
    btn.classList.remove("opacity-60", "cursor-not-allowed");
    if (statusLabel) statusLabel.textContent = "Not checked in";
    if (pulseDot) pulseDot.className = "w-1.5 h-1.5 rounded-full bg-gray-400";
  } else if (!att.punch_out) {
    btn.textContent = "Check out";
    btn.disabled = false;
    btn.removeAttribute("disabled");
    btn.classList.remove("opacity-60", "cursor-not-allowed");
    if (statusLabel) statusLabel.textContent = "Checked in";
    if (pulseDot) pulseDot.className = "w-1.5 h-1.5 rounded-full bg-[#1E6B52] animate-pulse";
  } else {
    btn.textContent = "Shift Completed";
    btn.disabled = true;
    btn.setAttribute("disabled", "true");
    btn.classList.add("opacity-60", "cursor-not-allowed");
    if (statusLabel) statusLabel.textContent = "Checked out for today";
    if (pulseDot) pulseDot.className = "w-1.5 h-1.5 rounded-full bg-gray-400";
  }
}
