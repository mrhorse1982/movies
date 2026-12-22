"use strict";
// Franchise ranking: #/ranking/<all|complete|one|more|unknown>/<all|big>. Ratings from the diary, unseen films from data/sequels.json.
const rkName = n => n.replace(/^(the|a)\s+/i, "");
function franchiseStatus(n) {
  const list = franchiseUnseen(n), out = list.filter(m => !m.up), soon = list.filter(m => m.up);
  const key = (SEQ.nolist || []).includes(n) ? "unknown" : !out.length ? "complete" : out.length === 1 ? "one" : "more";
  return { key, out, soon };
}
pages.ranking = function (status, size) {
  const head = `<h1>Franchise ranking</h1>${franchiseTabs("rank")}`;
  if (!SEQ) return `${head}<p class="muted">Loading…</p>`;
  const groups = { all: "All", complete: "Complete", one: "One film away", more: "More to watch", unknown: "Can't check" };
  if (!groups[status]) status = "all";
  if (size !== "big") size = "all";
  const every = Object.keys(S.franchises).filter(n => size === "all" || franchiseStats(n).films >= 3)
    .map(n => ({ n, ...franchiseStats(n), ...franchiseStatus(n) }))
    .sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1) || b.films - a.films || b.views - a.views || rkName(a.n).localeCompare(rkName(b.n)));
  // Equal averages share a place (1, 2, 2, 4…); places stay the same when a status filter is on.
  every.forEach((f, i) => { const p = every[i - 1]; f.rank = p && r2(p.avg) === r2(f.avg) ? p.rank : i + 1; });
  const count = k => every.filter(f => k === "all" || f.key === k).length;
  const list = every.filter(f => status === "all" || f.key === status);
  const pills = (items, cur, href) => `<div class="filters">${items.map(([k, l]) => k === cur ? `<b>${l}</b>` : `<a href="${href(k)}">${l}</a>`).join("")}</div>`;
  const missing = m => `<a href="${tmdbUrl(m.id)}" target="_blank" rel="noopener">${esc(m.t)}</a> (${m.d.slice(0, 4)})`;
  const state = f => {
    const soon = f.soon.length ? `<small>Coming: ${f.soon.map(m => `${missing(m)}`).join(", ")}</small>` : "";
    if (f.key === "complete") return `<span class="pill rw">✓ Complete</span>${soon}`;
    if (f.key === "one") return `<span class="pill cin">1 film away</span><small>Still to watch: ${missing(f.out[0])}</small>${soon}`;
    if (f.key === "more") return `<span class="pill">${f.out.length} to watch</span>${soon}`;
    return `<span class="pill unk">No series list to check</span>`;
  };
  const thumb = n => { const id = S.franchises[n].find(m => F[m].img); return id ? `<img loading="lazy" alt="" src="${isrc(F[id].img, "w92")}">` : `<i></i>`; };
  return `${head}<p class="muted">Every series in your diary, ordered by the average rating of all your viewings. Complete means you've seen every released film in the TMDB series your films belong to (checked ${fmtDate(SEQ.built)}). TMDB sometimes lists a reboot as a separate series, so those can be missed.</p>
    <div class="tiles">${tile(every.length, "Franchises ranked", "🏆")}${tile(count("complete"), "Complete", "✅")}${tile(count("one"), "One film away", "🎯")}${tile(count("more"), "More than one to watch")}</div>
    ${pills(Object.entries(groups).filter(([k]) => count(k) || k === status).map(([k, l]) => [k, `${l} (${count(k)})`]), status, k => `#/ranking/${k}/${size}`)}
    ${pills([["all", "Any size"], ["big", "3 or more films"]], size, k => `#/ranking/${status}/${k}`)}
    ${list.length ? `<div class="rklist">${list.map(f => `<div class="rkrow"><b class="rkn">${f.rank}</b>${thumb(f.n)}
      <div class="rkmain"><a href="#/franchise/${fran(f.n)}">${esc(f.n)}</a><small>${f.films} films · ${f.views} viewings · ${f.span}</small></div>
      <div class="rkavg"><b>${r2(f.avg)}</b>${stars(f.avg != null ? Math.round(f.avg * 2) / 2 : null)}</div>
      <div class="rkstate">${state(f)}</div></div>`).join("")}</div>` : `<p class="muted">No franchises match.</p>`}`;
};
const _afterRank = afterRender;
afterRender = function (r) {
  _afterRank(r);
  if (r === "ranking") document.querySelector('nav a[href="#/franchises"]')?.classList.add("on");
};
