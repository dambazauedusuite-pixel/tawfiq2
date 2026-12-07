import { initPage, $, $$, esc, toast, fillClassSelect, fillSessionTerm, calcGrade } from "../core.js";
import { db, collection, getDocs, addDoc, doc, updateDoc, deleteDoc, query, where } from "../firebase.js";

await initPage("marks", "Manage Marks");
fillClassSelect($("#marks-class"));
fillSessionTerm($("#marks-session"), $("#marks-term"));

const sel = () => ({ cls: $("#marks-class").value, sub: $("#marks-subject").value, session: $("#marks-session").value, term: $("#marks-term").value });
let SUBJECTS = [];

/* ---------- Progress ring (animated SVG) ---------- */
const ring = (pct, size = 120, sw = 10, ticks = true) => {
  const r = (size - sw) / 2 - (ticks ? 6 : 0), c = 2 * Math.PI * r, m = size / 2;
  return `<svg class="ring" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" style="--c:${c.toFixed(1)};--o:${(c * (1 - Math.min(100, pct) / 100)).toFixed(1)}" aria-hidden="true">
    ${ticks ? `<circle class="rg-ticks" cx="${m}" cy="${m}" r="${m - 2}" />` : ""}<circle class="rg-bg" cx="${m}" cy="${m}" r="${r}" stroke-width="${sw}"/>
    <circle class="rg-fg" cx="${m}" cy="${m}" r="${r}" stroke-width="${sw}" stroke-dasharray="${c.toFixed(1)}" transform="rotate(-90 ${m} ${m})"/></svg>`;
};
const tone = (pct) => (pct >= 100 ? "done" : pct >= 50 ? "mid" : "low");

/* ---------- Subjects ---------- */
async function loadSubjects() {
  const sub = $("#marks-subject"); sub.innerHTML = "<option>Loading…</option>";
  const snap = await getDocs(query(collection(db, "subjects"), where("className", "==", $("#marks-class").value)));
  SUBJECTS = [...new Set(snap.docs.map((d) => d.data().name))].sort();
  sub.innerHTML = SUBJECTS.length ? SUBJECTS.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("") : '<option value="">No subjects for this class</option>';
  $("#sheet").classList.add("hide");
  loadOverview();
}
$("#marks-class").onchange = loadSubjects;
["marks-session", "marks-term"].forEach((id) => $("#" + id).addEventListener("change", () => { $("#sheet").classList.add("hide"); loadOverview(); }));

const marksQuery = ({ cls, sub, session, term }) => query(collection(db, "marks"), where("class", "==", cls), where("subject", "==", sub), where("session", "==", session), where("term", "==", term));

/* ---------- Class-wide progress: who has not finished their marks ---------- */
let ovToken = 0, showAll = false, OV = null;
async function loadOverview() {
  const s = sel(), box = $("#overview"), token = ++ovToken;
  if (!SUBJECTS.length) { box.classList.add("hide"); return; }
  box.classList.remove("hide"); box.innerHTML = '<div class="prog-card loading"><div class="loader" style="margin:1rem auto"></div></div>';
  const [stds, marks] = await Promise.all([
    getDocs(query(collection(db, "students"), where("class", "==", s.cls))),
    getDocs(query(collection(db, "marks"), where("class", "==", s.cls), where("session", "==", s.session), where("term", "==", s.term))),
  ]);
  if (token !== ovToken) return;
  const students = stds.docs.map((d) => ({ id: d.id, name: d.data().name || "" })).sort((a, b) => a.name.localeCompare(b.name));
  const entered = new Set(marks.docs.map((d) => d.data().studentId + "|" + d.data().subject));
  OV = { students, bySub: SUBJECTS.map((n) => ({ name: n, done: students.filter((st) => entered.has(st.id + "|" + n)).length })), missing: students.map((st) => ({ ...st, subs: SUBJECTS.filter((n) => !entered.has(st.id + "|" + n)) })).filter((x) => x.subs.length), cls: s.cls, term: s.term, session: s.session };
  OV.total = students.length * SUBJECTS.length; OV.entered = OV.total - OV.missing.reduce((a, m) => a + m.subs.length, 0);
  renderOverview();
}

function renderOverview() {
  const box = $("#overview"), o = OV; if (!o) return;
  if (!o.students.length) { box.innerHTML = '<div class="prog-card low"><div class="prog-main"><span class="prog-tag"><i class="fas fa-user-slash"></i> No students</span><h3>There are no students in ' + esc(o.cls) + ' yet</h3><p>Add students first, then come back to enter their marks.</p></div></div>'; return; }
  const pct = o.total ? Math.floor((o.entered / o.total) * 100) : 0, st = tone(o.entered === o.total ? 100 : Math.min(pct, 99)), k = o.missing.length;
  const head = st === "done" ? ["fa-circle-check", "All done", "All marks are complete", `Every student has marks in all ${SUBJECTS.length} subject${SUBJECTS.length > 1 ? "s" : ""}. You can now print report cards.`]
    : o.entered === 0 ? ["fa-hourglass-start", "Not started", "No marks have been entered yet", `${o.students.length} students are waiting for marks in ${SUBJECTS.length} subject${SUBJECTS.length > 1 ? "s" : ""}. Choose a subject below to begin.`]
    : ["fa-triangle-exclamation", st === "low" ? "Needs attention" : "Almost there", `${k} student${k > 1 ? "s" : ""} still ${k > 1 ? "have" : "has"} missing marks`, `${o.entered.toLocaleString()} of ${o.total.toLocaleString()} scores entered. Report cards will be incomplete until the rest are filled in.`];
  const list = showAll ? o.missing : o.missing.slice(0, 5);
  box.innerHTML = `<div class="prog-card ${st}">
    <div class="prog-ring">${ring(pct, 150, 12)}<div class="prog-pct"><b>${pct}<small>%</small></b><span>complete</span></div></div>
    <div class="prog-main"><span class="prog-tag"><i class="fas ${head[0]}"></i> ${head[1]} · ${esc(o.cls)} · ${esc(o.term)}</span>
      <h3>${head[2]}</h3><p>${head[3]}</p>
      ${st === "done" ? '<a class="btn btn-primary btn-sm" href="reports.html"><i class="fas fa-file-lines"></i> Open report cards</a>' : ""}
      <div class="prog-subs">${o.bySub.map((b) => { const p = Math.floor((b.done / o.students.length) * 100); return `<button class="sub-chip ${tone(b.done === o.students.length ? 100 : Math.min(p, 99))}" data-sub="${esc(b.name)}" title="Open ${esc(b.name)} score sheet"><span class="mini">${ring(p, 38, 6, false)}</span><span class="sn">${esc(b.name)}</span><em>${b.done}/${o.students.length}</em></button>`; }).join("")}</div></div>
    ${k ? `<div class="prog-miss"><h4><i class="fas fa-user-clock"></i> Students with missing marks <b>${k}</b></h4>
      ${list.map((m) => `<div class="miss-row"><span class="av">${esc(m.name[0] || "?")}</span><div><b>${esc(m.name)}</b><div class="miss-subs">${m.subs.slice(0, 3).map((n) => `<button data-sub="${esc(n)}">${esc(n)}</button>`).join("")}${m.subs.length > 3 ? `<span class="more">+${m.subs.length - 3} more</span>` : ""}</div></div><em>${SUBJECTS.length - m.subs.length}/${SUBJECTS.length}</em></div>`).join("")}
      ${k > 5 ? `<button class="btn btn-ghost btn-sm" id="miss-toggle">${showAll ? "Show fewer" : `Show all ${k} students`}</button>` : ""}</div>` : ""}</div>`;
}
$("#overview").addEventListener("click", (e) => {
  if (e.target.closest("#miss-toggle")) { showAll = !showAll; return renderOverview(); }
  const b = e.target.closest("[data-sub]"); if (!b) return;
  $("#marks-subject").value = b.dataset.sub; loadSheet(); $("#sheet").scrollIntoView({ behavior: "smooth", block: "start" });
});

/* ---------- Score sheet ---------- */
async function loadSheet() {
  const s = sel(); if (!s.sub) return toast("Select a subject first", "error");
  const body = $("#marks-body"); $("#sheet").classList.remove("hide");
  body.innerHTML = '<tr><td colspan="5"><div class="loader" style="margin:1.5rem auto"></div></td></tr>';
  const [stds, marks] = await Promise.all([getDocs(query(collection(db, "students"), where("class", "==", s.cls))), getDocs(marksQuery(s))]);
  const map = {}; marks.forEach((d) => (map[d.data().studentId] = { ...d.data(), docId: d.id }));
  const list = stds.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.name.localeCompare(b.name));
  $("#sheet-title").textContent = `${s.sub} · ${s.cls}`;
  body.innerHTML = list.length ? list.map((st, i) => {
    const m = map[st.id], has = !!m, ca = has ? Number(m.ca ?? ((m.ca1 || 0) + (m.ca2 || 0))) || 0 : "", ex = has ? Number(m.exam) || 0 : "";
    return `<tr data-sid="${st.id}" data-docid="${m?.docId || ""}" data-name="${esc(st.name)}">
      <td data-label="#">${i + 1}</td><td data-label="Student"><b>${esc(st.name)}</b></td>
      <td data-label="CA (40)"><input class="input mk" type="number" inputmode="decimal" min="0" max="40" name="ca" value="${ca}" placeholder="–"></td>
      <td data-label="Exam (60)"><input class="input mk" type="number" inputmode="decimal" min="0" max="60" name="exam" value="${ex}" placeholder="–"></td>
      <td data-label="Total / Grade" class="num"></td></tr>`;
  }).join("") : '<tr><td colspan="5"><div class="empty"><i class="fas fa-user-graduate"></i>No students in this class</div></td></tr>';
  $$("#marks-body tr[data-sid]").forEach(paintRow); paintAlert();
}

const blank = (r) => r.querySelector("[name=ca]").value === "" && r.querySelector("[name=exam]").value === "";
function paintRow(r) {
  const cell = r.querySelector(".num"), empty = blank(r);
  r.classList.toggle("row-pending", empty);
  if (empty) { cell.innerHTML = '<span class="badge red pend"><i class="fas fa-clock"></i> Pending</span>'; return; }
  const t = (Number(r.querySelector("[name=ca]").value) || 0) + (Number(r.querySelector("[name=exam]").value) || 0);
  cell.innerHTML = `<b class="tot">${t}</b> <span class="badge gr">${calcGrade(t)}</span>`;
}

/* The beautiful alert above the table: ring + names of students who still need marks for this subject */
function paintAlert() {
  const rows = $$("#marks-body tr[data-sid]"), box = $("#sheet-alert"); if (!rows.length) { box.innerHTML = ""; return; }
  const pend = rows.filter(blank), n = rows.length, done = n - pend.length, pct = Math.floor((done / n) * 100), st = tone(pend.length ? Math.min(pct, 99) : 100), sub = $("#marks-subject").value;
  box.innerHTML = `<div class="sheet-alert ${st}"><div class="sa-ring">${ring(pct, 64, 7, false)}<b>${pct}%</b></div>
    <div class="sa-text"><strong>${pend.length ? `${pend.length} of ${n} student${n > 1 ? "s" : ""} still need${pend.length > 1 ? "" : "s"} ${esc(sub)} marks` : `All ${n} students have ${esc(sub)} marks`}</strong>
      <span>${pend.length ? "Tap a name to jump to their row. Remember to press Save when you finish." : "Nice work. Press Save to keep your changes."}</span>
      ${pend.length ? `<div class="sa-chips">${pend.slice(0, 10).map((r) => `<button data-go="${r.dataset.sid}">${esc(r.dataset.name)}</button>`).join("")}${pend.length > 10 ? `<span class="more">+${pend.length - 10} more</span>` : ""}</div>` : ""}</div></div>`;
}
$("#sheet-alert").addEventListener("click", (e) => { const b = e.target.closest("[data-go]"); if (!b) return; const r = $(`#marks-body tr[data-sid="${b.dataset.go}"]`); r.scrollIntoView({ behavior: "smooth", block: "center" }); r.querySelector("[name=ca]").focus(); });

$("#marks-body").addEventListener("input", (e) => {
  const inp = e.target.closest(".mk"); if (!inp) return;
  const max = Number(inp.max); if (Number(inp.value) > max) inp.value = max; if (Number(inp.value) < 0) inp.value = 0;
  paintRow(inp.closest("tr")); paintAlert();
});

$("#load-sheet").onclick = loadSheet;
$("#save-marks").onclick = async () => {
  const s = sel(), btn = $("#save-marks"); btn.disabled = true; let saved = 0;
  try {
    await Promise.all($$("#marks-body tr[data-sid]").map((r) => {
      if (blank(r)) { if (r.dataset.docid) { saved++; return deleteDoc(doc(db, "marks", r.dataset.docid)); } return null; }   // never write a fake 0 for a student who has no marks yet
      const ca = Number(r.querySelector("[name=ca]").value) || 0, exam = Number(r.querySelector("[name=exam]").value) || 0;
      const data = { studentId: r.dataset.sid, class: s.cls, subject: s.sub, ca, exam, total: ca + exam, session: s.session, term: s.term };
      saved++; return r.dataset.docid ? updateDoc(doc(db, "marks", r.dataset.docid), data) : addDoc(collection(db, "marks"), data);
    }));
    const pending = $$("#marks-body tr[data-sid]").filter(blank).length;
    toast(pending ? `Marks saved. ${pending} student${pending > 1 ? "s" : ""} still pending.` : "Marks saved. Everyone is complete!");
    await loadSheet(); loadOverview();
  } catch (err) { console.error(err); toast("Error saving marks", "error"); }
  btn.disabled = false;
};
$("#clear-marks").onclick = async () => {
  const s = sel();
  if (!confirm(`Delete ALL marks for ${s.sub} in ${s.cls} (${s.session} ${s.term})?`)) return;
  const snap = await getDocs(marksQuery(s));
  await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  toast("Marks cleared"); loadSheet(); loadOverview();
};
loadSubjects();
