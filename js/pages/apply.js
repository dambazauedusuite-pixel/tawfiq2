// Public application portal: step-by-step form, acknowledgement slip, status check. No sign-in.
import { db, doc, getDoc, setDoc, updateDoc } from "../firebase.js";
import { state, $, $$, esc, toast, fileToDataURL, qrDataURL, printHTML } from "../core.js";
import { ackSlipHTML, admissionLetterHTML } from "../templates.js";
import { APP_FORM_DEFAULT, APPLY_URL, APPLY_LINK, SCHOOL_DEFAULTS } from "../config.js";

const safe = (p) => p.catch(() => null);
const [cfgS, schS, pubS] = await Promise.all([safe(getDoc(doc(db, "application_config", "main"))), safe(getDoc(doc(db, "settings", "school"))), safe(getDoc(doc(db, "platform_config", "public")))]);
const cfg = cfgS?.exists() ? cfgS.data() : null;
if (schS?.exists()) state.school = { ...SCHOOL_DEFAULTS, ...Object.fromEntries(Object.entries(schS.data()).filter(([, v]) => v !== "")) };
const isOpen = !!cfg && cfg.enabled !== false && pubS?.data()?.applications !== false;
$("#ap-school").textContent = state.school.name; document.title = `Apply for Admission · ${state.school.name}`;
if (state.school.phone) $("#ap-contact").innerHTML = `Call <a href="tel:${esc(state.school.phone)}"><b>${esc(state.school.phone)}</b></a>.`;
$("#ap-title").textContent = cfg?.title || "Apply for admission";
$("#ap-intro").textContent = isOpen ? cfg.intro : "";
const stEl = $("#ap-state"); stEl.className = "ap-eyebrow" + (isOpen ? "" : " closed"); stEl.innerHTML = `<i class="fas fa-circle"></i> ${isOpen ? "Admissions are open" : "Admissions are closed"}`;

/* ---------- Tabs ---------- */
function tab(t) { $$(".ap-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === t)); $("#view-apply").classList.toggle("hide", t !== "apply"); $("#view-status").classList.toggle("hide", t !== "status"); }
$$(".ap-tabs button").forEach((b) => (b.onclick = () => { tab(b.dataset.tab); history.replaceState(null, "", b.dataset.tab === "status" ? "#status" : location.pathname); }));

/* ---------- The step-by-step form ---------- */
const steps = cfg ? cfg.steps.filter((s) => s.fields.length) : [];
const answers = {}; let cur = 0, submitted = null;
const typeOf = (f) => (f.type === "class" ? "select" : f.type);
const val = (f) => (answers[f.id] ?? "").toString().trim();

function fieldHTML(f) {
  const v = answers[f.id] ?? "", label = `<label for="${f.id}">${esc(f.label)}${f.required ? '<span class="req">*</span>' : ""}</label>`, wide = f.type === "textarea" || f.type === "photo" ? " full" : "";
  let inner;
  if (f.type === "textarea") inner = `<textarea class="input textarea" id="${f.id}" data-f="${f.id}" rows="3" placeholder="${esc(f.placeholder || "")}">${esc(v)}</textarea>`;
  else if (f.type === "select" || f.type === "class") { const opts = f.type === "class" ? cfg.classOptions || [] : f.options || []; inner = `<select class="select" id="${f.id}" data-f="${f.id}"><option value="">Select…</option>${opts.map((o) => `<option${o === v ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`; }
  else if (f.type === "photo") inner = `<label class="drop" id="drop-${f.id}"><input type="file" accept="image/*" data-photo="${f.id}" hidden>${v ? `<img src="${v}" alt="Preview">` : '<div><i class="fas fa-camera"></i><b>Tap to upload a photo</b><span>A clear, recent passport-style photo</span></div>'}</label>`;
  else inner = `<input class="input" id="${f.id}" data-f="${f.id}" type="${f.type}" value="${esc(v)}" placeholder="${esc(f.placeholder || "")}" ${f.type === "tel" ? 'inputmode="tel"' : ""} ${f.type === "date" ? `max="${new Date().toISOString().slice(0, 10)}"` : ""}>`;
  return `<div class="field${wide}">${f.type === "photo" ? `<label>${esc(f.label)}${f.required ? '<span class="req">*</span>' : ""}</label>` : label}${inner}<div class="err" id="err-${f.id}"></div></div>`;
}

function render() {
  const box = $("#view-apply");
  if (submitted) return renderDone();
  if (!isOpen) { box.innerHTML = `<div class="closed-box"><div class="ic"><i class="fas fa-door-closed"></i></div><h2>Admissions are closed</h2><p>${esc(cfg?.closedMessage || "Admissions are not open yet. Please check back soon.")}</p><button class="btn btn-primary" id="go-status"><i class="fas fa-magnifying-glass"></i> Check an existing application</button></div>`; $("#go-status").onclick = () => tab("status"); return; }
  const total = steps.length + 1, review = cur === steps.length;
  const stepper = `<div class="stepper">${[...steps.map((s) => s.title), "Review"].map((t, i) => `<div class="sp ${i < cur ? "done" : i === cur ? "on" : ""}"><em class="dot">${i < cur ? '<i class="fas fa-check" style="font-size:.7rem"></i>' : i + 1}</em><span>${esc(t)}</span></div>`).join("")}</div><div class="bar"><i style="width:${(cur / (total - 1 || 1)) * 100}%"></i></div>`;
  let body;
  if (!review) body = `<div class="step-h"><small>Step ${cur + 1} of ${total}</small><h2>${esc(steps[cur].title)}</h2></div><div class="fields">${steps[cur].fields.map(fieldHTML).join("")}</div>`;
  else body = reviewHTML();
  box.innerHTML = `${stepper}<div class="slide">${body}</div><div class="nav-row"><button class="btn btn-ghost" id="back" ${cur === 0 ? "disabled" : ""}><i class="fas fa-arrow-left"></i> Back</button><button class="btn ${review ? "btn-accent" : "btn-primary"}" id="next">${review ? '<i class="fas fa-paper-plane"></i> Submit application' : 'Next <i class="fas fa-arrow-right"></i>'}</button></div>`;
  $("#back").onclick = () => { if (cur) { cur--; render(); scrollTo({ top: 0, behavior: "smooth" }); } };
  $("#next").onclick = review ? submit : next;
}
function reviewHTML() {
  const get = (k) => { for (const s of steps) for (const f of s.fields) if (f.key === k) return val(f); return ""; };
  const photoF = steps.flatMap((s) => s.fields).find((f) => f.type === "photo");
  const groups = steps.map((s, i) => { const rows = s.fields.filter((f) => !["studentName", "className"].includes(f.key) && f.type !== "photo" && val(f)); return rows.length ? `<div class="rv-grp"><header>${esc(s.title)}<button data-edit="${i}">Edit</button></header><dl>${rows.map((f) => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.type === "date" ? new Date(val(f)).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : val(f))}</dd></div>`).join("")}</dl></div>` : ""; }).join("");
  setTimeout(() => $$("[data-edit]").forEach((b) => (b.onclick = () => { cur = +b.dataset.edit; render(); })));
  return `<div class="step-h"><small>Final step</small><h2>Review your application</h2></div><div class="rv-top">${photoF && answers[photoF.id] ? `<img src="${answers[photoF.id]}" alt="">` : ""}<div><h3>${esc(get("studentName"))}</h3><span>Applying for ${esc(get("className"))}</span></div></div>${groups}<label class="confirm"><input type="checkbox" id="confirm"> I confirm that the information given is correct and complete.</label><div class="err" id="err-confirm"></div>`;
}

document.addEventListener("input", (e) => { const t = e.target.closest("[data-f]"); if (t) { answers[t.dataset.f] = t.value; t.classList.remove("bad"); $("#err-" + t.dataset.f).textContent = ""; } });
document.addEventListener("change", async (e) => {
  const p = e.target.closest("[data-photo]"); if (!p || !p.files[0]) return;
  try { answers[p.dataset.photo] = await fileToDataURL(p.files[0], 360); render(); } catch { toast("Could not read that image", "error"); }
});

function validateStep() {
  let ok = true;
  steps[cur].fields.forEach((f) => {
    const v = val(f); let msg = "";
    if (f.required && !v) msg = f.type === "photo" ? "Please upload a photo." : "This field is required.";
    else if (v && f.type === "email" && !/^\S+@\S+\.\S+$/.test(v)) msg = "Enter a valid email address.";
    else if (v && f.type === "tel" && v.replace(/\D/g, "").length < 7) msg = "Enter a valid phone number.";
    if (msg) { ok = false; $("#err-" + f.id).textContent = msg; $("#" + f.id)?.classList.add("bad"); $("#drop-" + f.id)?.classList.add("bad"); }
  });
  if (!ok) $(".bad, .err:not(:empty)")?.scrollIntoView({ behavior: "smooth", block: "center" });
  return ok;
}
function next() { if (validateStep()) { cur++; render(); scrollTo({ top: 0, behavior: "smooth" }); } }

async function submit() {
  if (!$("#confirm").checked) { $("#err-confirm").textContent = "Please tick the box to confirm."; return; }
  const btn = $("#next"); btn.disabled = true; btn.innerHTML = '<span class="loader" style="width:18px;height:18px;border-width:2px"></span> Submitting…';
  const all = steps.flatMap((s) => s.fields.map((f) => ({ s, f }))), pick = (k) => val(all.find((x) => x.f.key === k)?.f || {});
  const rand = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => (b % 36).toString(36)).join("").toUpperCase();
  const photoF = all.find((x) => x.f.type === "photo")?.f;
  const app = { appNo: `APP-${new Date().getFullYear()}-${rand}`, status: "pending", submittedAt: new Date().toISOString(), studentName: pick("studentName"), className: pick("className"), photo: photoF ? answers[photoF.id] || "" : "",
    entries: all.filter(({ f }) => !["studentName", "className"].includes(f.key) && f.type !== "photo" && val(f)).map(({ s, f }) => ({ step: s.title, key: f.key || "", label: f.label, value: val(f), type: f.type })) };
  try { await setDoc(doc(db, "applications", app.appNo), app); submitted = app; render(); scrollTo({ top: 0, behavior: "smooth" }); }
  catch (err) { console.error(err); toast("Could not submit. Please check your connection and try again.", "error"); btn.disabled = false; btn.innerHTML = '<i class="fas fa-paper-plane"></i> Submit application'; }
}

/* ---------- Success ---------- */
async function slip(app) { printHTML(ackSlipHTML(app, { qr: await qrDataURL(`${APPLY_URL}?no=${encodeURIComponent(app.appNo)}`, 150), link: APPLY_LINK, requirements: cfg?.letter?.requirements || [] })); }
async function letter(app) { printHTML(admissionLetterHTML(app, { qr: await qrDataURL(app.admission?.verifyUrl || APPLY_URL, 150) })); }
function renderDone() {
  const a = submitted, first = (a.studentName || "").split(" ")[0];
  $("#view-apply").innerHTML = `<div class="ok-wrap"><div class="ok-check"><svg viewBox="0 0 60 60"><path d="M14 31 L26 43 L47 18"/></svg></div>
    <h2>Application received!</h2><p>Thank you. We have received the application for <b>${esc(a.studentName)}</b> to join <b>${esc(a.className)}</b>. Your application number is below. Keep it safe, because you will need it to check your result.</p>
    <div class="ok-no"><small>Your application number</small><b>${esc(a.appNo)}</b><button class="btn btn-soft btn-sm" id="copy"><i class="fas fa-copy"></i> Copy number</button></div>
    <div class="ok-actions"><button class="btn btn-accent" id="p-slip"><i class="fas fa-print"></i> Print acknowledgement slip</button><button class="btn btn-ghost" id="p-status"><i class="fas fa-magnifying-glass"></i> Check status</button><a class="btn btn-ghost" href="home.html">Back to home</a></div>
    <div class="ok-tip"><i class="fas fa-circle-info"></i><span>Print your slip now (A4). It has a QR code, all the details you entered, and what to do next. You can also reprint it later from the status page.</span></div></div>`;
  $("#copy").onclick = async (e) => { try { await navigator.clipboard.writeText(a.appNo); e.currentTarget.innerHTML = '<i class="fas fa-check"></i> Copied'; } catch { toast("Copy failed. Please write the number down.", "error"); } };
  $("#p-slip").onclick = () => slip(a);
  $("#p-status").onclick = () => { tab("status"); $("#status-no").value = a.appNo; check(a.appNo); };
}

/* ---------- Corrections requested by the school ---------- */
function defFor(label, key) { for (const st of cfg?.steps || []) for (const f of st.fields) if ((key && f.key === key) || f.label === label) return f; return null; }
function corrHTML(a) {
  const c = a.corrections, items = c.items || [];
  const rows = items.map((it, i) => {
    let cur = "", entry = null;
    if (it.ref === "n:studentName") cur = a.studentName; else if (it.ref === "c:className") cur = a.className; else if (it.ref === "p:photo") cur = a.photo; else { entry = (a.entries || [])[+it.ref.slice(2)]; cur = entry?.value || ""; }
    const def = entry ? defFor(entry.label, entry.key) : null, type = it.ref === "c:className" ? "class" : it.ref === "p:photo" ? "photo" : (def?.type || entry?.type || "text");
    let inner;
    if (type === "photo") inner = `<div style="display:flex;gap:.8rem;align-items:center">${cur ? `<img id="cx-img-${i}" src="${cur}" style="width:64px;height:78px;object-fit:cover;border-radius:8px">` : `<img id="cx-img-${i}" style="display:none;width:64px;height:78px;object-fit:cover;border-radius:8px">`}<input type="file" accept="image/*" data-cphoto="${i}"></div>`;
    else if (type === "select" || type === "class") { const opts = type === "class" ? cfg?.classOptions || [] : def?.options || []; inner = `<select class="select" data-cx="${i}"><option value="">Select…</option>${(opts.includes(cur) || !cur ? opts : [cur, ...opts]).map((o) => `<option${o === cur ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`; }
    else if (type === "textarea") inner = `<textarea class="input textarea" rows="3" data-cx="${i}">${esc(cur)}</textarea>`;
    else inner = `<input class="input" data-cx="${i}" type="${["date", "email", "tel", "number"].includes(type) ? type : "text"}" value="${esc(cur)}">`;
    return `<div class="field" style="margin-bottom:.8rem"><label>${esc(it.label)}</label>${it.note ? `<div style="color:#a0202a;font-size:.85rem;margin:.1rem 0 .3rem"><i class="fas fa-circle-exclamation"></i> ${esc(it.note)}</div>` : ""}${inner}</div>`;
  }).join("");
  return `<div class="st-note" style="border-color:#e0a21b;background:#fff8e8"><b><i class="fas fa-pen-to-square"></i> The school asks you to correct some information</b>${c.message ? `<p style="margin:.3rem 0">${esc(c.message)}</p>` : ""}<div style="margin-top:.8rem">${rows}</div><div class="err" id="cx-err"></div><button class="btn btn-accent" id="cx-send"><i class="fas fa-paper-plane"></i> Send corrections</button></div>`;
}
function wireCorr(a) {
  const photos = {};
  $$("[data-cphoto]").forEach((inp) => (inp.onchange = async () => { const f = inp.files[0]; if (!f) return; try { const d = await fileToDataURL(f, 360); photos[inp.dataset.cphoto] = d; const im = $("#cx-img-" + inp.dataset.cphoto); im.src = d; im.style.display = ""; } catch { toast("Could not read that image", "error"); } }));
  $("#cx-send").onclick = async () => {
    const items = a.corrections.items || [], entries = (a.entries || []).map((e) => ({ ...e })); let studentName = a.studentName, className = a.className, photo = a.photo || "";
    for (let i = 0; i < items.length; i++) {
      const it = items[i], el = $(`[data-cx="${i}"]`); let v;
      if (it.ref === "p:photo") { if (!photos[i]) { $("#cx-err").textContent = `Please upload a new: ${it.label}`; return; } photo = photos[i]; continue; }
      v = (el?.value || "").trim(); if (!v) { $("#cx-err").textContent = `Please fill: ${it.label}`; el?.focus(); return; }
      if (it.ref === "n:studentName") studentName = v; else if (it.ref === "c:className") className = v; else entries[+it.ref.slice(2)].value = v;
    }
    const btn = $("#cx-send"); btn.disabled = true; btn.innerHTML = "Sending…";
    try {
      await updateDoc(doc(db, "applications", a.appNo), { studentName, className, photo, entries, correctedAt: new Date().toISOString(), corrections: { ...a.corrections, open: false, resolvedAt: new Date().toISOString() } });
      toast("Thank you. Your corrections were sent to the school."); check(a.appNo);
    } catch (e) { console.error(e); toast("Could not send. Please try again.", "error"); btn.disabled = false; btn.innerHTML = '<i class="fas fa-paper-plane"></i> Send corrections'; }
  };
}

/* ---------- Status ---------- */
const LABEL = { pending: ["Pending review", "fa-hourglass-half"], admitted: ["Admitted", "fa-circle-check"], not_admitted: ["Not admitted", "fa-circle-xmark"] };
async function check(no) {
  no = (no || "").trim().toUpperCase(); const out = $("#status-out"); if (!no) return;
  out.innerHTML = '<div class="loader"></div>';
  try {
    const s = await getDoc(doc(db, "applications", no));
    if (!s.exists()) { out.innerHTML = `<div class="alert-bad"><i class="fas fa-circle-exclamation"></i><span>No application found with number <b>${esc(no)}</b>. Please check the number and try again.</span></div>`; return; }
    const a = s.data(), st = a.status || "pending", [lbl, ic] = LABEL[st] || LABEL.pending;
    const dec = st === "admitted" ? ["done", "Admitted", "Congratulations! Please print your admission letter below."] : st === "not_admitted" ? ["no-i", "Not admitted", "Unfortunately the application was not successful this time."] : ["", "Decision", "Not yet available"];
    const d = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : "");
    out.innerHTML = `<div class="st-card"><div class="st-top">${a.photo ? `<img src="${a.photo}" alt="">` : `<span class="ph">${esc((a.studentName || "?")[0])}</span>`}<div><h3>${esc(a.studentName)}</h3><small>Applying for ${esc(a.className)}</small><br><span class="no">${esc(a.appNo)}</span><br><span class="st-pill ${st}"><i class="fas ${ic}"></i> ${lbl}</span></div></div>
      <div class="tl"><div class="done"><em class="dot"><i class="fas fa-check"></i></em><p><b>Application submitted</b><span>${d(a.submittedAt)}</span></p></div>
        <div class="${st === "pending" ? "cur" : "done"}"><em class="dot"><i class="fas ${st === "pending" ? "fa-hourglass-half" : "fa-check"}"></i></em><p><b>Reviewed by the school</b><span>${st === "pending" ? "Your application is being reviewed" : d(a.reviewedAt) || "Completed"}</span></p></div>
        <div class="${dec[0]}"><em class="dot"><i class="fas ${st === "not_admitted" ? "fa-xmark" : "fa-check"}"></i></em><p><b>${dec[1]}</b><span>${dec[2]}</span></p></div></div>
      ${a.corrections?.open ? corrHTML(a) : ""}${a.adminComment ? `<div class="st-note"><b>Message from the school</b>${esc(a.adminComment)}</div>` : ""}
      <div class="st-act"><button class="btn btn-ghost" id="s-slip"><i class="fas fa-print"></i> Print acknowledgement slip</button>${st === "admitted" && a.admission ? '<button class="btn btn-accent" id="s-letter"><i class="fas fa-file-signature"></i> Print admission letter</button>' : ""}</div></div>`;
    $("#s-slip").onclick = () => slip(a); if (a.corrections?.open) wireCorr(a); $("#s-letter")?.addEventListener("click", () => letter(a));
  } catch (e) { console.error(e); out.innerHTML = '<div class="alert-bad"><i class="fas fa-triangle-exclamation"></i><span>Could not check right now. Please try again.</span></div>'; }
}
$("#status-form").addEventListener("submit", (e) => { e.preventDefault(); check($("#status-no").value); });

/* ---------- Start ---------- */
render();
const qNo = new URLSearchParams(location.search).get("no");
if (qNo) { tab("status"); $("#status-no").value = qNo; check(qNo); } else if (location.hash === "#status") tab("status");
