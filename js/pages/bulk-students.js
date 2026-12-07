import { initPage, state, $, $$, esc, toast, optionsHTML } from "../core.js";
import { db, collection, getDocs, addDoc } from "../firebase.js";
import { readWorkbook, importTemplate, saveBuffer } from "../excel.js";
import { FIELDS, autoMap, detectHeaderRow, norm, buildStudent } from "../import-utils.js";

await initPage("bulk-students", "Bulk Import");
const STEPS = ["Upload file", "Match columns", "Review", "Import"];
const S = { step: 0, wb: null, fileName: "", sheet: "", rows: [], hdr: 0, map: {}, auto: new Set(), defaultClass: "", classFix: {}, cands: [], manual: {}, filter: "all", result: null };
const key = (s) => `${norm(s.name)}|${norm(s.class)}`;
let existing = new Set(); try { existing = new Set((await getDocs(collection(db, "students"))).docs.map((d) => key({ name: d.data().name, class: d.data().class }))); } catch (e) { console.warn(e); }
const col = (n) => { let s = ""; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
const headers = () => (S.rows[S.hdr] || []).map((h) => String(h ?? "").trim());

$("#dl-template").onclick = async (e) => { const b = e.currentTarget; b.disabled = true; try { saveBuffer(await importTemplate(state.classes), "Student-Import-Template.xlsx"); toast("Template downloaded"); } catch (err) { console.error(err); toast("Could not build the template. Check your internet connection.", "error"); } b.disabled = false; };

function render() {
  $("#bk-steps").className = "bk-steps";
  $("#bk-steps").innerHTML = STEPS.map((t, i) => `<div class="bs ${i < S.step ? "done" : i === S.step ? "on" : ""}"><em class="dot">${i < S.step ? '<i class="fas fa-check" style="font-size:.7rem"></i>' : i + 1}</em><span>${t}</span></div>`).join("");
  [stepUpload, stepMap, stepReview, stepImport][S.step]();
}

/* ---------- 1. Upload ---------- */
function stepUpload() {
  const has = !!S.wb, hd = headers();
  $("#bk-body").innerHTML = `<label class="bk-drop" id="drop"><input type="file" id="file" accept=".xlsx,.xls,.csv" hidden><div><div class="ic"><i class="fas fa-file-excel"></i></div><b>${has ? "Choose a different file" : "Choose your Excel file"}</b><span>or drag it here · .xlsx, .xls or .csv</span></div></label>
    ${has ? `<div class="file-chip"><i class="fas fa-file-circle-check big"></i><div class="grow"><b>${esc(S.fileName)}</b><small>${S.rows.length} rows found</small></div>
      <div class="field"><label>Sheet</label><select class="select" id="sheet">${optionsHTML(S.wb.sheets, S.sheet)}</select></div><div class="field"><label>Header is on row</label><input class="input" type="number" id="hdr" min="1" max="${Math.max(1, S.rows.length)}" value="${S.hdr + 1}"></div></div>
      <div class="prev"><table><tbody>${S.rows.slice(Math.max(0, S.hdr - 1), S.hdr + 7).map((r, i) => `<tr class="${S.hdr - Math.max(0, S.hdr - 1) === i ? "hd" : ""}"><td>${S.hdr - Math.max(0, S.hdr - 1) === i ? S.hdr + 1 : ""}</td>${r.slice(0, 10).map((c) => `<td>${esc(c instanceof Date ? c.toLocaleDateString() : c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <p class="hint" style="margin-top:.6rem">The blue row is treated as your column headings. Change “Header is on row” if it's wrong.</p>` : '<p class="hint" style="margin-top:1rem">New here? Download the Excel template (top right), fill it in, and upload it. Any Excel file with a heading row also works.</p>'}
    <div class="nav-row"><span></span><button class="btn btn-primary" id="go" ${has && S.rows.length > S.hdr + 1 && hd.some(Boolean) ? "" : "disabled"}>Next: match columns <i class="fas fa-arrow-right"></i></button></div>`;
  const drop = $("#drop"); ["dragover", "dragenter"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); })); ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove("over")));
  drop.addEventListener("drop", (e) => { e.preventDefault(); load(e.dataTransfer.files[0]); }); $("#file").onchange = (e) => load(e.target.files[0]);
  $("#sheet")?.addEventListener("change", (e) => { S.sheet = e.target.value; reset(); render(); }); $("#hdr")?.addEventListener("change", (e) => { S.hdr = Math.max(0, Math.min(S.rows.length - 1, (+e.target.value || 1) - 1)); remap(); render(); });
  $("#go").onclick = () => { S.step = 1; render(); };
}
async function load(file) {
  if (!file) return; if (!/\.(xlsx|xls|csv)$/i.test(file.name)) return toast("Please choose an Excel (.xlsx, .xls) or CSV file", "error");
  try { S.wb = await readWorkbook(file); S.fileName = file.name; S.sheet = S.wb.sheets[0]; reset(); render(); toast("File read"); } catch (e) { console.error(e); toast("Could not read that file. Check your internet connection and try again.", "error"); }
}
function reset() { S.rows = S.wb.rows(S.sheet); S.hdr = detectHeaderRow(S.rows); S.classFix = {}; S.manual = {}; remap(); }
function remap() { S.map = autoMap(headers()); S.auto = new Set(Object.keys(S.map)); }

/* ---------- 2. Map columns ---------- */
function stepMap() {
  const H = headers(), sample = (i) => { for (const r of S.rows.slice(S.hdr + 1, S.hdr + 40)) { const v = r[i]; if (v !== "" && v != null) return v instanceof Date ? v.toLocaleDateString() : String(v); } return ""; };
  $("#bk-body").innerHTML = `<h3 style="margin-bottom:.3rem">Match your columns to student details</h3><p class="hint" style="margin-bottom:1rem">We matched what we could. Check each one and change anything that is wrong.</p>
    <div class="mp">${FIELDS.map((f) => { const v = S.map[f.key], set = v !== undefined && v !== ""; return `<div class="mp-row ${set ? "set" : f.required ? "need" : ""}" data-row="${f.key}"><div class="mp-l"><b>${f.label}${f.required ? "<em>required</em>" : ""}${S.auto.has(f.key) && set ? '<span class="auto">Auto</span>' : ""}</b>${f.hint ? `<small>${f.hint}</small>` : ""}</div>
      <select class="select" data-map="${f.key}"><option value="">— not in my file —</option>${H.map((h, i) => `<option value="${i}" ${set && +v === i ? "selected" : ""}>${col(i)} · ${esc(h || "(blank)")}</option>`).join("")}</select><div class="mp-s">${set ? `Example: <b>${esc(sample(+v)) || "(empty)"}</b>` : ""}</div></div>`; }).join("")}</div>
    <div class="dc"><div class="field"><label>If a student has no class, use</label><select class="select" id="defc"><option value="">— nothing —</option>${optionsHTML(state.classes, S.defaultClass)}</select></div><span class="hint">Useful when the whole file is for one class and has no Class column.</span></div>
    <div class="warn-box" id="mp-warn"></div>
    <div class="nav-row"><button class="btn btn-ghost" id="back"><i class="fas fa-arrow-left"></i> Back</button><button class="btn btn-primary" id="go">Next: review students <i class="fas fa-arrow-right"></i></button></div>`;
  $("#bk-body").onchange = (e) => { const m = e.target.closest("[data-map]"); if (m) { if (m.value === "") delete S.map[m.dataset.map]; else S.map[m.dataset.map] = +m.value; S.auto.delete(m.dataset.map); stepMap(); } if (e.target.id === "defc") S.defaultClass = e.target.value; };
  $("#back").onclick = () => { S.step = 0; render(); };
  $("#go").onclick = () => {
    const nameOk = S.map.fullName !== undefined || S.map.surname !== undefined || S.map.firstName !== undefined, classOk = S.map.class !== undefined || S.defaultClass;
    const w = $("#mp-warn"); if (!nameOk || !classOk) { w.classList.add("on"); w.textContent = !nameOk ? "Please match the student's name: pick “Full name”, or Surname / First name." : "Please match the Class column, or choose a default class below."; return; }
    process(); S.step = 2; render();
  };
}

/* ---------- 3. Review ---------- */
function process() {
  const data = S.rows.slice(S.hdr + 1).map((r, i) => ({ r, n: S.hdr + 2 + i })).filter(({ r }) => r.some((c) => String(c ?? "").trim() !== ""));
  const seen = new Set();
  S.cands = data.map(({ r, n }) => {
    const c = { n, ...buildStudent(r, S.map, { classes: state.classes, defaultClass: S.defaultClass, classFix: S.classFix }) }, k = key(c);
    c.error = c.issues.some((x) => x[0] === "error"); c.dup = !c.error && (existing.has(k) || seen.has(k)); if (!c.error) seen.add(k); c.dupWhere = existing.has(k) ? "Already a student" : "Repeated in this file"; return c;
  });
}
const inc = (c) => !c.error && (S.manual[c.n] ?? !c.dup);
function stepReview() {
  const C = S.cands, ok = C.filter((c) => !c.error && !c.dup).length, bad = C.filter((c) => c.error).length, dup = C.filter((c) => c.dup).length, warn = C.filter((c) => !c.error && c.issues.length).length, go = C.filter(inc).length;
  const unk = [...new Map(C.filter((c) => c.issues.some((x) => x[1].startsWith("Unknown class"))).map((c) => [norm(c.classRaw), c.classRaw])).entries()];
  const shown = C.filter((c) => S.filter === "all" || (S.filter === "ok" && !c.error && !c.dup) || (S.filter === "bad" && (c.error || c.issues.length)) || (S.filter === "dup" && c.dup));
  $("#bk-body").innerHTML = `<div class="sumrow"><div class="sum"><small>Rows read</small><b>${C.length}</b></div><div class="sum ok"><small>Ready</small><b>${ok}</b></div><div class="sum warn"><small>Already exist</small><b>${dup}</b></div><div class="sum bad"><small>Need fixing</small><b>${bad}</b></div><div class="sum"><small>Will import</small><b>${go}</b></div></div>
    ${unk.length ? `<div class="fix"><h4><i class="fas fa-wand-magic-sparkles"></i> Some class names don't match your classes. Choose the right class for each:</h4>${unk.map(([k, raw]) => `<div class="row"><b>“${esc(raw)}”</b><select class="select" data-fix="${esc(k)}"><option value="">— skip these students —</option>${optionsHTML(state.classes)}</select></div>`).join("")}</div>` : ""}
    <div class="pills">${[["all", "All rows"], ["ok", "Ready"], ["bad", "Needs attention"], ["dup", "Already exist"]].map(([k, l]) => `<button class="pill${S.filter === k ? " on" : ""}" data-f="${k}">${l}</button>`).join("")}<span style="flex:1"></span><button class="btn btn-soft btn-sm" id="all-ok">Select all ready</button><button class="btn btn-ghost btn-sm" id="none">Clear</button></div>
    <div class="rv"><table><thead><tr><th></th><th>Row</th><th>Name</th><th>Class</th><th>Gender</th><th>Date of birth</th><th>Guardian</th><th>Phone</th><th>Notes</th></tr></thead><tbody>${shown.slice(0, 400).map((c) => `<tr class="${c.error ? "err" : c.dup ? "dup" : ""}"><td><input type="checkbox" data-n="${c.n}" ${inc(c) ? "checked" : ""} ${c.error ? "disabled" : ""}></td><td>${c.n}</td><td><b>${esc(c.name)}</b></td><td>${esc(c.class || c.classRaw)}</td><td>${esc(c.gender)}</td><td>${esc(c.dob)}</td><td>${esc(c.guardian)}</td><td>${esc(c.phone)}</td>
      <td class="iss">${c.issues.map(([t, m]) => `<span class="tag ${t === "error" ? "e" : "w"}">${esc(m)}</span>`).join("")}${c.dup ? `<span class="tag d">${c.dupWhere}</span>` : ""}${!c.error && !c.dup && !c.issues.length ? '<span class="tag g">OK</span>' : ""}</td></tr>`).join("") || '<tr><td colspan="9" style="text-align:center;padding:1.5rem;color:var(--muted)">Nothing to show here</td></tr>'}</tbody></table></div>
    ${shown.length > 400 ? `<p class="hint" style="margin-top:.5rem">Showing the first 400 of ${shown.length}. All selected rows are imported.</p>` : ""}
    <div class="nav-row"><button class="btn btn-ghost" id="back"><i class="fas fa-arrow-left"></i> Back</button><button class="btn btn-accent" id="go" ${go ? "" : "disabled"}><i class="fas fa-cloud-arrow-up"></i> Import ${go} student${go === 1 ? "" : "s"}</button></div>`;
  $("#bk-body").onchange = (e) => { const f = e.target.closest("[data-fix]"), n = e.target.closest("[data-n]"); if (f) { S.classFix[f.dataset.fix] = f.value; process(); stepReview(); } if (n) { S.manual[n.dataset.n] = n.checked; stepReview(); } };
  $("#bk-body").onclick = (e) => { const f = e.target.closest("[data-f]"); if (f) { S.filter = f.dataset.f; stepReview(); } };
  $("#all-ok").onclick = () => { S.cands.forEach((c) => { if (!c.error && !c.dup) S.manual[c.n] = true; }); stepReview(); };
  $("#none").onclick = () => { S.cands.forEach((c) => (S.manual[c.n] = false)); stepReview(); };
  $("#back").onclick = () => { S.step = 1; render(); };
  $("#go").onclick = () => { S.step = 3; render(); run(); };
}

/* ---------- 4. Import ---------- */
function stepImport() { $("#bk-body").innerHTML = `<div class="done-wrap"><h2>Registering students…</h2><p id="pmsg">Please keep this page open.</p><div class="prog"><i id="pbar"></i></div></div>`; }
async function run() {
  const list = S.cands.filter(inc); let ok = 0; const failed = [];
  for (let i = 0; i < list.length; i += 20) {
    await Promise.all(list.slice(i, i + 20).map(async (c) => { try { await addDoc(collection(db, "students"), { name: c.name, class: c.class, gender: c.gender, dob: c.dob, guardian: c.guardian, phone: c.phone, address: c.address, admissionNo: c.admissionNo, photo: null, createdAt: new Date(), source: "bulk-import" }); ok++; } catch (e) { console.error(e); failed.push(c); } }));
    $("#pbar").style.width = Math.round(((i + 20) / list.length) * 100) + "%"; $("#pmsg").textContent = `${Math.min(ok + failed.length, list.length)} of ${list.length} done`;
  }
  list.filter((c) => !failed.includes(c)).forEach((c) => existing.add(key(c)));
  const skipped = S.cands.length - list.length;
  $("#bk-body").innerHTML = `<div class="done-wrap"><div class="done-ic"><i class="fas fa-check"></i></div><h2>${ok} student${ok === 1 ? "" : "s"} registered!</h2><p>${failed.length ? `${failed.length} could not be saved. ` : ""}${skipped ? `${skipped} row${skipped === 1 ? " was" : "s were"} skipped (errors or duplicates). ` : ""}They now appear in your Students list and are ready for marks, receipts and report cards.</p>
    <div class="actions"><a class="btn btn-primary" href="students.html"><i class="fas fa-user-graduate"></i> View students</a><a class="btn btn-accent" href="student-list.html"><i class="fas fa-print"></i> Print student list</a><button class="btn btn-ghost" id="again"><i class="fas fa-rotate-left"></i> Import another file</button></div></div>`;
  $("#again").onclick = () => { Object.assign(S, { step: 0, wb: null, rows: [], map: {}, classFix: {}, manual: {}, cands: [], filter: "all" }); S.stepDone = 0; render(); };
  if (ok) toast(`${ok} students registered`);
}
render();
