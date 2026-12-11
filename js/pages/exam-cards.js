import { initPage, state, $, $$, esc, money, toast, optionsHTML, qrDataURL, printHTML, mountPreview, registerVerification } from "../core.js";
import { db, collection, getDocs, getDoc, setDoc, doc } from "../firebase.js";
import { VERIFY_BASE, DEFAULT_TERMS } from "../config.js";
import { loadFeeData, termsOf } from "../fees-lib.js";
import { examId, examCardCode, termCleared, forClass, sheetsHTML, period, idCodeOf } from "../exam-card.js";
import { demo } from "../demo.js";

await initPage("exam-cards", "Exam Cards");
const RULES = "Come with this card and your school bag. Be in class before the report time.\nNo phones, notes or books in the exam room.\nWrite your name and exam number on every answer sheet.\nCards are checked at the door. Keep this card safe.";
const students = (await getDocs(collection(db, "students"))).docs.map((d) => ({ id: d.id, idCode: idCodeOf(d.id), ...d.data() }));
const subjects = (await getDocs(collection(db, "subjects"))).docs.map((d) => d.data());
let feeData = { structures: [], payments: [], discounts: [] }; try { feeData = await loadFeeData(); } catch (e) { console.warn(e); }
const ci = (c) => { const i = state.classes.indexOf(c); return i < 0 ? 99 : i; };
const sessions = state.sessions.map((s) => s.name);
$("#ex-session").innerHTML = optionsHTML(sessions.length ? sessions : [state.activeSession], state.activeSession);
const fillTerms = () => { $("#ex-term").innerHTML = optionsHTML(termsOf($("#ex-session").value), state.activeTerm); };
fillTerms();
$("#ex-classes").innerHTML = state.classes.map((c) => `<label><input type="checkbox" value="${esc(c)}" checked> ${esc(c)}</label>`).join("");
$("#pp-class").innerHTML = optionsHTML(state.classes); $("#ec-class").innerHTML = '<option value="All">All classes</option>' + optionsHTML(state.classes);

let ex = null, papers = {};
const key = () => ({ session: $("#ex-session").value, term: $("#ex-term").value });
async function loadExam() {
  const k = key(); let d = null;
  try { const s = await getDoc(doc(db, "exams", examId(k.session, k.term))); if (s.exists()) d = s.data(); } catch (e) { console.warn(e); }
  ex = d; papers = JSON.parse(JSON.stringify(d?.papers || {}));
  $("#ex-title").value = d?.title || `${k.term} Examination`; $("#ex-start").value = d?.startDate || ""; $("#ex-end").value = d?.endDate || ""; $("#ex-time").value = d?.time || "08:00";
  $("#ex-venue").value = d?.venue || ""; $("#ex-rules").value = d?.instructions || RULES; $("#ex-pub").checked = d ? !!d.published : true;
  $$("#ex-classes input").forEach((c) => (c.checked = !d?.classes?.length || d.classes.includes(c.value)));
  drawPapers(); show();
}
const subjectsOf = (c) => [...new Set(subjects.filter((s) => s.className === c).map((s) => s.name))].sort((a, b) => a.localeCompare(b));
function rowsFor(c) {
  const saved = papers[c] || [], names = subjectsOf(c);
  return [...saved.filter((p) => p.subject), ...names.filter((n) => !saved.some((p) => p.subject === n)).map((n) => ({ subject: n, date: "", time: "" }))];
}
function drawPapers() {
  const c = $("#pp-class").value, r = rowsFor(c);
  $("#pp-body").innerHTML = r.length ? r.map((p, i) => `<tr data-i="${i}"><td data-label="Subject"><b>${esc(p.subject)}</b></td><td data-label="Date"><input class="input pp-in" type="date" data-f="date" value="${esc(p.date || "")}"></td><td data-label="Time"><input class="input pp-in" type="time" data-f="time" value="${esc(p.time || "")}"></td></tr>`).join("") : '<tr><td colspan="3"><div class="empty"><i class="fas fa-book"></i>No subjects for this class yet. Add them on the Subjects page.</div></td></tr>';
  papers[c] = r;
}
$("#pp-body").addEventListener("input", (e) => { const t = e.target.closest("[data-f]"); if (!t) return; papers[$("#pp-class").value][+t.closest("tr").dataset.i][t.dataset.f] = t.value; });
$("#pp-class").onchange = drawPapers;
$("#ex-session").onchange = () => { fillTerms(); loadExam(); }; $("#ex-term").onchange = loadExam;

const current = () => ({ ...key(), title: $("#ex-title").value.trim(), startDate: $("#ex-start").value, endDate: $("#ex-end").value, time: $("#ex-time").value, venue: $("#ex-venue").value.trim(), instructions: $("#ex-rules").value.trim(), published: $("#ex-pub").checked,
  classes: $$("#ex-classes input:checked").length === state.classes.length ? [] : $$("#ex-classes input:checked").map((c) => c.value), papers });

async function register(list, e, btn) {
  const out = [], label = btn.innerHTML; btn.disabled = true;
  for (let i = 0; i < list.length; i += 8) {
    btn.innerHTML = `<span class="loader" style="width:16px;height:16px;border-width:2px"></span> ${Math.min(i + 8, list.length)} of ${list.length}`;
    out.push(...await Promise.all(list.slice(i, i + 8).map(async (s) => {
      try { const code = examCardCode(s.id, e), url = await registerVerification(code, { type: "Exam Card", status: "Valid", studentName: s.name, idCode: s.idCode, class: s.class || "", session: e.session, term: e.term, purpose: `${e.title || "Examination"} · ${period(e)}` }); return { ...s, qr: await qrDataURL(url, 200) }; }
      catch (err) { console.warn(err); return { ...s, qr: "" }; }
    })));
  }
  btn.innerHTML = label; btn.disabled = false; return out;
}
$("#ex-save").onclick = async () => {
  const e = current(); if (!e.startDate) return toast("Choose the first day of the exam", "error");
  if (e.endDate && e.endDate < e.startDate) return toast("The last day is before the first day", "error");
  state.classes.forEach((c) => { if (!e.papers[c]) e.papers[c] = rowsFor(c); });   // every class gets its subject list
  Object.keys(e.papers).forEach((c) => (e.papers[c] = e.papers[c].filter((p) => p.subject)));
  e.updatedAt = new Date().toISOString();
  const btn = $("#ex-save"); btn.disabled = true;
  try {
    await setDoc(doc(db, "exams", examId(e.session, e.term)), e); ex = e;
    if (e.published) { const mine = students.filter((s) => forClass(e, s.class)); await register(mine, e, btn); }
    toast(e.published ? "Saved. Pupils can now see the exam notice." : "Saved. Pupils won't see it until you announce it.");
  } catch (err) { console.error(err); toast("Couldn't save the exam", "error"); }
  btn.disabled = false; btn.innerHTML = '<i class="fas fa-floppy-disk"></i> Save exam'; show();
};

const sel = new Set();
function rows() {
  const c = $("#ec-class").value, q = $("#ec-q").value.trim().toLowerCase(), e = ex || current();
  return students.filter((s) => (c === "All" || s.class === c) && forClass(e, s.class) && (!q || `${s.name} ${s.idCode}`.toLowerCase().includes(q))).sort((a, b) => ci(a.class) - ci(b.class) || (a.name || "").localeCompare(b.name || ""));
}
function show() {
  const r = rows(), e = ex || current();
  $("#ec-count").textContent = `${sel.size} selected · ${r.length} shown`;
  $("#ec-body").innerHTML = r.length ? r.slice(0, 300).map((s) => { const c = termCleared(s, e, feeData); return `<tr><td data-label=""><input type="checkbox" data-sel="${s.id}" ${sel.has(s.id) ? "checked" : ""} aria-label="Select ${esc(s.name)}"></td><td data-label="Name"><b>${esc(s.name)}</b><br><small class="ic-id">${esc(s.idCode)}</small></td><td data-label="Class"><span class="badge">${esc(s.class || "")}</span></td><td data-label="Term fee">${c.ok ? '<span class="ec-chip ok"><i class="fas fa-circle-check"></i> Paid</span>' : `<span class="ec-chip red"><i class="fas fa-lock"></i> Owes ${money(c.owing)}</span>`}</td><td data-label=""><button class="btn btn-ghost btn-sm" data-one="${s.id}"><i class="fas fa-ticket"></i> View</button></td></tr>`; }).join("") + (r.length > 300 ? '<tr><td colspan="5" class="hint" style="text-align:center">Showing the first 300. Choose a class to see the rest.</td></tr>' : "")
    : '<tr><td colspan="5"><div class="empty"><i class="fas fa-ticket"></i>No pupils found</div></td></tr>';
  $("#b-prev").disabled = $("#b-print").disabled = !sel.size;
  $("#ec-all").checked = r.length > 0 && r.slice(0, 300).every((s) => sel.has(s.id));
}
$("#ec-class").onchange = show; $("#ec-q").oninput = show;
$("#ec-all").onchange = (e) => { rows().slice(0, 300).forEach((s) => (e.target.checked ? sel.add(s.id) : sel.delete(s.id))); show(); };
$("#ec-body").addEventListener("change", (e) => { const c = e.target.closest("[data-sel]"); if (c) { c.checked ? sel.add(c.dataset.sel) : sel.delete(c.dataset.sel); show(); } });

let html = "";
async function build(btn, list) {
  const e = ex || current();
  if (!ex) { toast("Save the exam first", "error"); return null; }
  const ok = list.filter((s) => $("#ec-owing").checked || termCleared(s, e, feeData).ok), skipped = list.length - ok.length;
  if (!ok.length) { toast("None of the chosen pupils has paid the term fee", "error"); return null; }
  if (skipped) toast(`${skipped} pupil${skipped === 1 ? "" : "s"} skipped: term fee not paid`);
  ok.sort((a, b) => ci(a.class) - ci(b.class) || (a.name || "").localeCompare(b.name || ""));
  html = sheetsHTML(await register(ok, e, btn), e); return ok.length;
}
const chosen = () => students.filter((s) => sel.has(s.id));
$("#b-prev").onclick = async () => { const n = await build($("#b-prev"), chosen()); if (!n) return; $("#xc-title").textContent = `Exam cards · ${n} pupil${n === 1 ? "" : "s"}`; $("#xc-modal").classList.add("active"); mountPreview($("#xc-stage"), html); };
$("#b-print").onclick = async () => { if (await build($("#b-print"), chosen())) printHTML(html); };
$("#xc-print2").onclick = () => printHTML(html);
$("#ec-body").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-one]"); if (!b) return; b.disabled = true;
  const n = await build(b, [students.find((s) => s.id === b.dataset.one)]); b.disabled = false; if (!n) return;
  $("#xc-title").textContent = "Exam card"; $("#xc-modal").classList.add("active"); mountPreview($("#xc-stage"), html);
});
await loadExam();
