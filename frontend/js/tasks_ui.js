/* =========================================================
   tasks_ui.js — Visual Scannable Task Cards + Report Review Flow
   ========================================================= */

let selectedTaskId = null;
let currentTaskFilter = "ALL";

async function renderTasksSection() {
  const container = document.getElementById("section-dynamic");
  if (!container) return;

  container.innerHTML = `
    <div class="space-y-5"><!-- Header --><div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"><div><h1 class="text-xl sm:text-2xl font-semibold text-gray-900">Tasks</h1><p class="text-xs text-gray-500 mt-0.5">Clear ownership, completion reports, and TL/Manager sign-off.</p></div><button onclick="openTaskModal()" class="self-start sm:self-auto bg-[#1E6B52] hover:bg-[#15523E] text-white text-xs font-semibold px-4 py-2.5 rounded-xl transition cursor-pointer">
          + Create task
        </button></div><!-- Responsive Master-Detail Grid (Stacks on Mobile, 8/4 Split on Desktop) --><div class="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start"><!-- LEFT: Scannable Task Cards List --><div class="lg:col-span-8 bg-white rounded-2xl border border-[#E6ECE8] p-4 sm:p-5"><!-- Scrollable Filter Pills --><div class="flex items-center justify-between gap-2 border-b border-[#F0F4F2] pb-3 mb-4"><div class="flex items-center gap-1.5 text-xs overflow-x-auto no-scrollbar pb-0.5"><button onclick="setTaskTabFilter('ALL')" id="tab-task-ALL" class="task-filter-btn whitespace-nowrap px-3 py-1.5 rounded-lg bg-[#EBF3EF] text-[#1E6B52] font-semibold">All</button><button onclick="setTaskTabFilter('TODO')" id="tab-task-TODO" class="task-filter-btn whitespace-nowrap px-3 py-1.5 rounded-lg text-gray-500 hover:bg-gray-50">To Do</button><button onclick="setTaskTabFilter('IN_PROGRESS')" id="tab-task-IN_PROGRESS" class="task-filter-btn whitespace-nowrap px-3 py-1.5 rounded-lg text-gray-500 hover:bg-gray-50">In Progress</button><button onclick="setTaskTabFilter('PENDING_REVIEW')" id="tab-task-PENDING_REVIEW" class="task-filter-btn whitespace-nowrap px-3 py-1.5 rounded-lg text-gray-500 hover:bg-gray-50">Review</button><button onclick="setTaskTabFilter('BLOCKED')" id="tab-task-BLOCKED" class="task-filter-btn whitespace-nowrap px-3 py-1.5 rounded-lg text-gray-500 hover:bg-gray-50">Blocked</button><button onclick="setTaskTabFilter('COMPLETED')" id="tab-task-COMPLETED" class="task-filter-btn whitespace-nowrap px-3 py-1.5 rounded-lg text-gray-500 hover:bg-gray-50">Done</button></div><span id="tasksTabTotal" class="text-[11px] font-medium text-gray-400 shrink-0">0 tasks</span></div><!-- Cards Container --><div id="masterTasksCards" class="space-y-2.5"><div class="py-8 text-center text-xs text-gray-400">Loading tasks...</div></div></div><!-- RIGHT: Task Detail & Report Review Drawer --><div id="taskDetailDrawer" class="lg:col-span-4 bg-white rounded-2xl border border-[#E6ECE8] p-4 sm:p-5 lg:sticky lg:top-4"><div class="py-10 text-center"><p class="text-xs text-gray-400">Select any task card to inspect details, submit a work report, or sign off.</p></div></div></div></div>
  `;

  if (typeof loadTasks === "function") {
    await loadTasks();
  }
  renderMasterTasksList();
}

function setTaskTabFilter(status) {
  currentTaskFilter = status;
  document.querySelectorAll(".task-filter-btn").forEach(btn => {
    btn.classList.remove("bg-[#EBF3EF]", "text-[#1E6B52]", "font-semibold");
    btn.classList.add("text-gray-500");
  });
  const active = document.getElementById(`tab-task-${status}`);
  if (active) {
    active.classList.add("bg-[#EBF3EF]", "text-[#1E6B52]", "font-semibold");
    active.classList.remove("text-gray-500");
  }
  renderMasterTasksList();
}

function _taskAssigneeSummary(task) {
  if (window.LivePresence && task.assigned_to_id) {
    const u = window.LivePresence.getUser?.(task.assigned_to_id);
    const st = window.LivePresence.getStatus?.(task.assigned_to_id);
    if (u) {
      return `${u.full_name}${st ? ` | ${st.label}` : ""}`;
    }
  }
  if (task.assignee && task.assignee.full_name) return task.assignee.full_name;
  return task.assigned_to_id ? `Member #${task.assigned_to_id}` : "Unassigned";
}

function renderMasterTasksList() {
  const listEl = document.getElementById("masterTasksCards");
  if (!listEl) return;

  const list = Array.isArray(allTasks) ? allTasks : [];
  const filtered = currentTaskFilter === "ALL"
    ? list
    : list.filter(t => t.status === currentTaskFilter);

  const countEl = document.getElementById("tasksTabTotal");
  if (countEl) countEl.textContent = `${filtered.length} ${filtered.length === 1 ? "task" : "tasks"}`;

  if (!filtered.length) {
    listEl.innerHTML = `
      <div class="py-10 px-4 text-center rounded-2xl bg-[#F9FBFA] border border-dashed border-[#DCE5DF]"><p class="text-xs font-semibold text-gray-700">No tasks in this view</p><p class="text-[11px] text-gray-400 mt-1">Create a new task or switch filter tabs above.</p></div>
    `;
    return;
  }

  if (!selectedTaskId || !filtered.find(t => t.id === selectedTaskId)) {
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
    MEDIUM: "border-l-blue-400",
    HIGH: "border-l-amber-500",
    CRITICAL: "border-l-red-500"
  };

  const priorityPill = {
    LOW: "bg-gray-50 text-gray-600",
    MEDIUM: "bg-blue-50 text-blue-700",
    HIGH: "bg-amber-50 text-amber-700",
    CRITICAL: "bg-red-50 text-red-700 font-semibold"
  };

  listEl.innerHTML = filtered.map(task => {
    const isSelected = task.id === selectedTaskId;
    const dueStr = task.due_date
      ? new Date(task.due_date).toLocaleDateString([], { month: "short", day: "numeric" })
      : "No due date";

    return `
      <div onclick="selectTaskDetail(${task.id})"
        class="p-3.5 rounded-2xl border border-l-4 ${priorityAccent[task.priority] || "border-l-gray-300"} ${isSelected ? "bg-[#F2F8F5] border-[#B8D8C8]" : "bg-[#FCFDFC] border-[#E6ECE8] hover:border-[#C5D8CE]"} cursor-pointer transition"><!-- Row 1: Title + Status Pill --><div class="flex items-start justify-between gap-2"><p class="text-sm font-semibold text-gray-900 leading-snug">${task.title}</p><span class="shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${statusColors[task.status] || "bg-gray-100 text-gray-700"}">
            ${(task.status || "TODO").replace("_", " ")}
          </span></div><!-- Row 2: Compact Metadata Chips (Zero Clutter) --><div class="flex flex-wrap items-center gap-2 mt-2.5 text-[11px] text-gray-600"><span class="px-2 py-0.5 rounded-md font-medium ${priorityPill[task.priority] || "bg-gray-50 text-gray-600"}">
            ${task.priority}
          </span><span class="px-2 py-0.5 rounded-md bg-white border border-[#E6ECE8] font-medium">
             ${_taskAssigneeSummary(task)}
          </span><span class="ml-auto text-gray-500 font-medium"> ${dueStr}</span></div></div>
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
  const task = (Array.isArray(allTasks) ? allTasks : []).find(t => t.id === taskId);
  if (!drawer || !task) return;

  const role = currentUser?.role_tier || "MEMBER";
  const canApprove = ["TEAM_LEAD", "MANAGER"].includes(role);
  const dueFull = task.due_date ? new Date(task.due_date).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" }) : "No deadline";

  drawer.innerHTML = `
    <div class="flex items-center justify-between mb-2"><span class="text-[10px] font-bold uppercase tracking-wider text-[#1E6B52]">TASK #${task.id}</span><span class="text-[11px] px-2.5 py-0.5 rounded-full bg-[#F6F8F7] border border-[#E6ECE8] font-medium text-gray-700">${task.priority}</span></div><h3 class="text-base font-semibold text-gray-900 leading-snug">${task.title}</h3>
    ${task.description ? `<p class="text-xs text-gray-500 mt-1.5 leading-relaxed">${task.description}</p>` : ""}

    <div class="mt-4 pt-3.5 border-t border-[#F0F4F2] space-y-2 text-xs"><div class="flex justify-between"><span class="text-gray-400">Assignee</span><span class="font-semibold text-gray-800">${_taskAssigneeSummary(task)}</span></div><div class="flex justify-between"><span class="text-gray-400">Status</span><span class="font-semibold text-[#1E6B52]">${(task.status || "TODO").replace("_", " ")}</span></div><div class="flex justify-between"><span class="text-gray-400">Due Date</span><span class="font-medium text-gray-800">${dueFull}</span></div></div>

    ${task.completion_report ? `
      <div class="mt-3.5 p-3 rounded-xl bg-purple-50/70 border border-purple-100 text-xs"><p class="text-[10px] font-bold uppercase text-purple-700 mb-1">Submitted Report</p><p class="text-gray-700">${task.completion_report}</p></div>
    ` : ""}

    ${task.review_notes ? `
      <div class="mt-2.5 p-3 rounded-xl bg-[#F2F8F5] border border-[#DCE5DF] text-xs"><p class="text-[10px] font-bold uppercase text-[#1E6B52] mb-1">Reviewer Note</p><p class="text-gray-700">${task.review_notes}</p></div>
    ` : ""}

    <!-- Actions --><div class="mt-4 pt-3.5 border-t border-[#F0F4F2] space-y-2.5">
      ${task.status === "TODO" ? `
        <button onclick="updateTaskStatusFromDrawer(${task.id}, 'IN_PROGRESS')"
          class="w-full py-2 px-4 rounded-xl bg-[#EBF3EF] text-[#1E6B52] text-xs font-semibold hover:bg-[#DCECE4] transition cursor-pointer">
           Start Working
        </button>
      ` : ""}

      ${(!canApprove && task.status !== "COMPLETED" && task.status !== "PENDING_REVIEW") ? `
        <div class="space-y-2"><textarea id="taskReportInput" rows="2" placeholder="Write brief completion summary..."
            class="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:border-[#1E6B52] focus:outline-none"></textarea><button onclick="submitTaskReport(${task.id})"
            class="w-full py-2.5 px-4 rounded-xl bg-[#1E6B52] hover:bg-[#15523E] text-white text-xs font-semibold transition cursor-pointer">
            Submit Report for Review
          </button></div>
      ` : ""}

      ${(canApprove && task.status !== "COMPLETED") ? `
        <div class="space-y-2"><input id="taskReviewNoteInput" type="text" placeholder="Optional sign-off or revision note..."
            class="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:border-[#1E6B52] focus:outline-none"><div class="grid grid-cols-2 gap-2"><button onclick="reviewTaskCompletion(${task.id}, 'COMPLETED')"
              class="py-2 px-3 rounded-xl bg-[#1E6B52] hover:bg-[#15523E] text-white text-xs font-semibold transition cursor-pointer">
               Approve Done
            </button><button onclick="reviewTaskCompletion(${task.id}, 'IN_PROGRESS')"
              class="py-2 px-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100 transition cursor-pointer">
              ↺ Revise
            </button></div></div>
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
    if (typeof loadTasks === "function") await loadTasks();
    renderMasterTasksList();
  } catch (err) {
    alert(err.message);
  }
}

async function submitTaskReport(taskId) {
  const report = document.getElementById("taskReportInput")?.value?.trim();
  if (!report) {
    alert("Please write a short completion summary before submitting.");
    return;
  }
  try {
    await apiRequest(`/tasks/${taskId}/status`, "PATCH", {
      status: "PENDING_REVIEW",
      completion_report: report
    });
    if (typeof loadTasks === "function") await loadTasks();
    renderMasterTasksList();
  } catch (err) {
    alert(err.message);
  }
}

async function reviewTaskCompletion(taskId, decisionStatus) {
  const notes = document.getElementById("taskReviewNoteInput")?.value?.trim() || null;
  try {
    await apiRequest(`/tasks/${taskId}/status`, "PATCH", {
      status: decisionStatus,
      review_notes: notes
    });
    if (typeof loadTasks === "function") await loadTasks();
    renderMasterTasksList();
  } catch (err) {
    alert(err.message);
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
    if (typeof loadTasks === "function") await loadTasks();
    renderMasterTasksList();
  } catch (err) {
    alert(err.message);
  }
}
// Fast-load safety for Tasks view with 100+ tasks & 200+ users
window.__zenTasksFastGuard = true;
if (typeof renderTasksSection === "function") {
  const __origRenderTasks = renderTasksSection;
  renderTasksSection = async function() {
    try {
      await Promise.race([
        __origRenderTasks(),
        new Promise((_, reject) => setTimeout(() => reject(new Error("Tasks load timed out")), 6000))
      ]);
    } catch (err) {
      const listEl = document.getElementById("masterTasksCards");
      if (listEl && listEl.textContent.includes("Loading tasks")) {
        if (typeof renderMasterTasksList === "function") {
          renderMasterTasksList();
        } else {
          listEl.innerHTML = `<div class="py-6 text-center text-xs text-gray-500">Tasks taking longer than expected. Refresh to retry.</div>`;
        }
      }
    }
  };
}

// __zenTaskWeeklyPagination
(function () {
  let zenTaskWeekOffset = 0;
  let zenCachedAllTasks = null;
  let zenTasksCacheTs = 0;

  function getWeekBounds(offset = 0) {
    const now = new Date();
    const day = now.getDay();
    const diffToMon = day === 0 ? -6 : 1 - day;
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon + offset * 7, 0, 0, 0, 0);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 23, 59, 59, 999);
    return { start, end };
  }

  function formatWeekMeta(offset) {
    const { start, end } = getWeekBounds(offset);
    const opts = { month: "short", day: "numeric" };
    const range = `${start.toLocaleDateString("en-US", opts)} - ${end.toLocaleDateString("en-US", { ...opts, year: "numeric" })}`;
    if (offset === 0) return { title: "This Week", range };
    if (offset === -1) return { title: "Previous Week", range };
    if (offset === 1) return { title: "Next Week", range };
    return { title: offset < 0 ? `${Math.abs(offset)} Weeks Ago` : `In ${offset} Weeks`, range };
  }

  function filterTasksByWeek(tasks, offset) {
    const { start, end } = getWeekBounds(offset);
    return (Array.isArray(tasks) ? tasks : []).filter((t) => {
      const rawDate = t.due_date || t.scheduled_date || t.created_at;
      if (!rawDate) return offset === 0;
      const dt = new Date(rawDate);
      if (Number.isNaN(dt.getTime())) return offset === 0;
      return dt >= start && dt <= end;
    });
  }

  function polishTasksVisualUI() {
    const host = document.getElementById("section-dynamic");
    if (!host) return;
    const h1 = host.querySelector("h1");
    if (!h1 || !h1.textContent.trim().toLowerCase().startsWith("task")) return;

    // 1. Place Week Switcher directly below the Tasks header row (never above h1)
    let bar = document.getElementById("zenTaskWeekBar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "zenTaskWeekBar";
      const headerWrap = h1.closest(".page-head") || h1.parentElement?.parentElement || h1.parentElement;
      if (headerWrap && headerWrap.parentElement) {
        headerWrap.insertAdjacentElement("afterend", bar);
      }
    }

    const meta = formatWeekMeta(zenTaskWeekOffset);
    const weekTasks = Array.isArray(zenCachedAllTasks)
      ? filterTasksByWeek(zenCachedAllTasks, zenTaskWeekOffset)
      : [];

    bar.style.cssText = [
      "display:flex",
      "align-items:center",
      "justify-content:space-between",
      "gap:8px",
      "padding:8px 12px",
      "border-radius:14px",
      "background:rgba(255,255,255,0.95)",
      "border:1px solid rgba(15,23,42,0.08)",
      "margin:10px 0",
      "flex-wrap:wrap"
    ].join(";");

    bar.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;">
        <button type="button" id="zenPrevWeekBtn" aria-label="Previous week"
          style="width:30px;height:30px;border-radius:9px;border:1px solid rgba(15,23,42,0.14);background:#F8FAFC;color:#0F172A;font-weight:800;font-size:13px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;">&lt;</button>
        <div>
          <div style="font-size:12.5px;font-weight:700;color:#0F172A;line-height:1.2;">${meta.title} <span style="color:var(--accent);">(${weekTasks.length})</span></div>
          <div style="font-size:10.5px;color:#64748B;">${meta.range}</div>
        </div>
        <button type="button" id="zenNextWeekBtn" aria-label="Next week"
          style="width:30px;height:30px;border-radius:9px;border:1px solid rgba(15,23,42,0.14);background:#F8FAFC;color:#0F172A;font-weight:800;font-size:13px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;">&gt;</button>
      </div>
      ${zenTaskWeekOffset !== 0
        ? `<button type="button" id="zenResetWeekBtn" style="padding:4px 10px;border-radius:999px;border:1px solid var(--accent);background:transparent;color:var(--accent);font-size:11px;font-weight:700;cursor:pointer;">Today</button>`
        : `<span style="font-size:10.5px;font-weight:600;color:#64748B;">Mon - Sun</span>`}
    `;

    document.getElementById("zenPrevWeekBtn")?.addEventListener("click", () => {
      zenTaskWeekOffset -= 1;
      if (typeof renderTasksSection === "function") renderTasksSection();
    });
    document.getElementById("zenNextWeekBtn")?.addEventListener("click", () => {
      zenTaskWeekOffset += 1;
      if (typeof renderTasksSection === "function") renderTasksSection();
    });
    document.getElementById("zenResetWeekBtn")?.addEventListener("click", () => {
      zenTaskWeekOffset = 0;
      if (typeof renderTasksSection === "function") renderTasksSection();
    });

    // 2. Convert overflowing status tab strip into clean wrapping pill chips
    host.querySelectorAll("button").forEach((btn) => {
      const txt = (btn.textContent || "").trim();
      if (/^(All|To Do|In Progress|Review|Blocked|Done)(\s*\(\d+\))?$/i.test(txt)) {
        const parent = btn.parentElement;
        if (parent) {
          parent.classList.add("zen-pill-strip");
          parent.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding-bottom:10px;border-bottom:1px solid rgba(15,23,42,0.08);";
        }
        btn.classList.add("zen-filter-pill");
      }
    });

    // 3. Hide redundant second empty placeholder box when no task is selected
    host.querySelectorAll("div, section").forEach((el) => {
      if (el.children.length <= 2 && /Select any task card to inspect details/i.test(el.textContent || "")) {
        const card = el.closest(".bg-white, .card") || el;
        if (card && card !== host) card.style.display = "none";
      }
    });
  }

  function attachWeeklyHook() {
    if (typeof window.apiRequest !== "function" || window.__zenTaskUiWeeklyAttached) return;
    window.__zenTaskUiWeeklyAttached = true;
    const baseApiRequest = window.apiRequest;

    window.apiRequest = async function (endpoint, method = "GET", body = null) {
      const verb = String(method || "GET").toUpperCase();
      if (typeof endpoint === "string" && endpoint.startsWith("/tasks") && verb !== "GET") {
        zenCachedAllTasks = null;
      }

      const activeNav = document.querySelector(".nav-item.is-active");
      const inTasksSection = activeNav && activeNav.id === "nav-tasks";

      if (inTasksSection && (endpoint === "/tasks/" || endpoint === "/tasks") && verb === "GET") {
        if (!zenCachedAllTasks || Date.now() - zenTasksCacheTs > 15000) {
          const res = await baseApiRequest(endpoint, method, body);
          zenCachedAllTasks = Array.isArray(res) ? res : (res?.items || []);
          zenTasksCacheTs = Date.now();
        }
        setTimeout(polishTasksVisualUI, 0);
        return filterTasksByWeek(zenCachedAllTasks, zenTaskWeekOffset);
      }

      return baseApiRequest(endpoint, method, body);
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", attachWeeklyHook);
  } else {
    attachWeeklyHook();
  }
  setTimeout(attachWeeklyHook, 150);
})();
