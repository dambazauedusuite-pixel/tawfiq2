import { initPage, state, $, $$, esc, toast, qrDataURL, printHTML, vid, randomId, registerVerification, optionsHTML, fileToDataURL, demoURL } from "../core.js";
import { db, collection, getDocs, addDoc, doc, getDoc, updateDoc, deleteDoc } from "../firebase.js";
import { ackSlipHTML, admissionLetterHTML, recordSheetHTML } from "../templates.js";
import { APPLY_URL, APPLY_LINK } from "../config.js";

const admin = await initPage("applications", "Applications");
const cfgSnap = await getDoc(doc(db, "application_config", "main")); const cfg = cfgSnap.exists() ? cfgSnap.data() : { letter: {} };
let all = [], tab = "all", cur = null, pick = "pending";
const LBL = { pending: ["Pending", "fa-hourglass-half"], admitted: ["Admitted", "fa-circle-check"], not_admitted: ["Not admitted", "fa-circle-xmark"] };
$("#ap-class").innerHTML = '<option value="All">All classes</option>' + optionsHTML(state.classes);
const dt = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—");

async function load() { all = (await getDocs(collection(db, "applications"))).docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.submittedAt || "").localeCompare(a.submittedAt || "")); render(); }
function render() {
  const n = (s) => all.filter((a) => s === "all" || (a.status || "pending") === s).length;
  $("#ap-stats").innerHTML = [["Total applicants", all.length, "fa-clipboard-list", ""], ["Pending", n("pending"), "fa-hourglass-half", "red"], ["Admitted", n("admitted"), "fa-circle-check", ""], ["Not admitted", n("not_admitted"), "fa-circle-xmark", "red"], ["Enrolled", all.filter((a) => a.enrolled).length, "fa-user-graduate", ""]].map(([l, v, i, c]) => `<div class="stat ${c}"><div class="ic"><i class="fas ${i}"></i></div><small>${l}</small><strong>${v}</strong></div>`).join("");
  $("#ap-tabs").innerHTML = [["all", "All"], ["pending", "Pending"], ["admitted", "Admitted"], ["not_admitted", "Not admitted"]].map(([k, l]) => `<button class="pill${tab === k ? " on" : ""}" data-tab="${k}">${l}<b>${n(k)}</b></button>`).join("");
  const q = $("#ap-search").value.toLowerCase(), cl = $("#ap-class").value;
  const rows = all.filter((a) => (tab === "all" || (a.status || "pending") === tab) && (cl === "All" || a.className === cl) && `${a.studentName} ${a.appNo}`.toLowerCase().includes(q));
  $("#ap-list").innerHTML = rows.length ? rows.map((a) => { const s = a.status || "pending"; return `<div class="apr" data-open="${a.id}"><div class="mini-avatar">${a.photo ? `<img src="${a.photo}" alt="">` : esc((a.studentName || "?")[0])}</div><div><b>${esc(a.studentName)}</b><small>${esc(a.className)} · <span class="no">${esc(a.appNo)}</span></small></div><div><span class="sb ${s}"><i class="fas ${LBL[s][1]}"></i> ${LBL[s][0]}</span>${a.enrolled ? ' <span class="badge ok">Enrolled</span>' : ""}${a.adminComment ? ' <i class="fas fa-comment" style="color:var(--blue)" title="Has comment"></i>' : ""}</div><small>${dt(a.submittedAt)}</small></div>`; }).join("")
    : `<div class="empty"><i class="fas fa-clipboard-list"></i><b>No applications here yet</b><span>${all.length ? "Try another filter." : `Share your link: <b>${esc(APPLY_LINK)}</b>`}</span></div>`;
}
$("#ap-tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) { tab = b.dataset.tab; render(); } });
$("#ap-search").oninput = render; $("#ap-class").onchange = render;
$("#ap-list").addEventListener("click", (e) => { const r = e.target.closest("[data-open]"); if (r) openApp(r.dataset.open); });

/* ---------- Detail ---------- */
function openApp(id) {
  cur = all.find((a) => a.id === id); if (!cur) return; pick = cur.status || "pending";
  const groups = {}; (cur.entries || []).forEach((e) => (groups[e.step] ||= []).push(e));
  const fv = (e) => (e.type === "date" && e.value ? new Date(e.value).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : e.value);
  $("#ap-body").innerHTML = `<div class="apm"><div>
      <div class="apm-id">${cur.photo ? `<img src="${cur.photo}" alt="">` : `<span class="ph">${esc((cur.studentName || "?")[0])}</span>`}<div><h3>${esc(cur.studentName)}</h3><p>Applying for <b>${esc(cur.className)}</b></p><span class="no">${esc(cur.appNo)}</span><p class="hint">Submitted ${dt(cur.submittedAt)}${cur.admission ? ` · Admission No. <b>${esc(cur.admission.admissionNo)}</b>` : ""}</p></div></div>
      ${Object.entries(groups).map(([s, items]) => `<div class="apm-grp"><h4>${esc(s)}</h4>${items.map((e) => `<div><dt>${esc(e.label)}</dt><dd>${esc(fv(e))}</dd></div>`).join("")}</div>`).join("")}</div>
    <div class="apm-act"><div class="card" style="padding:1rem"><span class="label">Decision</span><div class="seg" style="margin:.5rem 0 .8rem">${Object.entries(LBL).map(([k, [l, i]]) => `<button class="${k}${pick === k ? " on" : ""}" data-pick="${k}"><i class="fas ${i}"></i>${l}</button>`).join("")}</div>
      <div class="field"><label>Comment for the applicant (optional)</label><textarea class="textarea input" id="ap-comment" rows="3" placeholder="Shown on the applicant's status page">${esc(cur.adminComment || "")}</textarea></div>
      <button class="btn btn-primary btn-block" id="ap-save" style="margin-top:.8rem"><i class="fas fa-floppy-disk"></i> Save decision</button></div>
      ${corrBannerHTML()}<div class="acts"><button class="btn btn-soft" id="a-edit"><i class="fas fa-pen"></i> Edit applicant information</button><button class="btn btn-soft" id="a-corr"><i class="fas fa-paper-plane"></i> Request corrections from applicant</button><button class="btn btn-ghost" id="a-slip"><i class="fas fa-print"></i> Print acknowledgement slip</button>
        ${(cur.status === "admitted" && cur.admission) ? '<button class="btn btn-ghost" id="a-letter"><i class="fas fa-file-signature"></i> Print admission letter</button>' : ""}
        <button class="btn btn-ghost" id="a-sheet"><i class="fas fa-table-list"></i> Print record sheet (A4 landscape)</button>
        ${cur.status === "admitted" ? (cur.enrolled ? `<div class="enr"><i class="fas fa-circle-check"></i><span>Enrolled as a student · <a href="verify-student.html?id=${esc(cur.studentId)}"><b>View record</b></a></span></div>` : '<button class="btn btn-accent" id="a-enrol"><i class="fas fa-user-plus"></i> Move to students (enrol)</button>') : ""}
        <button class="btn btn-danger-soft" id="a-del"><i class="fas fa-trash"></i> Delete application</button></div></div></div>`;
  $("#ap-modal").classList.add("active");
}
$("#ap-body").addEventListener("click", (e) => {
  const p = e.target.closest("[data-pick]"); if (p) { pick = p.dataset.pick; $$("[data-pick]").forEach((b) => b.classList.toggle("on", b === p)); return; }
  const id = e.target.closest("button")?.id; if (!id) return;
  ({ "ap-save": save, "a-edit": editInfo, "a-corr": askCorr, "a-slip": slip, "a-letter": letter, "a-sheet": sheet, "a-enrol": enrol, "a-del": del })[id]?.();
});

const refOf = () => doc(db, "applications", cur.id);
async function save() {
  const btn = $("#ap-save"); btn.disabled = true;
  try {
    const patch = { status: pick, adminComment: $("#ap-comment").value.trim(), reviewedAt: new Date().toISOString(), reviewedBy: state.user?.email || "" };
    if (pick === "admitted" && !cur.admission) patch.admission = await buildAdmission();
    await updateDoc(refOf(), patch); Object.assign(cur, patch); toast(pick === "admitted" ? "Applicant admitted. The admission letter is ready." : "Decision saved");
    render(); openApp(cur.id);
  } catch (e) { console.error(e); toast("Could not save the decision", "error"); btn.disabled = false; }
}
async function buildAdmission() {
  const yr = new Date().getFullYear(), seq = Math.max(0, ...all.map((a) => parseInt((a.admission?.admissionNo || "").split("/").pop()) || 0)) + 1;
  const L = cfg.letter || {}, session = L.session || state.activeSession || "", no = `DA/${yr}/${String(seq).padStart(3, "0")}`;
  const verifyUrl = await registerVerification(vid("AD", cur.appNo), { type: "Admission Letter", studentName: cur.studentName, class: cur.className, session });
  return { admissionNo: no, session, resumption: L.resumption || "", requirements: L.requirements || [], feeNote: L.feeNote || "", notes: L.notes || "", principalName: state.school.principal || "", signature: state.school.signature || "", admittedAt: new Date().toISOString(), verifyUrl };
}
async function slip() { printHTML(ackSlipHTML(cur, { qr: await qrDataURL(`${APPLY_URL}?no=${encodeURIComponent(cur.appNo)}`, 150), link: APPLY_LINK, requirements: cfg.letter?.requirements || [] })); }
async function letter() { printHTML(admissionLetterHTML(cur, { qr: await qrDataURL(cur.admission.verifyUrl, 150) })); }
async function sheet() {
  if (cur.enrolled) return (location.href = demoURL(`verify-student.html?id=${cur.studentId}&sheet=1`));
  const g = (k) => cur.entries?.find((e) => e.key === k)?.value || "", code = randomId("RS");
  const url = await registerVerification(code, { type: "Student Record Sheet", studentName: cur.studentName, class: cur.className });
  const rec = { student: { name: cur.studentName, class: cur.className, photo: cur.photo, dob: g("dob"), gender: g("gender"), guardian: g("guardianName"), phone: g("guardianPhone"), address: g("address"), idCode: cur.appNo, enrolled: "" }, terms: [], payments: [], totalPaid: 0, overall: { average: 0 } };
  printHTML(recordSheetHTML(rec, { code, qr: await qrDataURL(url, 140), admissionNo: cur.admission?.admissionNo || "", extra: (cur.entries || []).filter((e) => !["gender", "dob", "guardianName", "guardianPhone", "address"].includes(e.key)) }), { landscape: true });
}
async function enrol() {
  if (!confirm(`Move ${cur.studentName} to the students list in ${cur.className}?`)) return;
  const g = (k) => cur.entries?.find((e) => e.key === k)?.value || "";
  try {
    const s = await addDoc(collection(db, "students"), { name: cur.studentName, class: cur.className, gender: g("gender"), dob: g("dob"), guardian: g("guardianName"), phone: g("guardianPhone"), address: g("address"), photo: cur.photo || null, createdAt: new Date(), applicationNo: cur.appNo, admissionNo: cur.admission?.admissionNo || "" });
    const patch = { enrolled: true, studentId: s.id, enrolledAt: new Date().toISOString() }; await updateDoc(refOf(), patch); Object.assign(cur, patch);
    toast("Enrolled as a student"); render(); openApp(cur.id);
  } catch (e) { console.error(e); toast("Could not enrol the student", "error"); }
}
async function del() { if (!confirm("Delete this application permanently?")) return; await deleteDoc(refOf()); toast("Application deleted"); $("#ap-modal").classList.remove("active"); load(); }
load();


/* ---------- Corrections banner ---------- */
function corrBannerHTML() {
  const c = cur.corrections; if (!c) return "";
  const when = (iso) => (iso ? new Date(iso).toLocaleString() : "");
  if (c.open) return `<div class="enr" style="background:#fff7e6;border-color:#f0c36d;color:#7a5200"><i class="fas fa-hourglass-half"></i><span><b>Waiting for applicant to correct ${(c.items || []).length} item(s)</b> · sent ${when(c.requestedAt)}</span></div>`;
  return `<div class="enr"><i class="fas fa-circle-check"></i><span><b>Applicant submitted corrections</b> · ${when(c.resolvedAt)}</span></div>`;
}

/* ---------- Field helpers ---------- */
const fvRaw = (e) => e.value || "";
function inputFor(f, id, v) {
  if (f.type === "textarea") return `<textarea class="input textarea" id="${id}" rows="2">${esc(v)}</textarea>`;
  if (f.type === "select" || f.type === "class") {
    const opts = f.type === "class" ? (cfg.classOptions || state.classes.map((c) => c.name || c)) : (f.options || []);
    const list = opts.includes(v) || !v ? opts : [v, ...opts];
    return `<select class="select" id="${id}"><option value="">Select…</option>${list.map((o) => `<option${o === v ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
  }
  return `<input class="input" id="${id}" type="${f.type === "date" || f.type === "email" || f.type === "tel" || f.type === "number" ? f.type : "text"}" value="${esc(v)}">`;
}
// find a field definition from the form config for a given entry (to know options)
function defOf(e) { for (const st of cfg.steps || []) for (const f of st.fields) if ((e.key && f.key === e.key) || f.label === e.label) return f; return { type: e.type || "text" }; }
function allFields() {
  return [{ ref: "n:studentName", label: "Student's full name", type: "text", value: cur.studentName || "" },
    { ref: "c:className", label: "Class applying for", type: "class", value: cur.className || "" },
    { ref: "p:photo", label: "Passport photo", type: "photo", value: cur.photo || "" },
    ...(cur.entries || []).map((e, i) => ({ ref: "e:" + i, label: e.label, type: defOf(e).type === "class" ? "class" : e.type || defOf(e).type, def: defOf(e), value: fvRaw(e), step: e.step }))];
}

/* ---------- Staff edits applicant information ---------- */
function editInfo() {
  const fs = allFields();
  $("#ap-body").innerHTML = `<div style="padding:1rem 1.2rem"><h3 style="margin:0 0 .3rem">Edit applicant information</h3><p class="hint">Correct any detail. ${esc(cur.appNo)}</p>
    <div class="fields" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:.8rem;margin:1rem 0">${fs.map((f, i) => f.type === "photo"
      ? `<div class="field" style="grid-column:1/-1"><label>${esc(f.label)}</label><div style="display:flex;gap:.8rem;align-items:center"><img id="ed-ph" src="${f.value || ""}" style="width:70px;height:84px;object-fit:cover;border-radius:8px;${f.value ? "" : "display:none"}"><input type="file" accept="image/*" id="ed-photo"></div></div>`
      : `<div class="field"><label>${esc(f.label)}</label>${inputFor(f.def || f, "ed-" + i, f.value)}</div>`).join("")}</div>
    <div style="display:flex;gap:.6rem;justify-content:flex-end"><button class="btn btn-ghost" id="ed-cancel">Cancel</button><button class="btn btn-primary" id="ed-save"><i class="fas fa-floppy-disk"></i> Save changes</button></div></div>`;
  let newPhoto = null;
  $("#ed-photo").onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { newPhoto = await fileToDataURL(f, 360); $("#ed-ph").src = newPhoto; $("#ed-ph").style.display = ""; } catch { toast("Could not read that image", "error"); } };
  $("#ed-cancel").onclick = () => openApp(cur.id);
  $("#ed-save").onclick = async () => {
    const btn = $("#ed-save"); btn.disabled = true;
    try {
      const entries = (cur.entries || []).map((e) => ({ ...e }));
      let studentName = cur.studentName, className = cur.className;
      fs.forEach((f, i) => {
        const v = ($("#ed-" + i)?.value ?? "").trim();
        if (f.ref === "n:studentName") studentName = v || cur.studentName;
        else if (f.ref === "c:className") className = v || cur.className;
        else if (f.ref.startsWith("e:")) entries[+f.ref.slice(2)].value = v;
      });
      const patch = { studentName, className, entries, photo: newPhoto || cur.photo || "", editedAt: new Date().toISOString(), editedBy: state.user?.email || "" };
      await updateDoc(refOf(), patch); Object.assign(cur, patch); toast("Applicant information updated"); render(); openApp(cur.id);
    } catch (e) { console.error(e); toast("Could not save changes", "error"); btn.disabled = false; }
  };
}

/* ---------- Staff asks the applicant to correct fields ---------- */
function askCorr() {
  const fs = allFields(), old = cur.corrections?.open ? cur.corrections.items || [] : [];
  $("#ap-body").innerHTML = `<div style="padding:1rem 1.2rem"><h3 style="margin:0 0 .3rem">Request corrections</h3><p class="hint">Tick the items the applicant must fix. When they open the status page with their application number, they will see these items, fill the correct information and send it back.</p>
    <div style="margin:1rem 0;display:grid;gap:.5rem">${fs.map((f, i) => { const o = old.find((x) => x.ref === f.ref); return `<div style="border:1px solid var(--line,#e5e0d6);border-radius:10px;padding:.6rem .8rem"><label style="display:flex;gap:.6rem;align-items:center;font-weight:600"><input type="checkbox" data-c="${i}"${o ? " checked" : ""}> ${esc(f.label)} <small style="font-weight:400;color:#777;margin-left:auto;max-width:45%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${f.type === "photo" ? "" : esc(f.value)}</small></label><input class="input" data-n="${i}" placeholder="What is wrong? (optional note)" value="${esc(o?.note || "")}" style="margin-top:.4rem"></div>`; }).join("")}</div>
    <div class="field"><label>General message to the applicant (optional)</label><textarea class="textarea input" id="cr-msg" rows="2">${esc(cur.corrections?.open ? cur.corrections.message || "" : "")}</textarea></div>
    <div style="display:flex;gap:.6rem;justify-content:flex-end;margin-top:1rem">${cur.corrections?.open ? '<button class="btn btn-danger-soft" id="cr-cancelreq">Cancel request</button>' : ""}<button class="btn btn-ghost" id="cr-cancel">Back</button><button class="btn btn-primary" id="cr-send"><i class="fas fa-paper-plane"></i> Send to applicant</button></div></div>`;
  $("#cr-cancel").onclick = () => openApp(cur.id);
  if ($("#cr-cancelreq")) $("#cr-cancelreq").onclick = async () => { try { const c = { ...cur.corrections, open: false, cancelled: true, resolvedAt: new Date().toISOString() }; await updateDoc(refOf(), { corrections: c }); cur.corrections = c; toast("Request cancelled"); openApp(cur.id); } catch (e) { toast("Could not cancel", "error"); } };
  $("#cr-send").onclick = async () => {
    const items = fs.filter((f, i) => $(`[data-c="${i}"]`).checked).map((f, i0) => { const i = fs.indexOf(f); return { ref: f.ref, label: f.label, type: f.type, note: ($(`[data-n="${i}"]`).value || "").trim() }; });
    if (!items.length) return toast("Tick at least one item to correct", "error");
    const btn = $("#cr-send"); btn.disabled = true;
    try {
      const corrections = { open: true, items, message: ($("#cr-msg").value || "").trim(), requestedAt: new Date().toISOString(), requestedBy: state.user?.email || "" };
      await updateDoc(refOf(), { corrections }); cur.corrections = corrections;
      toast("Sent. The applicant will see it on the status page."); render(); openApp(cur.id);
    } catch (e) { console.error(e); toast("Could not send the request", "error"); btn.disabled = false; }
  };
}
