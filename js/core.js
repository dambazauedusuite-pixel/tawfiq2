// Shared engine: auth guard, app shell, state, helpers used by every admin page.
import { auth, db, onAuthStateChanged, signOut, collection, getDocs, addDoc, doc, getDoc, setDoc, deleteDoc, query, where } from "./firebase.js";
import { NAV, LOGO, SCHOOL_DEFAULTS, DEFAULT_CLASSES, DEFAULT_TERMS, VERIFY_BASE, FEATURES, PAGE_FEATURE } from "./config.js";
import { demo, startDemo, demoBar } from "./demo.js";
import { isStudentUser } from "./student-lib.js";

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// 10-digit bank accounts read as 0123 456 789; other lengths in groups of four
export const spaced = (n) => { const d = String(n).replace(/\s+/g, ""); return d.length === 10 ? d.replace(/(\d{4})(\d{3})(\d{3})/, "$1 $2 $3") : d.replace(/(.{4})(?=.)/g, "$1 "); };
export const money = (n) => "₦" + (Number(n) || 0).toLocaleString("en-NG");
export const ordinal = (n) => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
export const calcGrade = (x) => (x >= 70 ? "A" : x >= 60 ? "B" : x >= 50 ? "C" : x >= 45 ? "D" : x >= 40 ? "E" : "F");
export const tierOf = (a) => (a >= 90 ? "1A (Distinction)" : a >= 80 ? "1B (Excellence)" : a >= 70 ? "2A (Merit)" : a >= 60 ? "2B (Credit)" : a >= 50 ? "3A (Pass)" : a >= 40 ? "3B (Fair)" : "Fail");
export const optionsHTML = (list, sel) => list.map((v) => `<option value="${esc(v)}"${v === sel ? " selected" : ""}>${esc(v)}</option>`).join("");

export const state = { features: {}, user: null, classes: [], sessions: [], activeSession: "", activeTerm: "", school: { ...SCHOOL_DEFAULTS } };

/* ---------- Toasts & modals ---------- */
export function toast(msg, type = "success") {
  let box = $("#toasts");
  if (!box) { box = document.createElement("div"); box.id = "toasts"; document.body.appendChild(box); }
  const t = document.createElement("div");
  t.className = "toast " + type;
  t.innerHTML = `<i class="fas ${type === "error" ? "fa-circle-exclamation" : "fa-circle-check"}"></i><span>${esc(msg)}</span>`;
  box.appendChild(t);
  setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 300); }, 3200);
}
export const openModal = (id) => $("#" + id)?.classList.add("active");
export const closeModal = (id) => $("#" + id)?.classList.remove("active");
document.addEventListener("click", (e) => {
  const o = e.target.closest("[data-open]"); if (o) openModal(o.dataset.open);
  const c = e.target.closest("[data-close]"); if (c) closeModal(c.dataset.close);
  if (e.target.classList?.contains("modal") && !e.target.hasAttribute("data-keep")) e.target.classList.remove("active");
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") $$(".modal.active:not([data-keep])").forEach((m) => m.classList.remove("active")); });

/* ---------- Small utilities ---------- */
const loaded = {};
export const loadScript = (src) => loaded[src] ||= new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });

export function fileToDataURL(file, maxW = 300) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = reject;
    r.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const w = Math.min(maxW, img.width), c = document.createElement("canvas");
        c.width = w; c.height = Math.round(img.height * (w / img.width));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", 0.75));
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    r.readAsDataURL(file);
  });
}

export async function qrDataURL(text, size = 110) {
  await loadScript("https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js");
  return new Promise((resolve) => {
    const box = document.createElement("div");
    new window.QRCode(box, { text, width: size, height: size });
    setTimeout(() => resolve(box.querySelector("canvas")?.toDataURL() || ""), 120);
  });
}

export function countUp(el, to, ms = 900) {
  const t0 = performance.now();
  const step = (t) => { const p = Math.min(1, (t - t0) / ms); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))).toLocaleString(); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

/* ---------- Printing ---------- */
export async function printHTML(html, { landscape = false } = {}) {
  let root = $("#print-root");
  if (!root) { root = document.createElement("div"); root.id = "print-root"; document.body.appendChild(root); }
  let st = $("#page-style");
  if (!st) { st = document.createElement("style"); st.id = "page-style"; document.head.appendChild(st); }
  st.textContent = `@page{size:A4 ${landscape ? "landscape" : "portrait"};margin:0}`;
  root.innerHTML = html;
  if (demo.on) { stampDemo(root); document.dispatchEvent(new CustomEvent("demo-event", { detail: "print" })); }
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load("700 16px Fraunces"), document.fonts.load("16px Figtree"),
        document.fonts.load("700 16px Amiri", state.school.arabic), document.fonts.load("16px 'Great Vibes'", "Abc"),
        ...$$("img", root).map((i) => (i.complete ? 1 : new Promise((r) => { i.onload = i.onerror = r; }))),
      ]),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch (_) { /* print anyway */ }
  const done = () => { root.innerHTML = ""; window.removeEventListener("afterprint", done); };
  window.addEventListener("afterprint", done);
  window.print();
}

const stampDemo = (root) => $$(".doc", root).forEach((d) => d.insertAdjacentHTML("beforeend", '<div class="demo-wm"><span>DEMO · NOT VALID</span><span>DEMO · NOT VALID</span><span>DEMO · NOT VALID</span></div>'));

/* Scales an A4 document to fit inside a preview container */
export function mountPreview(container, html, landscape = false) {
  container.innerHTML = `<div class="scaler">${html}</div>`;
  if (demo.on) stampDemo(container);
  const scaler = container.firstElementChild, w = landscape ? 1122.5 : 793.7, h = landscape ? 793.7 : 1122.5;
  const fit = () => { const k = Math.min(1, (container.clientWidth - 28) / w); scaler.style.transform = `scale(${k})`; scaler.style.width = w + "px"; container.style.height = Math.min(scaler.offsetHeight * k + 28, innerHeight * 0.7) + "px"; };
  requestAnimationFrame(fit);
}

/* ---------- Firestore helpers ---------- */
export async function moveToRecycle(col, id, data) {
  await addDoc(collection(db, "recycle_bin"), { originalCollection: col, originalId: id, data, deletedAt: new Date() });
}
export async function softDelete(col, id) {
  const ref = doc(db, col, id), snap = await getDoc(ref);
  if (!snap.exists()) return false;
  await moveToRecycle(col, id, snap.data());
  await deleteDoc(ref);
  return true;
}

const guessYear = () => { const d = new Date(), y = d.getFullYear(); return d.getMonth() >= 8 ? `${y}/${y + 1}` : `${y - 1}/${y}`; };

export async function loadClasses() {
  let snap = await getDocs(collection(db, "classes"));
  if (snap.empty) {
    await Promise.all(DEFAULT_CLASSES.map((name, i) => addDoc(collection(db, "classes"), { name, order: i })));
    snap = await getDocs(collection(db, "classes"));
  }
  state.classes = [...new Set(snap.docs.map((d) => d.data()).sort((a, b) => (a.order ?? 1e15) - (b.order ?? 1e15)).map((c) => c.name))];   // duplicates (same name) are shown once
}
export async function loadSessions() {
  let snap = await getDocs(collection(db, "sessions"));
  if (snap.empty) { await addDoc(collection(db, "sessions"), { name: guessYear(), terms: DEFAULT_TERMS }); snap = await getDocs(collection(db, "sessions")); }
  state.sessions = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.name.localeCompare(a.name));
}
export async function loadActive() {
  try {
    const s = await getDoc(doc(db, "settings", "global"));
    const d = s.exists() ? s.data() : {};
    state.activeSession = d.activeSession || state.sessions[0]?.name || "";
    const terms = state.sessions.find((x) => x.name === state.activeSession)?.terms || DEFAULT_TERMS;
    state.activeTerm = d.activeTerm || terms[0];
  } catch (e) { console.error(e); }
}
export async function loadSchool() {
  try {
    const [s, p] = await Promise.all([getDoc(doc(db, "settings", "school")), getDoc(doc(db, "settings", "principal"))]);
    if (s.exists()) state.school = { ...SCHOOL_DEFAULTS, ...Object.fromEntries(Object.entries(s.data()).filter(([, v]) => v !== "")) };
    if (p.exists()) { state.school.principal = p.data().name || ""; state.school.signature = p.data().signature || ""; }
  } catch (e) { console.error(e); }
}
/* Functions switched on/off by the platform administrator. If nothing has been configured yet, everything is available. */
export async function loadFeatures() {
  try { const s = await getDoc(doc(db, "platform_config", "features")); state.features = s.exists() ? s.data().features || {} : {}; } catch (e) { console.warn("Features not readable, leaving all on", e); }
}
export const featureOn = (id) => state.features[id]?.enabled !== false;
// The platform administrator can also stop a locked function from being tried as a demo
export const demoAllowed = (id) => state.features[id]?.demo !== false;
// Keeps "?demo=1" on a link while a demo is running
export const demoURL = (href) => (demo.on ? href + (href.includes("?") ? "&" : "?") + "demo=1" : href);
export const featurePrice = (id) => Number(state.features[id]?.price ?? FEATURES.find((f) => f.id === id)?.price ?? 0);

export async function saveActive(session, term) {
  await setDoc(doc(db, "settings", "global"), { activeSession: session, activeTerm: term });
  state.activeSession = session; state.activeTerm = term; updatePill();
}

/* ---------- Dropdown helpers ---------- */
export function fillClassSelect(el, { all = false } = {}) {
  if (el) el.innerHTML = (all ? '<option value="All">All Classes</option>' : "") + optionsHTML(state.classes);
}
export function fillSessionTerm(sessEl, termEl) {
  if (sessEl) { sessEl.innerHTML = optionsHTML(state.sessions.map((s) => s.name)); sessEl.value = state.activeSession || sessEl.value; }
  const upd = () => {
    if (!termEl) return;
    const terms = state.sessions.find((x) => x.name === sessEl?.value)?.terms || DEFAULT_TERMS;
    termEl.innerHTML = optionsHTML(terms);
    if (sessEl?.value === state.activeSession && terms.includes(state.activeTerm)) termEl.value = state.activeTerm;
  };
  sessEl?.addEventListener("change", upd); upd();
}

/* ---------- Shell ---------- */
function updatePill() {
  const p = $("#term-pill"); if (p) p.innerHTML = `<span class="lbl">Session</span> <b>${esc(state.activeSession || "—")}</b> · <span>${esc(state.activeTerm || "—")}</span>`;
}

function renderShell(page, title) {
  const content = $("#page-content");
  const email = state.user.email || "admin", name = email.split("@")[0];
  const locked = FEATURES.filter((f) => !featureOn(f.id)).length;
  const nav = NAV.map((g) => `<div class="nav-group">${g.g}</div>` + g.items.map(([id, label, ic]) => {
    const off = PAGE_FEATURE[id] && !featureOn(PAGE_FEATURE[id]);
    return `<a class="nav-link${id === page ? " active" : ""}${id === "upgrade" ? " nav-up" : ""}" href="${id}.html"><i class="fas ${ic}"></i>${label}${off ? `${demoAllowed(PAGE_FEATURE[id]) ? '<span class="nav-demo">Demo</span>' : ""}<i class="fas fa-lock nav-lock" title="Locked"></i>` : ""}</a>`;
  }).join("")).join("");
  const shell = document.createElement("div");
  shell.className = "app";
  shell.innerHTML = `
    <aside class="sidebar" id="sidebar">
      <a class="brand" href="dashboard.html"><img src="${LOGO}" alt="Daruttaufiq logo"><div><strong>Daruttaufiq</strong><small>Academy Portal</small></div></a>
      <nav class="side-nav">${nav}</nav>
      ${locked ? `<a class="side-up" href="upgrade.html"><i class="fas fa-crown"></i><div><b>${locked} function${locked > 1 ? "s" : ""} locked</b><small>Upgrade to unlock</small></div><i class="fas fa-arrow-right"></i></a>` : ""}
      <div class="side-foot">
        <div class="user"><span class="avatar">${esc(name[0]?.toUpperCase() || "A")}</span><div><b>${esc(name)}</b><small>Administrator</small></div></div>
        <button class="btn-logout" id="logout"><i class="fas fa-right-from-bracket"></i> Log out</button>
      </div>
    </aside>
    <div class="scrim" id="scrim"></div>
    <div class="main">
      <header class="topbar">
        <button class="burger" id="burger" aria-label="Open menu"><i class="fas fa-bars"></i></button>
        <h1>${esc(title)}</h1>
        <div class="term-pill" id="term-pill"></div>
        <button class="tour-btn" id="tour-btn" type="button" aria-label="Take the portal tour"><i class="fas fa-route"></i><span>Tour</span></button>
      </header>
      <main class="page" id="page"></main>
    </div>`;
  $("#page", shell).appendChild(content);
  document.body.prepend(shell);
  updatePill();
  const toggle = (open) => document.body.classList.toggle("nav-open", open);
  $("#burger").onclick = () => toggle(true);
  $("#scrim").onclick = () => toggle(false);
  $$(".nav-link").forEach((a) => a.addEventListener("click", () => toggle(false)));
  $("#logout").onclick = async () => { await signOut(auth); location.href = "index.html"; };
  $("#tour-btn").onclick = () => import("./tour-staff.js").then((m) => m.startStaffTour());
}

export async function initPage(page, title) {
  const user = await new Promise((res) => { const off = onAuthStateChanged(auth, (u) => { off(); res(u); }); });
  if (!user) { location.replace(`index.html?next=${page}.html`); return new Promise(() => {}); }
  if (isStudentUser(user)) { location.replace("student.html"); return new Promise(() => {}); }   // students never see staff pages
  state.user = user;
  const feat = PAGE_FEATURE[page];
  try {
    await loadFeatures();
    // A locked function opened with ?demo=1 runs on sample records only
    if (feat && !featureOn(feat) && demoAllowed(feat) && new URLSearchParams(location.search).get("demo") === "1") {
      await loadSchool();
      startDemo({ uid: user.uid, school: state.school });
    }
    await Promise.all([loadClasses(), loadSessions(), loadSchool()]);
    await loadActive();
  } catch (err) { return showFatal(err); }
  document.title = `${title} · ${state.school.name}`;
  renderShell(page, title);
  if (!$("#print-root")) { const r = document.createElement("div"); r.id = "print-root"; document.body.appendChild(r); }
  document.body.classList.add("ready");
  if (page === "dashboard" && !demo.on) import("./tour-staff.js").then((m) => m.maybeAutoStart()).catch(() => {});
  if (demo.on) { enterDemoUI(page, feat); return state; }
  if (feat && !featureOn(feat)) { await renderLocked(feat); return new Promise(() => {}); } // stops the page's own script
  return state;
}

function enterDemoUI(page, feat) {
  const f = FEATURES.find((x) => x.id === feat);
  document.body.classList.add("demo-mode");
  $("#page").prepend(demoBar({ page, name: esc(f.name), price: money(featurePrice(feat)), upgradeHref: `upgrade.html?f=${feat}`, exitHref: `${page}.html` }));
  // Links followed during a demo stay inside the demo
  const keep = (e) => {
    const a = e.target.closest?.("a[href]"); if (!a || a.closest(".demo-bar")) return;
    const url = new URL(a.getAttribute("href"), location.href);
    if (url.origin !== location.origin || a.getAttribute("href").startsWith("#") || a.hasAttribute("download") || url.protocol === "data:") return;
    const target = url.pathname.split("/").pop().replace(/\.html$/, ""), tf = PAGE_FEATURE[target];
    if (tf && !featureOn(tf) && demoAllowed(tf)) { url.searchParams.set("demo", "1"); a.href = url.href; }
    else if (!a.closest(".sidebar")) { e.preventDefault(); toast("That page isn't part of this demo"); }
  };
  document.addEventListener("click", keep, true);
  document.addEventListener("auxclick", keep, true);
}

/* Friendly "upgrade required" screen shown instead of a function the platform admin has switched off */
async function renderLocked(id) {
  const f = FEATURES.find((x) => x.id === id);
  let pending = null;
  try {
    const snap = await getDocs(query(collection(db, "upgrade_requests"), where("uid", "==", state.user.uid)));
    pending = snap.docs.map((d) => d.data()).find((r) => (r.status === "pending" || r.status === "ordered") && (r.featureIds || []).includes(id));
  } catch (e) { /* ignore */ }
  $("#page").innerHTML = `
    <div class="lock"><div class="lock-card">
      <div class="lock-top"><span class="lock-rings"></span>
        <div class="lock-badge"><i class="fas ${f.icon}"></i><span class="lock-pad"><i class="fas fa-lock"></i></span></div>
        <p class="lock-eyebrow">Upgrade required</p><h2>${esc(f.name)} is locked</h2>
      </div>
      <div class="lock-body">
        <p>${esc(f.desc)} This function isn't active for your school yet. Upgrade to start using it, and it opens as soon as your payment is confirmed.</p>
        <ul class="lock-perks">${f.perks.map((p) => `<li><i class="fas fa-circle-check"></i>${esc(p)}</li>`).join("")}</ul>
        ${pending ? `<div class="lock-pending"><i class="fas fa-hourglass-half"></i><div><b>${pending.status === "ordered" ? "Your order is waiting for payment" : "Your payment receipt is being checked"}</b><span>${pending.status === "ordered" ? "Order placed " + new Date(pending.createdAt).toLocaleDateString() + ". Pay, then send your receipt from the Upgrade page." : "Sent " + new Date(pending.createdAt).toLocaleDateString() + ". We'll unlock this function once it's confirmed."}</span></div></div>` : `<div class="lock-price"><small>One-time activation</small><b>${money(featurePrice(id))}</b></div>`}
        ${demoAllowed(id) ? `<div class="lock-demo"><div><b><i class="fas fa-flask"></i> See it work before you pay</b><span>Try every button on sample pupils. Your school records stay untouched.</span></div><a class="btn btn-primary" href="${location.pathname.split("/").pop() || "dashboard.html"}?demo=1"><i class="fas fa-play"></i> Try the demo</a></div>` : ""}
        <div class="lock-actions"><a class="btn btn-accent" href="upgrade.html?f=${id}"><i class="fas fa-crown"></i> ${pending ? "View my order" : "Order now"}</a><a class="btn btn-ghost" href="dashboard.html">Back to dashboard</a></div>
      </div></div></div>`;
}

/* Shown instead of an endless loading screen when Firestore can't be read after sign-in */
function showFatal(err) {
  console.error(err);
  const code = err?.code || "", msg = String(err?.message || err);
  let title = "Signed in, but the school data couldn't load", fix = msg;
  if (code === "permission-denied") fix = "Firestore security rules are blocking access. In Firebase Console → Firestore Database → Rules, publish the rules from README.md (allow read, write: if request.auth != null), then reload.";
  else if (code === "not-found" || code === "failed-precondition" || /does not exist|not been used|disabled/i.test(msg)) fix = "The Firestore database isn't created yet. In Firebase Console → Build → Firestore Database, press Create database, then reload.";
  else if (code === "unavailable" || /offline|network/i.test(msg)) fix = "Couldn't reach Firebase. Check your internet connection and try again.";
  document.body.classList.add("ready");
  const box = document.createElement("div");
  box.style.cssText = "min-height:100vh;display:grid;place-items:center;padding:1.5rem;background:var(--cream)";
  box.innerHTML = `<div class="card" style="max-width:520px;text-align:center"><img src="${LOGO}" alt="" style="width:72px;margin:0 auto 1rem"><h2 style="font-size:1.4rem;margin-bottom:.6rem">${esc(title)}</h2><p style="color:var(--muted);margin-bottom:.8rem">${esc(fix)}</p><p class="hint" style="margin-bottom:1.2rem">${esc(code || "error")}</p><div class="actions" style="justify-content:center"><button class="btn btn-primary" onclick="location.reload()">Try again</button><button class="btn btn-ghost" id="fatal-out">Log out</button></div></div>`;
  document.body.prepend(box);
  box.querySelector("#fatal-out").onclick = async () => { await signOut(auth); location.href = "index.html"; };
  return new Promise(() => {});
}

/* ---------- Document verification (QR codes point to the public verify.html page) ---------- */
// Deterministic short id, so re-printing the same report card re-uses the same code
export function vid(prefix, key) {
  let h1 = 0x811c9dc5, h2 = 0x1b873593;
  for (const ch of String(key)) { const x = ch.charCodeAt(0); h1 = Math.imul(h1 ^ x, 16777619); h2 = Math.imul(h2 + x, 2246822519) ^ (h2 >>> 13); }
  return `${prefix}-${((h1 >>> 0).toString(36) + (h2 >>> 0).toString(36)).toUpperCase().padStart(10, "0").slice(0, 10)}`;
}
export const randomId = (prefix) => `${prefix}-${[...crypto.getRandomValues(new Uint8Array(10))].map((b) => (b % 36).toString(36)).join("").toUpperCase()}`;
/* Saves a small public record (no marks, no payments, no photo) that the QR code opens. Returns the verification URL. */
export async function registerVerification(id, data) {
  if (demo.on) id = "DEMO-" + id;   // a demo document can never pass for a real one
  await setDoc(doc(db, "verifications", id), { ...data, school: state.school.name, issuedAt: new Date().toISOString() }, { merge: true });
  return `${VERIFY_BASE}?v=${encodeURIComponent(id)}`;
}

/* Turns a photo of a signature into a clean transparent PNG */
export function signatureToPNG(file, { maxW = 520, removeBg = true } = {}) {
  return new Promise((resolve, reject) => {
    const r = new FileReader(); r.onerror = reject;
    r.onload = (ev) => {
      const img = new Image(); img.onerror = reject;
      img.onload = () => {
        const w = Math.min(maxW, img.width), c = document.createElement("canvas");
        c.width = w; c.height = Math.round(img.height * (w / img.width));
        const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height);
        if (removeBg) {
          const im = x.getImageData(0, 0, c.width, c.height), d = im.data;
          for (let i = 0; i < d.length; i += 4) {
            const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            d[i + 3] = Math.max(0, Math.min(255, Math.round(((225 - lum) / 90) * 255)));   // paper → transparent, ink → opaque
            d[i] = 18; d[i + 1] = 24; d[i + 2] = 64;                                         // clean dark-blue ink
          }
          x.putImageData(im, 0, 0);
        }
        resolve(c.toDataURL("image/png"));
      };
      img.src = ev.target.result;
    };
    r.readAsDataURL(file);
  });
}
