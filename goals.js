"use strict";
// Goals for the year, shown on the home page. Carl sets the targets: change the numbers here.
const GOALS = { year: 2027, films: 300, fresh: 200, bestPicture: 12, old: 25, oldBefore: 1990 };

function goalsCard() {
  const { year } = GOALS, y = String(year), day = 864e5;
  const now = new Date(), today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const start = Date.UTC(year, 0, 1), end = Date.UTC(year + 1, 0, 1), total = (end - start) / day;
  const gone = Math.min(total, Math.max(0, (today - start) / day)), ahead = today < start, over = today >= end;

  const seen = new Set(), views = [], fresh = [];
  DIARY.forEach(d => {
    const isNew = !seen.has(d.m) && !d.rw; seen.add(d.m);
    if (d.d.slice(0, 4) !== y) return;
    views.push(d); if (isNew) fresh.push(d);
  });
  const goals = [
    ["🎬", "Films watched", views.length, GOALS.films, views.length && `#/diary/${y}`],
    ["✨", "New to you", fresh.length, GOALS.fresh, fresh.length && `#/diary/${y}/first`],
    ["🏆", "Best Picture winners", fresh.filter(d => F[d.m].bp).length, GOALS.bestPicture, "#/oscars/watchlist"],
    ["📼", `New to you, made before ${GOALS.oldBefore}`, fresh.filter(d => parseInt(F[d.m].y, 10) < GOALS.oldBefore).length, GOALS.old],
  ].map(([icon, label, n, target, href]) => ({ icon, label, n, target, href, gap: n - Math.round(target * gone / total) }));

  const status = g => {
    if (g.n >= g.target) return `<b class="gl-ok">✓ Done</b>${g.n > g.target ? ` · ${g.n - g.target} extra` : ""}`;
    const left = g.target - g.n;
    if (over) return `<b class="gl-no">${left} short</b>`;
    if (ahead) return `${left} to go`;
    return `${g.gap > 0 ? `<b class="gl-ok">${g.gap} ahead</b>` : g.gap < 0 ? `<b class="gl-no">${-g.gap} behind</b>` : '<b class="gl-ok">On track</b>'} · ${left} to go`;
  };
  const days = n => `${n} ${n === 1 ? "day" : "days"}`;
  const when = ahead ? `Starts in ${days((start - today) / day)}` : over ? "Final result" : `${now.getDate()} ${MONTHS[now.getMonth()]} · ${days((end - today) / day - 1)} left`;
  const good = goals.filter(g => over ? g.n >= g.target : g.n >= g.target || g.gap >= 0).length;
  const marker = !ahead && !over;
  return `<section class="goals"><span class="eyebrow">${when}</span><h2 class="display">${year} goals</h2>
    ${ahead ? "" : `<p class="gl-sum">${good} of ${goals.length} ${over ? "reached" : "on track"}</p>`}
    <div class="gl-list">${goals.map(g => `<div class="gl-row">
      <div class="gl-top"><span>${g.icon} ${g.href ? `<a href="${g.href}">${g.label}</a>` : g.label}</span><b>${g.n} <small>/ ${g.target}</small></b></div>
      <div class="gl-bar" role="progressbar" aria-label="${g.label}" aria-valuemin="0" aria-valuemax="${g.target}" aria-valuenow="${Math.min(g.n, g.target)}"><i style="width:${Math.min(100, g.n / g.target * 100)}%"></i>${marker ? `<u style="left:${gone / total * 100}%"></u>` : ""}</div>
      <div class="gl-state">${status(g)}</div></div>`).join("")}</div>
    ${marker ? '<p class="gl-key"><i></i> Where you need to be today to finish on time</p>' : ""}</section>`;
}
