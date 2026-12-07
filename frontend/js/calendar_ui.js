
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



// === ZEN_CALENDAR_HOLIDAYS_START ===
const ZEN_HOLIDAYS_KEY = "zenwork_holidays_v1";

function getZenHolidays() {
  try { return JSON.parse(localStorage.getItem(ZEN_HOLIDAYS_KEY) || "[]"); } catch { return []; }
}
function saveZenHolidays(list) {
  localStorage.setItem(ZEN_HOLIDAYS_KEY, JSON.stringify(list));
}

async function syncZenHolidaysFromApi() {
  try {
    const res = await apiRequest("/calendar/holidays");
    if (res && Array.isArray(res.holidays)) saveZenHolidays(res.holidays);
  } catch (_) {}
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
  await syncZenHolidaysFromApi();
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
  const chipsHtml = holidays.length
    ? holidays.map(h => `
        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
          ${esc(h.holiday_date)} · ${esc(h.title)}
          ${isAdmin ? `<button type="button" onclick="deleteZenCompanyHoliday('${h.id}','${esc(h.holiday_date)}')" class="ml-1 font-bold hover:text-red-900 cursor-pointer">&times;</button>` : ""}
        </span>`).join("")
    : `<span class="text-xs text-gray-400">No company holidays added yet.</span>`;

  const holidayCard = document.createElement("section");
  holidayCard.className = "card glass mt-4";
  holidayCard.style.gridColumn = "1 / -1";
  holidayCard.innerHTML = `
    <div class="card-head">
      <div>
        <h2>Company Holidays</h2>
        <small class="muted">Holidays highlighted on your workspace calendar</small>
      </div>
      <span class="chip push">${holidays.length} holiday${holidays.length === 1 ? "" : "s"}</span>
    </div>
    <div class="flex flex-wrap gap-2 mb-3">${chipsHtml}</div>
    ${isAdmin ? `
      <form class="form pt-3 border-t border-[var(--line)]" onsubmit="addZenCompanyHoliday(event)">
        <b class="text-xs uppercase tracking-wider muted">Add Company Holiday</b>
        <div class="form-row">
          <input id="calHolidayDate" type="date" required>
          <input id="calHolidayTitle" type="text" placeholder="Holiday title (e.g. Diwali)" required>
        </div>
        <button type="submit" class="btn btn-primary">+ Add Holiday to Calendar</button>
      </form>
    ` : ""}
  `;
  host.appendChild(holidayCard);
};
registerSection("calendar", renderCalendarSection);
// === ZEN_CALENDAR_HOLIDAYS_END ===
