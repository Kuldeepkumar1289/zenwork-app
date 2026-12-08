async function renderPerformanceSection() {
  const perf = await fetchOr(API.analytics, {});

  const total   = allTasks.length;
  const count   = test => allTasks.filter(test).length;
  const done    = count(t => t.status === "COMPLETED");
  const blocked = count(t => t.status === "BLOCKED");
  const overdue = count(t => t.status !== "COMPLETED" && t.due_date && new Date(t.due_date) < new Date());
  const rate    = total ? Math.round((done / total) * 100) : 0;

  let scoreText = "--%";
  if (perf.overall_score !== undefined) {
    scoreText = Math.round(perf.overall_score) + "%";
  } else if (perf.on_time_delivery_rate !== undefined || total > 0) {
    const deliv = Math.round(perf.on_time_delivery_rate ?? rate);
    const hrs = Number(perf.total_hours_logged || 0);
    const bonus = hrs > 0 ? Math.min(20, Math.round(hrs * 2.5)) : 10;
    const calc = Math.max(0, Math.min(100, Math.round((deliv * 0.8) + bonus - (blocked * 5))));
    scoreText = calc + "%";
  }

  const statuses = [
    ["TODO", "To do"],
    ["IN_PROGRESS", "In progress"],
    ["PENDING_REVIEW", "Pending review"],
    ["BLOCKED", "Blocked"],
    ["COMPLETED", "Completed"]
  ].map(([key, label]) => [label, count(t => t.status === key)]);

  const priorities = ["LOW", "MEDIUM", "HIGH", "CRITICAL"]
    .map(p => [p[0] + p.slice(1).toLowerCase(), count(t => t.priority === p)]);

  const hasWeekly = Array.isArray(perf.weekly);
  const weekly = hasWeekly ? perf.weekly : [3, 7, 4, 9, 8, 2, 5];

  setSection(`
    ${pageHead("Performance", "A productive week, one step at a time.")}

    <div class="kpis">
      ${kpi("Overall score", scoreText, "From your analytics")}
      ${kpi("Completion rate", rate + "%", `${done} of ${total} tasks`)}
      ${kpi("Overdue", overdue, "Not completed, past due")}
      ${kpi("Blocked", blocked, "Waiting on something")}
    </div><div class="split">
  <div style="display:flex;flex-direction:column;gap:14px;">
    <section class="card glass">
      <div class="card-head"><h2>Weekly velocity</h2><span class="chip push">${hasWeekly ? "Live" : "Sample curve"}</span></div>
      <div id="perfChart" class="ridge"></div>
    </section>
    <section class="card glass">
      <div class="card-head"><h2>Performance analytics</h2><span class="chip push">${scoreText}</span></div>
      <p class="muted" style="margin:4px 0 12px;font-size:12px;">A productive week, one step at a time.</p>
      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;font-size:12px;">
        <div style="padding:10px 12px;border-radius:12px;background:rgba(255,255,255,0.55);border:1px solid var(--line);">
          <div class="muted" style="font-size:11px;">Efficiency Score</div>
          <div style="font-size:18px;font-weight:800;margin-top:2px;">${scoreText}</div>
        </div>
        <div style="padding:10px 12px;border-radius:12px;background:rgba(255,255,255,0.55);border:1px solid var(--line);">
          <div class="muted" style="font-size:11px;">Completion Rate</div>
          <div style="font-size:18px;font-weight:800;margin-top:2px;">${rate}%</div>
        </div>
      </div>
    </section>
  </div><section class="card glass"><div class="card-head"><h2>Tasks by status</h2></div>
        ${barRows(statuses, total)}
        <div class="card-head" style="margin-top:18px"><h2>Tasks by priority</h2></div>
        ${barRows(priorities, total)}
      </section></div>
  `);

  if (window.DaylightChart) DaylightChart.render(weekly, undefined, "perfChart");
}

function barRows(items, total) {
  if (!total) return emptyState("No tasks yet.");
  return items.map(([label, n]) => `
    <div class="bar-row"><span>${esc(label)}</span><div class="bar"><i style="width:${Math.round((n / total) * 100)}%"></i></div><b>${n}</b></div>`).join("");
}

registerSection("performance", renderPerformanceSection);