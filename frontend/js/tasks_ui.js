/* =========================================================
   tasks_ui.js — Visual Scannable Task Cards + 1-Week Switcher
   ========================================================= */

let selectedTaskId = null;
let currentTaskFilter = "ALL";
let zenTaskWeekOffset = 0;

function getTaskWeekBounds(offset = 0) {
  const now = new Date();
  const day = now.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon + offset * 7, 0, 0, 0, 0);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 23, 59, 59, 999);
  return { start, end };
}

function formatTaskWeekMeta(offset) {
  const { start, end } = getTaskWeekBounds(offset);
  const opts = { month: "short", day: "numeric" };
  const range = `${start.toLocaleDateString("en-US", opts)} - ${end.toLocaleDateString("en-US", { ...opts, year: "numeric" })}`;
  if (offset === 0) return { title: "This Week", range };
  if (offset === -1) return { title: "Previous Week", range };
  if (offset === 1) return { title: "Next Week", range };
  return { title: offset < 0 ? `${Math.abs(offset)} Weeks Ago` : `In ${offset} Weeks`, range };
}

function filterTasksForWeek(list, offset) {
  const { start, end } = getTaskWeekBounds(offset);
  return (Array.isArray(list) ? list : []).filter((t) => {
    const raw = t.due_date || t.scheduled_date || t.created_at;
    if (!raw) return offset === 0;
    const dt = new Date(raw);
    if (Number.isNaN(dt.getTime())) return offset === 0;
    return dt >= start && dt <= end;
  });
}

function shiftTaskWeek(delta) {
  zenTaskWeekOffset = delta === 0 ? 0 : zenTaskWeekOffset + delta;
  renderMasterTasksList();
}

async function renderTasksSection() {
  const container = document.getElementById("section-dynamic");
  if (!container) return;

  container.innerHTML = `
    <div class="space-y-3.5">
      <div class="flex items-center justify-between gap-3">
        <div>
          <h1 class="text-xl sm:text-2xl font-bold text-gray-900">Tasks</h1>
          <p class="text-xs text-gray-500 mt-0.5 hidden sm:block">Weekly deliverables, status tracking &amp; sign-off.</p>
        </div>
        <button onclick="openTaskModal()" class="bg-[#1E6B52] hover:bg-[#15523E] text-white text-xs font-semibold px-4 py-2 rounded-xl transition cursor-pointer shrink-0">
          + Create task
        </button>
      </div>

      <!-- 1-Week Switcher Bar -->
      <div id="zenTaskWeekBar" class="bg-white rounded-2xl border border-[#E6ECE8] px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div class="flex items-center gap-2.5">
          <button type="button" onclick="shiftTaskWeek(-1)" aria-label="Previous week"
            class="w-8 h-8 rounded-xl border border-gray-200 bg-[#F8FAFC] hover:bg-gray-100 text-gray-900 font-extrabold text-sm flex items-center justify-center cursor-pointer">&lt;</button>
          <div>
            <div id="zenTaskWeekTitle" class="text-xs sm:text-sm font-bold text-gray-900 leading-tight">This Week</div>
            <div id="zenTaskWeekRange" class="text-[11px] text-gray-500">Mon - Sun</div>
          </div>
          <button type="button" onclick="shiftTaskWeek(1)" aria-label="Next week"
            class="w-8 h-8 rounded-xl border border-gray-200 bg-[#F8FAFC] hover:bg-gray-100 text-gray-900 font-extrabold text-sm flex items-center justify-center cursor-pointer">&gt;</button>
        </div>
        <div id="zenTaskWeekAction"></div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div class="lg:col-span-8 bg-white rounded-2xl border border-[#E6ECE8] p-3.5 sm:p-5">
          <!-- Wrapping Pill Filter Strip (Zero Horizontal Scrollbar) -->
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0F4F2] pb-3 mb-3.5">
            <div class="flex flex-wrap items-center gap-1.5 text-xs">
              <button onclick="setTaskTabFilter('ALL')" id="tab-task-ALL" class="task-filter-btn px-3 py-1 rounded-full bg-[#1E6B52] text-white font-semibold cursor-pointer">All</button>
              <button onclick="setTaskTabFilter('TODO')" id="tab-task-TODO" class="task-filter-btn px-3 py-1 rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200 cursor-pointer">To Do</button>
              <button onclick="setTaskTabFilter('IN_PROGRESS')" id="tab-task-IN_PROGRESS" class="task-filter-btn px-3 py-1 rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200 cursor-pointer">In Progress</button>
              <button onclick="setTaskTabFilter('PENDING_REVIEW')" id="tab-task-PENDING_REVIEW" class="task-filter-btn px-3 py-1 rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200 cursor-pointer">Review</button>
              <button onclick="setTaskTabFilter('BLOCKED')" id="tab-task-BLOCKED" class="task-filter-btn px-3 py-1 rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200 cursor-pointer">Blocked</button>
              <button onclick="setTaskTabFilter('COMPLETED')" id="tab-task-COMPLETED" class="task-filter-btn px-3 py-1 rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200 cursor-pointer">Done</button>
            </div>
            <span id="tasksTabTotal" class="text-[11px] font-semibold text-gray-500">0 tasks</span>
          </div>

          <div id="masterTasksCards" class="space-y-2.5">
            <div class="py-6 text-center text-xs text-gray-400">Loading tasks...</div>
          </div>
        </div>

        <div id="taskDetailDrawer" class="hidden lg:block lg:col-span-4 bg-white rounded-2xl border border-[#E6ECE8] p-4 sm:p-5 lg:sticky lg:top-4">
          <div class="py-8 text-center">
            <p class="text-xs text-gray-400">Select a task card to view details or submit a report.</p>
          </div>
        </div>
      </div>
    </div>
  `;

  if (typeof loadTasks === "function") {
    await Promise.race([
      loadTasks(),
      new Promise((resolve) => setTimeout(resolve, 5000))
    ]).catch(() => {});
  }
  renderMasterTasksList();
}

function setTaskTabFilter(status) {
  currentTaskFilter = status;
  document.querySelectorAll(".task-filter-btn").forEach((btn) => {
    btn.classList.remove("bg-[#1E6B52]", "text-white", "font-semibold");
    btn.classList.add("bg-gray-100", "text-gray-600");
  });
  const active = document.getElementById(`tab-task-${status}`);
  if (active) {
    active.classList.add("bg-[#1E6B52]", "text-white", "font-semibold");
    active.classList.remove("bg-gray-100", "text-gray-600");
  }
  renderMasterTasksList();
}

function _taskAssigneeSummary(task) {
  if (window.LivePresence && task.assigned_to_id) {
    const u = window.LivePresence.getUser?.(task.assigned_to_id);
    const st = window.LivePresence.getStatus?.(task.assigned_to_id);
    if (u) return `${u.full_name}${st ? ` | ${st.label}` : ""}`;
  }
  if (task.assignee && task.assignee.full_name) return task.assignee.full_name;
  return task.assigned_to_id ? `Member #${task.assigned_to_id}` : "Unassigned";
}

function renderMasterTasksList() {
  const listEl = document.getElementById("masterTasksCards");
  const drawerEl = document.getElementById("taskDetailDrawer");
  if (!listEl) return;

  const weekMeta = formatTaskWeekMeta(zenTaskWeekOffset);
  const weekTasks = filterTasksForWeek(allTasks, zenTaskWeekOffset);

  const wTitle = document.getElementById("zenTaskWeekTitle");
  const wRange = document.getElementById("zenTaskWeekRange");
  const wAction = document.getElementById("zenTaskWeekAction");
  if (wTitle) wTitle.innerHTML = `${weekMeta.title} <span style="color:var(--accent);">(${weekTasks.length})</span>`;
  if (wRange) wRange.textContent = weekMeta.range;
  if (wAction) {
    wAction.innerHTML = zenTaskWeekOffset !== 0
      ? `<button type="button" onclick="shiftTaskWeek(0)" class="px-3 py-1 rounded-full border border-[#1E6B52] text-[#1E6B52] text-[11px] font-bold cursor-pointer">Today</button>`
      : `<span class="text-[11px] font-semibold text-gray-400">Mon - Sun</span>`;
  }

  const filtered = currentTaskFilter === "ALL"
    ? weekTasks
    : weekTasks.filter((t) => t.status === currentTaskFilter);

  const countEl = document.getElementById("tasksTabTotal");
  if (countEl) countEl.textContent = `${filtered.length} ${filtered.length === 1 ? "task" : "tasks"}`;

  if (!filtered.length) {
    if (drawerEl) drawerEl.classList.add("hidden");
    listEl.innerHTML = `
      <div class="py-8 px-4 text-center rounded-2xl bg-[#F9FBFA] border border-dashed border-[#DCE5DF]">
        <p class="text-xs font-semibold text-gray-700">No tasks scheduled for ${weekMeta.title.toLowerCase()}</p>
        <p class="text-[11px] text-gray-400 mt-1">Use &lt; or &gt; above to check other weeks, or create a new task.</p>
      </div>
    `;
    return;
  }

  if (drawerEl) drawerEl.classList.remove("hidden");

  if (!selectedTaskId || !filtered.find((t) => t.id === selectedTaskId)) {
    selectedTaskId = filtered[0].id;
  }

  const statusColors = {
    TODO: "bg-gray-100 text-gray-700",
    IN_PROGRESS: "bg-amber-50 text-amber-700 border border-amber-200",
    PENDING_REVIEW: "bg-purple-50 text-purple-700 border border-purple-200",
    BLOCKED: "bg-red-50 text-red-700 border border-red-200",
    COMPLETED: "bg-[#E6F4EA] text-[#1E6B52]"
  };

  const priorityAccent = {
    LOW: "border-l-gray-300",
    MEDIUM: "border-l-blue-500",
    HIGH: "border-l-amber-500",
    CRITICAL: "border-l-red-500"
  };

  const priorityPill = {
    LOW: "bg-gray-100 text-gray-600",
    MEDIUM: "bg-blue-50 text-blue-700",
    HIGH: "bg-amber-50 text-amber-700",
    CRITICAL: "bg-red-50 text-red-700 font-semibold"
  };

  listEl.innerHTML = filtered.map((task) => {
    const isSelected = task.id === selectedTaskId;
    const dueStr = task.due_date
      ? new Date(task.due_date).toLocaleDateString([], { month: "short", day: "numeric" })
      : "No due date";

    return `
      <div onclick="selectTaskDetail(${task.id})"
        class="p-3.5 rounded-2xl border border-l-4 ${priorityAccent[task.priority] || "border-l-gray-300"} ${isSelected ? "bg-[#F2F8F5] border-[#B8D8C8]" : "bg-[#FCFDFC] border-[#E6ECE8] hover:border-[#C5D8CE]"} cursor-pointer transition">
        <div class="flex items-start justify-between gap-2">
          <p class="text-sm font-semibold text-gray-900 leading-snug">${esc(task.title)}</p>
          <span class="shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${statusColors[task.status] || "bg-gray-100 text-gray-700"}">
            ${(task.status || "TODO").replace("_", " ")}
          </span>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 mt-2 text-[11px] text-gray-600">
          <span class="px-2 py-0.5 rounded-md font-medium ${priorityPill[task.priority] || "bg-gray-50 text-gray-600"}">
            ${esc(task.priority)}
          </span>
          <span class="px-2 py-0.5 rounded-md bg-white border border-[#E6ECE8] font-medium">
            ${esc(_taskAssigneeSummary(task))}
          </span>
          <span class="ml-auto text-gray-500 font-medium">${dueStr}</span>
        </div>
      </div>
    `;
  }).join("");

  renderTaskDetailDrawer(selectedTaskId);
}

function selectTaskDetail(taskId) {
  selectedTaskId = taskId;
  renderMasterTasksList();
  if (window.innerWidth < 1024) {
    document.getElementById("taskDetailDrawer")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

function renderTaskDetailDrawer(taskId) {
  const drawer = document.getElementById("taskDetailDrawer");
  const task = (Array.isArray(allTasks) ? allTasks : []).find((t) => t.id === taskId);
  if (!drawer || !task) return;

  const role = currentUser?.role_tier || "MEMBER";
  const canApprove = ["TEAM_LEAD", "MANAGER"].includes(role);
  const dueFull = task.due_date ? new Date(task.due_date).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" }) : "No deadline";

  drawer.innerHTML = `
    <div class="flex items-center justify-between mb-2">
      <span class="text-[10px] font-bold uppercase tracking-wider text-[#1E6B52]">TASK #${task.id}</span>
      <span class="text-[11px] px-2.5 py-0.5 rounded-full bg-[#F6F8F7] border border-[#E6ECE8] font-medium text-gray-700">${esc(task.priority)}</span>
    </div>
    <h3 class="text-base font-semibold text-gray-900 leading-snug">${esc(task.title)}</h3>
    ${task.description ? `<p class="text-xs text-gray-500 mt-1.5 leading-relaxed">${esc(task.description)}</p>` : ""}

    <div class="mt-3.5 pt-3 border-t border-[#F0F4F2] space-y-2 text-xs">
      <div class="flex justify-between"><span class="text-gray-400">Assignee</span><span class="font-semibold text-gray-800">${esc(_taskAssigneeSummary(task))}</span></div>
      <div class="flex justify-between"><span class="text-gray-400">Status</span><span class="font-semibold text-[#1E6B52]">${(task.status || "TODO").replace("_", " ")}</span></div>
      <div class="flex justify-between"><span class="text-gray-400">Due Date</span><span class="font-medium text-gray-800">${dueFull}</span></div>
    </div>

    ${task.completion_report ? `
      <div class="mt-3 p-3 rounded-xl bg-purple-50/70 border border-purple-100 text-xs">
        <p class="text-[10px] font-bold uppercase text-purple-700 mb-1">Submitted Report</p>
        <p class="text-gray-700">${esc(task.completion_report)}</p>
      </div>
    ` : ""}

    ${task.review_notes ? `
      <div class="mt-2.5 p-3 rounded-xl bg-[#F2F8F5] border border-[#DCE5DF] text-xs">
        <p class="text-[10px] font-bold uppercase text-[#1E6B52] mb-1">Reviewer Note</p>
        <p class="text-gray-700">${esc(task.review_notes)}</p>
      </div>
    ` : ""}

    <div class="mt-3.5 pt-3 border-t border-[#F0F4F2] space-y-2">
      ${task.status === "TODO" ? `
        <button onclick="updateTaskStatusFromDrawer(${task.id}, 'IN_PROGRESS')"
          class="w-full py-2 px-4 rounded-xl bg-[#EBF3EF] text-[#1E6B52] text-xs font-semibold hover:bg-[#DCECE4] transition cursor-pointer">
          Start Working
        </button>
      ` : ""}

      ${(!canApprove && task.status !== "COMPLETED" && task.status !== "PENDING_REVIEW") ? `
        <div class="space-y-2">
          <textarea id="taskReportInput" rows="2" placeholder="Write brief completion summary..."
            class="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:border-[#1E6B52] focus:outline-none"></textarea>
          <button onclick="submitTaskReport(${task.id})"
            class="w-full py-2.5 px-4 rounded-xl bg-[#1E6B52] hover:bg-[#15523E] text-white text-xs font-semibold transition cursor-pointer">
            Submit Report for Review
          </button>
        </div>
      ` : ""}

      ${(canApprove && task.status !== "COMPLETED") ? `
        <div class="space-y-2">
          <input id="taskReviewNoteInput" type="text" placeholder="Optional sign-off or revision note..."
            class="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:border-[#1E6B52] focus:outline-none">
          <div class="grid grid-cols-2 gap-2">
            <button onclick="reviewTaskCompletion(${task.id}, 'COMPLETED')"
              class="py-2 px-3 rounded-xl bg-[#1E6B52] hover:bg-[#15523E] text-white text-xs font-semibold transition cursor-pointer">
              Approve Done
            </button>
            <button onclick="reviewTaskCompletion(${task.id}, 'IN_PROGRESS')"
              class="py-2 px-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100 transition cursor-pointer">
              Revise
            </button>
          </div>
        </div>
      ` : ""}

      ${(task.status !== "BLOCKED" && task.status !== "COMPLETED") ? `
        <button onclick="promptBlocker(${task.id})"
          class="w-full py-2 px-4 rounded-xl border border-red-200 text-red-600 text-xs font-medium hover:bg-red-50 transition cursor-pointer">
          Report Blocker
        </button>
      ` : ""}
    </div>
  `;
}

async function updateTaskStatusFromDrawer(taskId, newStatus) {
  try {
    await apiRequest(`/tasks/${taskId}/status`, "PATCH", { status: newStatus });
    if (typeof showToast === "function") showToast("Task status updated.", "success");
    if (typeof loadTasks === "function") await loadTasks();
    renderMasterTasksList();
  } catch (err) {
    if (typeof showToast === "function") showToast(err.message, "error");
  }
}

async function submitTaskReport(taskId) {
  const report = document.getElementById("taskReportInput")?.value?.trim();
  if (!report) {
    if (typeof showToast === "function") showToast("Write a short completion summary first.", "error");
    return;
  }
  try {
    await apiRequest(`/tasks/${taskId}/status`, "PATCH", {
      status: "PENDING_REVIEW",
      completion_report: report
    });
    if (typeof showToast === "function") showToast("Report submitted for review.", "success");
    if (typeof loadTasks === "function") await loadTasks();
    renderMasterTasksList();
  } catch (err) {
    if (typeof showToast === "function") showToast(err.message, "error");
  }
}

async function reviewTaskCompletion(taskId, decisionStatus) {
  const notes = document.getElementById("taskReviewNoteInput")?.value?.trim() || null;
  try {
    await apiRequest(`/tasks/${taskId}/status`, "PATCH", {
      status: decisionStatus,
      review_notes: notes
    });
    if (typeof showToast === "function") showToast(decisionStatus === "COMPLETED" ? "Task approved!" : "Sent back for revision.", "success");
    if (typeof loadTasks === "function") await loadTasks();
    renderMasterTasksList();
  } catch (err) {
    if (typeof showToast === "function") showToast(err.message, "error");
  }
}

async function promptBlocker(taskId) {
  const reason = prompt("What is blocking this task?");
  if (!reason) return;
  try {
    try {
      await apiRequest(`/tasks/${taskId}/blocker`, "POST", { reason });
    } catch (_) {
      await apiRequest(`/tasks/${taskId}/block`, "POST", { reason });
    }
    if (typeof showToast === "function") showToast("Blocker reported.", "info");
    if (typeof loadTasks === "function") await loadTasks();
    renderMasterTasksList();
  } catch (err) {
    if (typeof showToast === "function") showToast(err.message, "error");
  }
}
