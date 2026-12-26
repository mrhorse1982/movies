"use strict";
// Menu: drop-down groups on a computer; on a phone the bottom bar's More button opens all the groups in a panel.
const menuEl = document.querySelector("#menu"), moreBtn = document.querySelector(".tabbar button"), findBtn = document.querySelector(".find");
const SUBPAGE_OF = { franchise: "franchises", ranking: "franchises", tickets: "cinema" };

function openMenu(open) { document.body.classList.toggle("menu-open", open); moreBtn.setAttribute("aria-expanded", open); }
function openGroup(group) {
  menuEl.querySelectorAll("section").forEach(s => { s.classList.toggle("open", s === group); s.querySelector("button").setAttribute("aria-expanded", s === group); });
}
function openSearch(open) { document.querySelector("header").classList.toggle("searching", open); findBtn.setAttribute("aria-expanded", open); }
function closeMenus() { openMenu(false); openGroup(null); openSearch(false); }

// Called by route() for every page: closes whatever was open and lights up where you are
function markMenu(page) {
  closeMenus();
  const href = "#/" + (page === "home" ? "" : SUBPAGE_OF[page] || page);
  document.querySelectorAll("nav a").forEach(a => a.classList.toggle("on", a.getAttribute("href") === href));
  menuEl.querySelectorAll("section").forEach(s => s.classList.toggle("has-on", !!s.querySelector(".on")));
  moreBtn.classList.toggle("on", !!menuEl.querySelector(".on") && !document.querySelector(".tabbar a.on"));
}

moreBtn.onclick = () => { const open = !document.body.classList.contains("menu-open"); closeMenus(); openMenu(open); };
findBtn.onclick = () => { const open = findBtn.getAttribute("aria-expanded") !== "true"; closeMenus(); openSearch(open); if (open) document.querySelector("#q").focus(); };
menuEl.querySelectorAll("button").forEach(b => b.onclick = () => openGroup(b.parentNode.classList.contains("open") ? null : b.parentNode));
// A link to the page you're already on doesn't change the address, so close here as well
document.querySelectorAll("nav a").forEach(a => a.addEventListener("click", closeMenus));
document.querySelector(".scrim").onclick = closeMenus;
document.addEventListener("click", e => { if (!e.target.closest("#menu")) openGroup(null); });
document.addEventListener("keydown", e => { if (e.key === "Escape") closeMenus(); });
