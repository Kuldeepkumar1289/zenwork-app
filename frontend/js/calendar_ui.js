
let calCursor = new Date();
let calPicked = new Date();
let calEvents = [];

async function renderCalendarSection() {
  const list = await fetchOr(API.events, []);
  calEvents = Array.isArray(list) ? list : [];
  calCursor = new Date();
  calCursor.setDate(1);
  calPicked = new Date();
  drawCalendar();
}

function calShift(delta) {
  calCursor = new Date(calCursor.getFullYear(), calCursor.getMonth() + delta, 1);
  drawCalendar();
}

function calToday() {
  calCursor = new Date();
  calCursor.setDate(1);
  calPicked = new Date();
  drawCalendar();
}

function calPick(y, m, d) {
  calPicked = new Date(y, m, d);
  drawCalendar();
}

function itemsOn(date) {
  return {
    tasks: allTasks.filter(t => t.due_date && sameDay(new Date(t.due_date), date)),
    events: calEvents.filter(e => evStart(e) && sameDay(evStart(e), date))
  };
}

function toLocalDateInput(d) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

async function quickAddCalendarEvent(e) {
  e.preventDefault();
  const dateStr = toLocalDateInput(calPicked);
  const timeStr = document.getElementById("calQuickTime").value || "15:00";
  const payload = {
    title: document.getElementById("calQuickTitle").value.trim(),
    location: document.getElementById("calQuickLoc").value.trim() || "Workspace Room",
    event_type: "MEETING",
    starts_at: new Date(`${dateStr}T${timeStr}`).toISOString()
  };

  try {
    await apiRequest(API.events, "POST", payload);
    const list = await fetchOr(API.events, []);
    calEvents = Array.isArray(list) ? list : [];
    drawCalendar();
  } catch (err) {
    alert("Could not schedule event: " + err.message);
  }
}

function drawCalendar() {
  const y = calCursor.getFullYear(), m = calCursor.getMonth();
  const offset = (new Date(y, m, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(y, m + 1, 0).getDate();

  let cells = "<span></span>".repeat(offset);
  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(y, m, d);
    const { tasks, events } = itemsOn(date);
    const cls = [
      "cal-cell",
      sameDay(date, new Date()) ? "is-today" : "",
      sameDay(date, calPicked) ? "is-picked" : ""
    ].join(" ");

    cells += `<button class="${cls}" onclick="calPick(${y},${m},${d})">${d}
      <span class="dots">${tasks.length ? "<i></i>" : ""}${events.length ? '<i class="ev"></i>' : ""}</span></button>`;
  }

  const { tasks, events } = itemsOn(calPicked);
  const agenda = (!tasks.length && !events.length)
    ? emptyState("Nothing scheduled for this day.")
    : events.map(e => `
        <div class="agenda-item"><i class="ev"></i><div><b>${esc(e.title)}</b><small>${fmtTime(evStart(e))} | ${esc(e.location || "Workspace")} | ${esc(e.going ?? 0)} going</small></div></div>`).join("") +
      tasks.map(t => `
        <div class="agenda-item"><i></i><div><b>${esc(t.title)}</b><small>Task deadline | ${esc(t.priority)} | ${esc(t.status.replace("_", " "))}</small></div></div>`).join("");

  setSection(`
    ${pageHead("Calendar", "Real deadlines, meetings, and company events in one place.",
      `<div class="seg"><button onclick="calShift(-1)">←</button><button onclick="calToday()">Today</button><button onclick="calShift(1)">→</button></div>`)}

    <div class="split" id="calGridHost"><section class="card glass"><div class="card-head"><h2>${calCursor.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</h2><span class="muted push"><i class="legend"></i> Task due &nbsp; <i class="legend ev"></i> Event</span></div><div class="cal-full">${["M", "T", "W", "T", "F", "S", "S"].map(d => `<div class="cal-dow">${d}</div>`).join("")}${cells}</div></section><section class="card glass"><div class="card-head"><h2>${calPicked.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}</h2><span class="chip push">${events.length + tasks.length} items</span></div>
        ${agenda}

        <!-- Quick Schedule onto Selected Date --><form class="form mt-4 pt-4 border-t border-[var(--line)]" onsubmit="quickAddCalendarEvent(event)"><b class="text-xs uppercase tracking-wider muted">Add event to this day</b><input id="calQuickTitle" required placeholder="Meeting or event title..."><div class="form-row"><input id="calQuickTime" type="time" value="15:00" required><input id="calQuickLoc" placeholder="Room / Link"></div><button class="btn btn-primary">Schedule on ${fmtDate(calPicked)}</button></form></section></div>
  `);
}

registerSection("calendar", renderCalendarSection);

// === ZEN_CALENDAR_POLICY_START ===
const ZEN_HOLIDAYS_KEY = "zenwork_holidays_v1";
const ZEN_WH_KEY = "zenwork_daily_working_hours_v1";
const ZEN_TIMING_KEY = "zenwork_office_timing_v1";

function getZenHolidays() {
  try { return JSON.parse(localStorage.getItem(ZEN_HOLIDAYS_KEY) || "[]"); } catch { return []; }
}
function saveZenHolidays(list) {
  localStorage.setItem(ZEN_HOLIDAYS_KEY, JSON.stringify(list));
}
function getZenShiftHours() {
  const v = parseFloat(localStorage.getItem(ZEN_WH_KEY) || "8");
  return Number.isFinite(v) && v > 0 ? v : 8;
}
function getZenOfficeTiming() {
  return localStorage.getItem(ZEN_TIMING_KEY) || "9am-6pm";
}

async function syncZenCalendarPolicyFromApi() {
  try {
    const wh = await apiRequest("/workspace/working-hours");
    if (wh && typeof wh.daily_working_hours === "number") localStorage.setItem(ZEN_WH_KEY, String(wh.daily_working_hours));
    if (wh && wh.office_timing) localStorage.setItem(ZEN_TIMING_KEY, String(wh.office_timing));
  } catch (_) {}
  try {
    const res = await apiRequest("/calendar/holidays");
    if (res && Array.isArray(res.holidays)) saveZenHolidays(res.holidays);
  } catch (_) {}
}

async function saveZenShiftPolicy(e) {
  e.preventDefault();
  const hours = parseFloat(document.getElementById("calShiftHours")?.value || "8");
  const timing = (document.getElementById("calOfficeTiming")?.value || "9am-6pm").trim();
  localStorage.setItem(ZEN_WH_KEY, String(hours));
  localStorage.setItem(ZEN_TIMING_KEY, timing);
  try {
    await apiRequest("/admin/working-hours", "PUT", { daily_working_hours: hours, grace_minutes: 15, office_timing: timing });
  } catch (_) {}
  if (typeof showToast === "function") showToast("Office timing & daily shift updated!", "success");
  drawCalendar();
}

async function addZenCompanyHoliday(e) {
  e.preventDefault();
  const hDate = (document.getElementById("calHolidayDate")?.value || "").trim();
  const hTitle = (document.getElementById("calHolidayTitle")?.value || "").trim();
  if (!hDate || !hTitle) return;
  let created = { id: Date.now(), holiday_date: hDate, title: hTitle, holiday_type: "Company Holiday" };
  try {
    const res = await apiRequest("/admin/holidays", "POST", { holiday_date: hDate, title: hTitle, holiday_type: "Company Holiday" });
    if (res && res.holiday) created = res.holiday;
  } catch (_) {}
  const next = getZenHolidays().filter(x => x.holiday_date !== created.holiday_date);
  next.push(created);
  saveZenHolidays(next);
  if (typeof showToast === "function") showToast("Company holiday added to calendar!", "success");
  drawCalendar();
}

async function deleteZenCompanyHoliday(id, dateStr) {
  try { await apiRequest(`/admin/holidays/${id}`, "DELETE"); } catch (_) {}
  const next = getZenHolidays().filter(x => String(x.id) !== String(id) && x.holiday_date !== dateStr);
  saveZenHolidays(next);
  drawCalendar();
}

const _origRenderCalendarSection = renderCalendarSection;
renderCalendarSection = async function () {
  await syncZenCalendarPolicyFromApi();
  await _origRenderCalendarSection();
};

const _origDrawCalendar = drawCalendar;
drawCalendar = function () {
  _origDrawCalendar();
  const host = document.getElementById("calGridHost");
  if (!host) return;
  const holidays = getZenHolidays();
  const y = calCursor.getFullYear();
  const m = String(calCursor.getMonth() + 1).padStart(2, "0");

  // Highlight holiday dates inside the month grid
  host.querySelectorAll(".cal-cell").forEach(btn => {
    const dayText = (btn.firstChild?.textContent || "").trim().padStart(2, "0");
    const iso = `${y}-${m}-${dayText}`;
    const hol = holidays.find(h => h.holiday_date === iso);
    if (hol) {
      btn.style.background = "#FEF2F2";
      btn.style.color = "#B91C1C";
      btn.style.fontWeight = "800";
      btn.title = `Holiday: ${hol.title}`;
    }
  });

  const isAdmin = currentUser && currentUser.role_tier === "ADMIN";
  const wh = getZenShiftHours();
  const timing = getZenOfficeTiming();

  const chipsHtml = holidays.length
    ? holidays.map(h => `
        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
          ${esc(h.holiday_date)} · ${esc(h.title)}
          ${isAdmin ? `<button type="button" onclick="deleteZenCompanyHoliday('${h.id}','${esc(h.holiday_date)}')" class="ml-1 font-bold hover:text-red-900 cursor-pointer">&times;</button>` : ""}
        </span>`).join("")
    : `<span class="text-xs text-gray-400">No company holidays added yet.</span>`;

  const policyCard = document.createElement("section");
  policyCard.className = "card glass mt-4";
  policyCard.style.gridColumn = "1 / -1";
  policyCard.innerHTML = `
    <div class="card-head">
      <div>
        <h2>Company Holidays &amp; Office Shift Timing</h2>
        <small class="muted">Active Shift: <b>${esc(timing)}</b> (${wh}h daily login target)</small>
      </div>
      <span class="chip push">${wh}h / day</span>
    </div>
    <div class="flex flex-wrap gap-2 mb-3">${chipsHtml}</div>
    ${isAdmin ? `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-[var(--line)]">
        <form class="form" onsubmit="saveZenShiftPolicy(event)">
          <b class="text-xs uppercase tracking-wider muted">Set Office Timing &amp; Daily Hours</b>
          <div class="form-row">
            <select id="calShiftHours">
              <option value="8" ${wh === 8 ? "selected" : ""}>8h Daily</option>
              <option value="9" ${wh === 9 ? "selected" : ""}>9h Daily</option>
              <option value="10" ${wh === 10 ? "selected" : ""}>10h Daily</option>
              <option value="12" ${wh === 12 ? "selected" : ""}>12h Daily</option>
            </select>
            <input id="calOfficeTiming" type="text" value="${esc(timing)}" placeholder="e.g. 8am-8pm or 9am-9pm" required>
          </div>
          <button type="submit" class="btn btn-primary">Save Office Timing</button>
        </form>
        <form class="form" onsubmit="addZenCompanyHoliday(event)">
          <b class="text-xs uppercase tracking-wider muted">Add Company Holiday</b>
          <div class="form-row">
            <input id="calHolidayDate" type="date" required>
            <input id="calHolidayTitle" type="text" placeholder="Holiday title (e.g. Diwali)" required>
          </div>
          <button type="submit" class="btn btn-primary">+ Add Holiday to Calendar</button>
        </form>
      </div>
    ` : ""}
  `;
  host.appendChild(policyCard);
};
registerSection("calendar", renderCalendarSection);
// === ZEN_CALENDAR_POLICY_END ===
