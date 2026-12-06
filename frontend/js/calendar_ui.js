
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
const ZEN_SHIFT_KEY = "zenwork_shift_8am_8pm_v1";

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
function isZen8to8ShiftEnabled() {
  const saved = localStorage.getItem(ZEN_SHIFT_KEY);
  return saved === null ? true : saved === "true";
}

async function syncZenCalendarPolicy() {
  try {
    const wh = await apiRequest("/workspace/working-hours");
    if (wh && typeof wh.daily_working_hours === "number") {
      localStorage.setItem(ZEN_WH_KEY, String(wh.daily_working_hours));
    }
  } catch (_) {}
  try {
    const res = await apiRequest("/calendar/holidays");
    if (res && Array.isArray(res.holidays)) saveZenHolidays(res.holidays);
  } catch (_) {}
}

async function saveZenHoursPolicy(e) {
  e.preventDefault();
  const selVal = document.getElementById("calShiftHoursSelect")?.value || "8";
  const customVal = parseFloat(document.getElementById("calCustomHoursInput")?.value || "");
  const hours = Number.isFinite(customVal) && customVal > 0 ? customVal : parseFloat(selVal) || 8;
  const shift8to8 = Boolean(document.getElementById("calShift8to8Toggle")?.checked);

  localStorage.setItem(ZEN_WH_KEY, String(hours));
  localStorage.setItem(ZEN_SHIFT_KEY, String(shift8to8));

  try {
    await apiRequest("/admin/working-hours", "PUT", {
      daily_working_hours: hours,
      grace_minutes: 15,
      office_timing: shift8to8 ? "8am-8pm" : "Custom"
    });
  } catch (_) {}

  if (typeof showToast === "function") showToast(`Saved ${hours}h daily target!`, "success");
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
  if (typeof showToast === "function") showToast("Holiday added to calendar!", "success");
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
  await syncZenCalendarPolicy();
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
  const shift8to8 = isZen8to8ShiftEnabled();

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
        <h2>8am–8pm Shift, Working Hours &amp; Holidays</h2>
        <small class="muted">
          ${shift8to8 ? "Shift Window: <b>8:00 AM – 8:00 PM</b> · " : ""}Daily Login Target: <b>${wh}h</b>
        </small>
      </div>
      <span class="chip push">${wh}h / day</span>
    </div>

    ${shift8to8 ? `
      <div class="p-3 rounded-xl border border-[var(--line)] mb-3 flex items-center justify-between gap-2 flex-wrap">
        <div>
          <b class="text-xs">8am – 8pm Office Shift</b>
          <small class="block text-[11px] muted">Active shift window on calendar (8:00 AM to 8:00 PM)</small>
        </div>
        <span class="chip">8am – 8pm</span>
      </div>
    ` : ""}

    <div class="flex flex-wrap gap-2 mb-3">${chipsHtml}</div>

    ${isAdmin ? `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-[var(--line)]">
        <form class="form" onsubmit="saveZenHoursPolicy(event)">
          <b class="text-xs uppercase tracking-wider muted">Set Daily Working Hours (8h / 9h / 10h / Custom)</b>
          <div class="form-row">
            <select id="calShiftHoursSelect">
              <option value="8" ${wh === 8 ? "selected" : ""}>8h Daily</option>
              <option value="9" ${wh === 9 ? "selected" : ""}>9h Daily</option>
              <option value="10" ${wh === 10 ? "selected" : ""}>10h Daily</option>
            </select>
            <input id="calCustomHoursInput" type="number" step="0.5" min="1" max="16" placeholder="Custom hrs (e.g. 8.5)">
          </div>
          <label class="flex items-center gap-2 text-xs cursor-pointer">
            <input type="checkbox" id="calShift8to8Toggle" ${shift8to8 ? "checked" : ""}>
            <span>Show 8am – 8pm shift</span>
          </label>
          <button type="submit" class="btn btn-primary">Save Working Hours</button>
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
