const $ = (s, r = document) => r.querySelector(s);

// Sticky nav + mobile menu
const nav = $(".nav"), links = $(".links"), btn = $(".menu-btn");
const onScroll = () => nav.classList.toggle("stuck", scrollY > 24);
addEventListener("scroll", onScroll, { passive: true }); onScroll();
btn.onclick = () => { const o = links.classList.toggle("open"); btn.innerHTML = `<i class="fas ${o ? "fa-xmark" : "fa-bars"}"></i>`; btn.setAttribute("aria-expanded", o); };
links.addEventListener("click", (e) => { if (e.target.closest("a")) { links.classList.remove("open"); btn.innerHTML = '<i class="fas fa-bars"></i>'; } });

// Scroll reveal
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.12 });
document.querySelectorAll(".reveal").forEach((el, i) => { el.style.setProperty("--d", (i % 4) * 0.08 + "s"); io.observe(el); });

// Count-up facts
const co = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return; co.unobserve(e.target);
  const to = +e.target.dataset.to, t0 = performance.now();
  const step = (t) => { const p = Math.min(1, (t - t0) / 1100); e.target.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}), { threshold: 0.6 });
document.querySelectorAll("[data-to]").forEach((el) => co.observe(el));

$("#year").textContent = new Date().getFullYear();

// Contact details come from the school profile (Settings page). If it can't be read publicly, the section stays tidy.
const { SCHOOL_DEFAULTS: D } = await import("../config.js");
try {
  const { db, doc, getDoc } = await import("../firebase.js");
  const saved = (await getDoc(doc(db, "settings", "school"))).data() || {};
  var s = { ...D, ...Object.fromEntries(Object.entries(saved).filter(([, v]) => v !== "")) };
  const set = (id, v, href) => { const c = $("#c-" + id); if (!c) return; if (!v) { c.classList.add("hide"); return; } const el = $("span", c); el.textContent = v; if (href) { const a = document.createElement("a"); a.href = href; a.textContent = v; el.replaceChildren(a); } };
  set("address", s.address); set("phone", s.phone, s.phone && "tel:" + s.phone.replace(/\s+/g, "")); set("email", s.email, s.email && "mailto:" + s.email);
  if (s.motto) $("#motto").textContent = s.motto;
} catch (e) { /* public read not enabled: use the built-in details */
  const set2 = (id, v, href) => { const c = $("#c-" + id); if (!c || !v) return; const a = document.createElement(href ? "a" : "b"); if (href) a.href = href; a.textContent = v; $("span", c).replaceChildren(a); };
  set2("address", D.address); set2("phone", D.phone, "tel:" + D.phone); $("#c-email")?.classList.add("hide");
}
if (![...document.querySelectorAll(".cc")].some((c) => !c.classList.contains("hide"))) $("#contact-empty").classList.remove("hide");

// Application status shortcut + whether admissions are open
$("#hs-form").addEventListener("submit", (e) => { e.preventDefault(); const v = $("#hs-no").value.trim(); if (v) location.href = "apply.html?no=" + encodeURIComponent(v); });
try {
  const { db, doc, getDoc } = await import("../firebase.js");
  const [c, p] = await Promise.all([getDoc(doc(db, "application_config", "main")).catch(() => null), getDoc(doc(db, "platform_config", "public")).catch(() => null)]);
  const open = c?.exists() && c.data().enabled !== false && p?.data()?.applications !== false;
  $("#hs-state").textContent = open ? "Admissions are open" : "Admissions are closed";
  if (!open) $("#hs-state").nextElementSibling.nextElementSibling.textContent = "Admissions are not open right now. You can still check an existing application on the right.";
} catch (e) { /* leave defaults */ }
