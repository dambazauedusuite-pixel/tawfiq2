// A small guided-tour engine: spotlight on a real element, a card beside it (a sheet on phones), keyboard and touch friendly.
const E = (h) => { const t = document.createElement("template"); t.innerHTML = h.trim(); return t.content.firstChild; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const isVisible = (el) => { if (!el) return false; const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && r.right > 0 && r.left < innerWidth; };
const pick = (sel) => { const list = [].concat(sel || []); for (const s of list) for (const el of document.querySelectorAll(s)) if (isVisible(el)) return el; return null; };
export const seen = (key) => { try { return localStorage.getItem("da_tour_off") === "1" || localStorage.getItem(key) === "1"; } catch { return false; } };
const mark = (key) => { try { localStorage.setItem(key, "1"); } catch { /* private mode */ } };
const small = () => matchMedia("(max-width:760px)").matches;

let live = null;
const css = () => new Promise((res) => {
  if (document.getElementById("tour-css")) return res();
  const l = document.createElement("link"); l.id = "tour-css"; l.rel = "stylesheet"; l.href = new URL("../css/tour.css", import.meta.url).href;
  l.onload = l.onerror = () => res(); document.head.appendChild(l);
});
export async function runTour({ steps, key, brand = "", onEnd }) {
  if (live) live.close(false);
  await css();
  steps = steps.filter((s) => !s.when || s.when());
  if (!steps.length) return;
  const root = E(`<div class="tg" role="dialog" aria-modal="true" aria-labelledby="tg-title" aria-describedby="tg-body">
    <div class="tg-shade"></div><div class="tg-spot"></div>
    <div class="tg-card" tabindex="-1">
      <div class="tg-top"><span class="tg-rg a"></span><span class="tg-rg b"></span><span class="tg-ic"><i class="fas"></i></span>
        <div class="tg-meta"><small class="tg-count"></small><div class="tg-bar">${steps.map(() => "<i></i>").join("")}</div></div>
        <button class="tg-x" type="button" aria-label="Close the tour"><i class="fas fa-xmark"></i></button></div>
      <div class="tg-main"><h3 id="tg-title"></h3><div class="tg-body" id="tg-body"></div></div>
      <div class="tg-foot"><button class="tg-skip" type="button">Skip tour</button><span></span><button class="tg-back" type="button"><i class="fas fa-arrow-left"></i> Back</button><button class="tg-next" type="button">Next <i class="fas fa-arrow-right"></i></button></div>
    </div></div>`);
  document.body.appendChild(root); document.documentElement.classList.add("tg-on");
  const card = root.querySelector(".tg-card"), spot = root.querySelector(".tg-spot");
  const q = (s) => root.querySelector(s);
  let i = -1, token = 0, el = null, prevFocus = document.activeElement;

  const place = () => {
    const s = steps[i]; if (!s) return;
    const vw = innerWidth, vh = innerHeight, mob = small();
    const pad = mob ? 6 : 8;
    if (!el || !isVisible(el)) { root.classList.add("center"); card.style.cssText = ""; spot.style.cssText = ""; return; }
    root.classList.remove("center");
    const r = el.getBoundingClientRect();
    const sx = Math.max(6, r.left - pad), sy = Math.max(6, r.top - pad), sw = Math.min(vw - 12, r.width + pad * 2), sh = Math.min(vh - 12, r.height + pad * 2);
    spot.style.cssText = `left:${sx}px;top:${sy}px;width:${sw}px;height:${sh}px;border-radius:${Math.min(18, Math.max(10, sh / 2.2))}px`;
    const cw = card.offsetWidth, ch = card.offsetHeight;
    if (mob) {
      const top = r.top + r.height / 2 > vh * 0.52;   // target in the lower half: the sheet goes to the top
      card.style.cssText = `left:0;right:0;width:auto;${top ? "top:0;bottom:auto;border-radius:0 0 22px 22px" : "bottom:0;top:auto;border-radius:22px 22px 0 0"}`;
    } else {
      let x, y; const gap = 20;
      if (r.right + gap + cw < vw - 12) { x = r.right + gap; y = r.top + r.height / 2 - ch / 2; }                // to the right (sidebar items)
      else if (r.bottom + gap + ch < vh - 12) { x = r.left + r.width / 2 - cw / 2; y = r.bottom + gap; }       // below
      else if (r.top - gap - ch > 12) { x = r.left + r.width / 2 - cw / 2; y = r.top - gap - ch; }               // above
      else { x = r.left - gap - cw; y = r.top; }
      card.style.cssText = `left:${Math.max(12, Math.min(vw - cw - 12, x))}px;top:${Math.max(12, Math.min(vh - ch - 12, y))}px;bottom:auto;right:auto;border-radius:22px`;
    }
  };
  let raf = 0; const again = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(place); };
  addEventListener("resize", again); addEventListener("scroll", again, true);

  async function show(n, dir = 1) {
    const t = ++token;
    if (n < 0) n = 0;
    if (n >= steps.length) return close(true);
    i = n; const s = steps[i];
    root.classList.add("busy");
    try { await s.before?.(); } catch (e) { console.warn(e); }
    if (t !== token) return;
    el = s.target ? pick(s.target) : null;
    if (s.target && !el) { await wait(250); el = pick(s.target); }
    if (el) { try { el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" }); } catch { el.scrollIntoView(); } await wait(60); }
    root.classList.toggle("hero", !!s.hero);
    q(".tg-ic i").className = `fas ${s.icon || "fa-circle-info"}`;
    q(".tg-count").textContent = s.hero && i === 0 ? "Guided tour" : `Step ${i + 1} of ${steps.length}`;
    root.querySelectorAll(".tg-bar i").forEach((b, k) => b.classList.toggle("on", k <= i));
    q("#tg-title").textContent = s.title; q("#tg-body").innerHTML = s.body;
    q(".tg-back").style.visibility = i === 0 ? "hidden" : "visible";
    const last = i === steps.length - 1;
    q(".tg-next").innerHTML = last ? 'Finish <i class="fas fa-check"></i>' : i === 0 ? 'Start <i class="fas fa-arrow-right"></i>' : 'Next <i class="fas fa-arrow-right"></i>';
    q(".tg-skip").style.visibility = last ? "hidden" : "visible";
    card.classList.remove("in"); void card.offsetWidth; card.classList.add("in");
    root.classList.remove("busy"); place(); requestAnimationFrame(place);
    q(".tg-next").focus({ preventScroll: true });
  }
  async function close(done) {
    token++; removeEventListener("resize", again); removeEventListener("scroll", again, true); document.removeEventListener("keydown", onKey, true);
    if (key) mark(key);
    root.classList.add("out"); await wait(260); root.remove(); document.documentElement.classList.remove("tg-on"); live = null;
    try { await onEnd?.(done); } catch (e) { console.warn(e); }
    try { prevFocus?.focus?.({ preventScroll: true }); } catch { /* element gone */ }
  }
  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); close(false); }
    else if (e.key === "ArrowRight") { e.preventDefault(); show(i + 1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); show(i - 1); }
    else if (e.key === "Tab") {   // keep focus inside the card
      const f = [...card.querySelectorAll("button")].filter((b) => b.style.visibility !== "hidden"); if (!f.length) return;
      const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  };
  document.addEventListener("keydown", onKey, true);
  q(".tg-next").onclick = () => show(i + 1); q(".tg-back").onclick = () => show(i - 1);
  q(".tg-skip").onclick = () => close(false); q(".tg-x").onclick = () => close(false);
  live = { close };
  await show(0);
}
