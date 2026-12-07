import { initPage, state, $, $$, esc, money, ordinal, calcGrade, tierOf, toast, fillClassSelect, fileToDataURL, qrDataURL, printHTML, mountPreview, vid, randomId, registerVerification } from "../core.js";
import { db, collection, getDocs, doc, updateDoc, query, where } from "../firebase.js";
import { reportCardHTML, transcriptHTML, recordSheetHTML } from "../templates.js";
import { DEFAULT_TERMS } from "../config.js";

await initPage("verify-student", "Verify Student");
fillClassSelect($("#ed-class"));

let students = (await getDocs(collection(db, "students"))).docs.map((d) => ({ id: d.id, ...d.data() }));
let cur = null;

const idCode = (id) => "DA-" + id.slice(0, 6).toUpperCase();
const dateOf = (v) => v?.toDate?.() || (v?.seconds ? new Date(v.seconds * 1000) : v ? new Date(v) : null);
const fmt = (d) => d && !isNaN(d) ? d.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : "";
const initial = (s) => esc((s.name || "?")[0].toUpperCase());

/* ---------- Search ---------- */
const norm = (t) => t.toLowerCase().replace(/\s+/g, " ").trim();
function search() {
  const q = norm($("#q").value), box = $("#results");
  if (!q) { box.classList.add("hide"); return; }
  const hits = students.filter((s) => norm(s.name).includes(q)).sort((a, b) => (norm(b.name).startsWith(q) - norm(a.name).startsWith(q)) || a.name.localeCompare(b.name)).slice(0, 8);
  box.classList.remove("hide");
  box.innerHTML = hits.length ? hits.map((s) => `<button class="vs-item" data-id="${s.id}"><div class="mini-avatar">${s.photo ? `<img src="${s.photo}" alt="">` : initial(s)}</div><div><b>${esc(s.name)}</b><small>${esc(idCode(s.id))}</small></div><span class="badge">${esc(s.class)}</span></button>`).join("")
    : '<div class="empty" style="padding:1rem"><i class="fas fa-user-slash"></i>No student found with that name. Not verified.</div>';
}
$("#q").addEventListener("input", search);
$("#q").addEventListener("keydown", (e) => { if (e.key === "Enter") $(".vs-item")?.click(); });
$("#results").addEventListener("click", (e) => { const b = e.target.closest("[data-id]"); if (b) { $("#results").classList.add("hide"); $("#q").value = students.find((s) => s.id === b.dataset.id).name; openStudent(b.dataset.id); } });

/* ---------- Load a student's whole record ---------- */
const termIdx = (t) => { const i = DEFAULT_TERMS.indexOf(t); return i < 0 ? 9 : i; };
async function openStudent(id) {
  const s = students.find((x) => x.id === id); if (!s) return;
  $("#vs-empty").classList.add("hide"); const P = $("#profile"); P.classList.remove("hide"); P.innerHTML = '<div class="card"><div class="loader"></div></div>';
  const [mk, r1, r2] = await Promise.all([
    getDocs(query(collection(db, "marks"), where("studentId", "==", id))),
    getDocs(query(collection(db, "receipts"), where("studentId", "==", id))),
    getDocs(query(collection(db, "receipts"), where("student", "==", s.name))),
  ]);
  const pay = new Map(); [...r1.docs, ...r2.docs].forEach((d) => pay.set(d.id, d.data()));
  const payments = [...pay.values()].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const groups = {};
  mk.docs.forEach((d) => { const m = d.data(), k = `${m.session}|${m.term}|${m.class}`; (groups[k] ||= { session: m.session, term: m.term, className: m.class, marks: [] }).marks.push(m); });
  const terms = await Promise.all(Object.values(groups).map(async (g) => {
    const peers = (await getDocs(query(collection(db, "marks"), where("class", "==", g.className), where("session", "==", g.session), where("term", "==", g.term)))).docs.map((d) => d.data());
    const per = {}; peers.forEach((m) => (per[m.studentId] ||= []).push(m.total || 0));
    const avgs = Object.values(per).map((a) => a.reduce((x, y) => x + y, 0) / a.length);
    const marks = g.marks.sort((a, b) => a.subject.localeCompare(b.subject));
    const totalScore = marks.reduce((a, m) => a + (m.total || 0), 0), average = Math.round((totalScore / marks.length) * 10) / 10;
    return { ...g, marks, totalScore, average, tier: tierOf(average), classSize: avgs.length, position: avgs.filter((a) => a > totalScore / marks.length + 1e-9).length + 1 };
  }));
  terms.sort((a, b) => a.session.localeCompare(b.session) || termIdx(a.term) - termIdx(b.term));
  const overall = { average: terms.length ? Math.round((terms.reduce((a, t) => a + t.average, 0) / terms.length) * 10) / 10 : 0 };
  let app = null; try { app = (await getDocs(query(collection(db, "applications"), where("studentId", "==", id)))).docs[0]?.data() || null; } catch (e) { /* applications may be unavailable */ }
  const en = fmt(dateOf(s.createdAt));
  cur = { student: { ...s, idCode: idCode(s.id), enrolled: en }, terms, payments, totalPaid: payments.reduce((a, p) => a + (Number(p.amount) || 0), 0), overall, code: null, url: null, app };
  render();
}

/* ---------- Profile view ---------- */
function render() {
  const { student: s, terms, payments, totalPaid, overall } = cur, last = terms[terms.length - 1];
  const fact = (k, v) => (v ? `<div><small>${k}</small><span>${esc(v)}</span></div>` : "");
  const lbl = (t) => `${t.session.slice(2, 4)}/${t.session.slice(-2)} T${termIdx(t.term) + 1 > 3 ? "" : termIdx(t.term) + 1}`;
  const sorted = last ? [...last.marks].sort((a, b) => b.total - a.total) : [];
  $("#profile").innerHTML = `
  <div class="card pf">
    <div class="pf-photo">${s.photo ? `<img src="${s.photo}" alt="">` : initial(s)}</div>
    <div class="pf-main">
      <div class="pf-top"><span class="pf-ok"><i class="fas fa-circle-check"></i> Verified student of ${esc(state.school.name)}</span><span class="badge">${esc(s.class)}</span></div>
      <h2>${esc(s.name)}</h2><p class="pf-id">Student ID <b>${esc(s.idCode)}</b></p>
      <div class="pf-facts">${fact("Date enrolled", s.enrolled)}${fact("Gender", s.gender)}${fact("Date of birth", s.dob && fmt(new Date(s.dob)))}${fact("Parent / guardian", s.guardian)}${fact("Guardian phone", s.phone)}${fact("Address", s.address)}</div>
    </div>
    <div class="pf-actions"><button class="btn btn-primary" id="btn-print"><i class="fas fa-print"></i> Print transcript</button><button class="btn btn-soft" id="btn-prev"><i class="fas fa-eye"></i> Preview A4</button><button class="btn btn-ghost" id="btn-sheet"><i class="fas fa-table-list"></i> Record sheet (A4 landscape)</button><button class="btn btn-ghost" id="btn-edit"><i class="fas fa-pen"></i> Edit details</button></div>
  </div>
  <div class="stats">
    <div class="stat"><div class="ic"><i class="fas fa-chart-line"></i></div><small>Overall average</small><strong>${overall.average || "—"}</strong></div>
    <div class="stat red"><div class="ic"><i class="fas fa-calendar-check"></i></div><small>Terms on record</small><strong>${terms.length}</strong></div>
    <div class="stat"><div class="ic"><i class="fas fa-ranking-star"></i></div><small>Latest position</small><strong>${last ? ordinal(last.position) : "—"}</strong></div>
    <div class="stat red"><div class="ic"><i class="fas fa-naira-sign"></i></div><small>Total fees paid</small><strong>${money(totalPaid)}</strong></div>
  </div>
  <div class="tabs" role="tablist"><button class="tab on" data-tab="ov">Overview</button><button class="tab" data-tab="ac">Academic records</button><button class="tab" data-tab="pay">Payments</button></div>
  <div class="panel on" id="p-ov">${terms.length ? `<div class="two">
    <div class="card"><h3><i class="fas fa-chart-simple"></i> Performance by term</h3>
      <div class="trend">${terms.map((t) => `<div class="col"><b>${t.average}</b><div class="bar2" data-h="${t.average}"></div></div>`).join("")}</div>
      <div class="trend-l">${terms.map((t) => `<span>${esc(t.session)}<br>${esc(t.term)}</span>`).join("")}</div></div>
    <div class="card"><h3><i class="fas fa-bullseye"></i> Latest term · ${esc(last.term)}</h3>
      <p class="hint" style="margin-bottom:.7rem">${esc(last.session)} · ${esc(last.className)} · ${esc(last.tier)}</p>
      <ul class="mini-list">${sorted.slice(0, 2).map((m) => `<li class="up"><span>${esc(m.subject)}</span><b>${m.total}</b></li>`).join("")}${sorted.length > 3 ? sorted.slice(-2).map((m) => `<li class="down"><span>${esc(m.subject)}</span><b>${m.total}</b></li>`).join("") : ""}</ul>
      <p class="hint" style="margin-top:.7rem"><i class="fas fa-circle" style="color:var(--ok);font-size:.5rem"></i> strongest subjects &nbsp; <i class="fas fa-circle" style="color:var(--red);font-size:.5rem"></i> needs attention</p></div></div>`
    : '<div class="card empty"><i class="fas fa-file-circle-question"></i>No marks have been recorded for this student yet.</div>'}</div>
  <div class="panel" id="p-ac">${terms.length ? [...terms].reverse().map((t, i) => `<details class="term"${i === 0 ? " open" : ""}><summary><b>${esc(t.session)} · ${esc(t.term)}</b><span class="badge">${esc(t.className)}</span><span class="grow"></span><span>Average <b>${t.average}</b></span><span>Position <b>${ordinal(t.position)}</b> of ${t.classSize}</span><span class="badge ${t.average >= 50 ? "ok" : "red"}">${esc(t.tier)}</span></summary>
    <div class="term-body"><div class="table-wrap"><table class="tbl"><thead><tr><th>Subject</th><th class="num">CA</th><th class="num">Exam</th><th class="num">Total</th><th class="num">Grade</th></tr></thead><tbody>${t.marks.map((m) => `<tr><td>${esc(m.subject)}</td><td class="num">${m.ca || 0}</td><td class="num">${m.exam || 0}</td><td class="num"><b>${m.total}</b></td><td class="num"><span class="badge ${calcGrade(m.total) === "F" ? "red" : ""}">${calcGrade(m.total)}</span></td></tr>`).join("")}</tbody></table></div>
    <div class="actions"><button class="btn btn-soft btn-sm" data-rc="${terms.indexOf(t)}"><i class="fas fa-print"></i> Print this report card</button></div></div></details>`).join("")
    : '<div class="card empty"><i class="fas fa-file-circle-question"></i>No academic records yet.</div>'}</div>
  <div class="panel" id="p-pay"><div class="card flush"><div class="table-wrap"><table class="tbl table-cards"><thead><tr><th>Date</th><th>Receipt No.</th><th>Purpose</th><th>Session</th><th class="end">Amount</th></tr></thead><tbody>${payments.length ? payments.map((p) => `<tr><td data-label="Date">${esc(p.date)}</td><td data-label="Receipt"><span style="font-family:ui-monospace,monospace;font-weight:700;color:var(--red)">${esc(p.receiptNo)}</span></td><td data-label="Purpose">${esc(p.purpose)}</td><td data-label="Session">${esc(p.session)}</td><td class="end" data-label="Amount"><b>${money(p.amount)}</b></td></tr>`).join("") + `<tr><td colspan="4" style="text-align:right"><b>Total paid</b></td><td class="end"><b style="color:var(--blue)">${money(totalPaid)}</b></td></tr>` : '<tr><td colspan="5"><div class="empty"><i class="fas fa-receipt"></i>No payments recorded for this student.</div></td></tr>'}</tbody></table></div></div></div>`;
  requestAnimationFrame(() => setTimeout(() => $$(".bar2").forEach((b) => (b.style.height = b.dataset.h + "%")), 80));
}

$("#profile").addEventListener("click", async (e) => {
  const tab = e.target.closest("[data-tab]");
  if (tab) { $$(".tab").forEach((t) => t.classList.toggle("on", t === tab)); $$(".panel").forEach((p) => p.classList.toggle("on", p.id === "p-" + tab.dataset.tab)); return; }
  if (e.target.closest("#btn-print")) return printHTML(await transcript());
  if (e.target.closest("#btn-prev")) { $("#preview-modal").classList.add("active"); return mountPreview($("#preview-stage"), await transcript()); }
  if (e.target.closest("#btn-sheet")) return sheet();
  if (e.target.closest("#btn-edit")) return openEdit();
  const rc = e.target.closest("[data-rc]");
  if (rc) {
    const t = cur.terms[+rc.dataset.rc], s = { ...cur.student, class: t.className };
    const url = await registerVerification(vid("RC", `${s.id}|${t.session}|${t.term}`), { type: "Termly Report Card", studentName: s.name, class: t.className, session: t.session, term: t.term, average: t.average, position: t.position, classSize: t.classSize });
    printHTML(reportCardHTML({ student: s, marks: t.marks, totalScore: t.totalScore, average: t.average, position: t.position, tier: t.tier }, { session: t.session, term: t.term, nextTerm: "", classSize: t.classSize, qr: await qrDataURL(url) }));
  }
});
$("#prev-print").onclick = async () => printHTML(await transcript());

async function transcript() {
  if (!cur.url) {
    cur.code = randomId("TR");
    cur.url = await registerVerification(cur.code, { type: "Academic Transcript", studentName: cur.student.name, class: cur.student.class, terms: cur.terms.length, average: cur.overall.average });
  }
  return transcriptHTML(cur, { code: cur.code, qr: await qrDataURL(cur.url, 160) });
}

async function sheet() {
  const code = randomId("RS"), url = await registerVerification(code, { type: "Student Record Sheet", studentName: cur.student.name, class: cur.student.class });
  const used = ["gender", "dob", "guardianName", "guardianPhone", "address"];
  printHTML(recordSheetHTML(cur, { code, qr: await qrDataURL(url, 140), admissionNo: cur.app?.admission?.admissionNo || cur.student.admissionNo || "", extra: (cur.app?.entries || []).filter((e) => !used.includes(e.key)) }), { landscape: true });
}

/* ---------- Edit details ---------- */
function openEdit() {
  const s = cur.student;
  $("#ed-name").value = s.name || ""; $("#ed-class").value = s.class; $("#ed-gender").value = s.gender || ""; $("#ed-dob").value = s.dob || "";
  $("#ed-guardian").value = s.guardian || ""; $("#ed-phone").value = s.phone || ""; $("#ed-address").value = s.address || ""; $("#ed-photo").value = "";
  $("#edit-modal").classList.add("active");
}
$("#edit-form").addEventListener("submit", async (e) => {
  e.preventDefault(); const btn = e.submitter; btn.disabled = true;
  try {
    const data = { name: $("#ed-name").value.trim(), class: $("#ed-class").value, gender: $("#ed-gender").value, dob: $("#ed-dob").value, guardian: $("#ed-guardian").value.trim(), phone: $("#ed-phone").value.trim(), address: $("#ed-address").value.trim() };
    const f = $("#ed-photo").files[0]; if (f) data.photo = await fileToDataURL(f);
    await updateDoc(doc(db, "students", cur.student.id), data);
    const i = students.findIndex((x) => x.id === cur.student.id); students[i] = { ...students[i], ...data };
    $("#edit-modal").classList.remove("active"); toast("Student details saved"); $("#q").value = data.name; await openStudent(cur.student.id);
  } catch (err) { console.error(err); toast("Could not save changes", "error"); }
  btn.disabled = false;
});

const pre = new URLSearchParams(location.search).get("id");
if (pre) { await openStudent(pre); if (new URLSearchParams(location.search).get("sheet")) sheet(); }
