// Student portal: home, results, fees (statement and receipts) and profile. A student can only ever read their own records.
import { auth, db, onAuthStateChanged, signOut, signInWithEmailAndPassword, updatePassword, reauthenticateWithCredential, EmailAuthProvider, collection, getDocs, getDoc, doc, query, where } from "../firebase.js";
import { state, $, $$, esc, money, ordinal, calcGrade, tierOf, toast, printHTML, mountPreview } from "../core.js";
import { SCHOOL_DEFAULTS, DEFAULT_TERMS } from "../config.js";
import { isStudentUser, idCodeOf } from "../student-lib.js";
import { reportCardHTML } from "../templates.js";
import { studentLedger, statusOf, STATUS } from "../fees-lib.js";
import { statementHTML } from "../fees-print.js";
import { buildReceipt } from "../receipt.js";

const goLogin = () => { location.replace("student-login.html"); return new Promise(() => {}); };
const user = await new Promise((res) => { const off = onAuthStateChanged(auth, (u) => { off(); res(u); }); });
if (!user) await goLogin();
if (!isStudentUser(user)) { location.replace("dashboard.html"); await new Promise(() => {}); }

/* ---------- Load this student's records ---------- */
const acct = await getDoc(doc(db, "student_accounts", user.uid)).catch(() => null);
if (!acct?.exists()) { await signOut(auth).catch(() => {}); await goLogin(); }
const sid = acct.data().studentId;
const mine = (col) => getDocs(query(collection(db, col), where("studentId", "==", sid))).then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })));
let student, marks, payments, discounts, structures;
try {
  const [st, mk, pay, dis, fs, ses, sch, pri, glob] = await Promise.all([
    getDoc(doc(db, "students", sid)), mine("marks"), mine("fee_payments"), mine("fee_discounts"),
    getDocs(collection(db, "fee_structures")), getDocs(collection(db, "sessions")),
    getDoc(doc(db, "settings", "school")), getDoc(doc(db, "settings", "principal")), getDoc(doc(db, "settings", "global")),
  ]);
  if (!st.exists()) throw Object.assign(new Error("missing"), { code: "not-found" });
  student = { id: sid, ...st.data() }; marks = mk; payments = pay; discounts = dis;
  structures = fs.docs.map((d) => ({ id: d.id, ...d.data() }));
  state.sessions = ses.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.name.localeCompare(a.name));
  state.school = { ...SCHOOL_DEFAULTS, ...(sch.exists() ? Object.fromEntries(Object.entries(sch.data()).filter(([, v]) => v !== "")) : {}) };
  if (pri.exists()) { state.school.principal = pri.data().name || ""; state.school.signature = pri.data().signature || ""; }
  const g = glob.exists() ? glob.data() : {};
  state.activeSession = g.activeSession || state.sessions[0]?.name || ""; state.activeTerm = g.activeTerm || DEFAULT_TERMS[0];
} catch (err) {
  console.error(err);
  $("#boot").innerHTML = `<div class="boot-err"><img src="assets/logo.png" alt=""><h2>We could not open your portal</h2><p>${err.code === "permission-denied" ? "The school database is not ready for student access yet. Please tell the school office." : "Check your internet connection and try again."}</p><button class="btn btn-primary" onclick="location.reload()">Try again</button> <button class="btn btn-ghost" id="bo">Log out</button></div>`;
  $("#bo").onclick = async () => { await signOut(auth); location.replace("student-login.html"); };
  await new Promise(() => {});
}
payments.sort((a, b) => (a.date || "").localeCompare(b.date || "") || (a.timestamp?.seconds || 0) - (b.timestamp?.seconds || 0));
const code = idCodeOf(sid), first = (student.name || "Student").trim().split(/\s+/)[0];
const initial = esc((student.name || "?")[0].toUpperCase());
const avatar = (cls = "") => `<span class="avatar ${cls}">${student.photo ? `<img src="${student.photo}" alt="">` : initial}</span>`;

/* ---------- Results ---------- */
const termIdx = (t) => { const i = DEFAULT_TERMS.indexOf(t); return i < 0 ? 9 : i; };
const groups = {};
marks.forEach((m) => { const k = `${m.session}|${m.term}`; (groups[k] ||= { session: m.session, term: m.term, className: m.class, marks: [] }).marks.push(m); });
const terms = Object.values(groups).map((g) => {
  const m = g.marks.sort((a, b) => a.subject.localeCompare(b.subject)), totalScore = m.reduce((a, x) => a + (x.total || 0), 0);
  const average = m.length ? Math.round((totalScore / m.length) * 10) / 10 : 0;
  return { ...g, marks: m, totalScore, average, tier: tierOf(average) };
}).sort((a, b) => b.session.localeCompare(a.session) || termIdx(b.term) - termIdx(a.term));   // newest first
const latest = terms[0];
const gradeClass = (g) => "g-" + g;
const scoreBar = (m) => { const g = calcGrade(m.total); return `<div class="sub"><div class="sub-top"><b>${esc(m.subject)}</b><span class="gchip ${gradeClass(g)}">${g}</span></div><div class="bar"><span style="width:${Math.min(100, m.total)}%" class="${gradeClass(g)}"></span></div><small>CA ${m.ca || 0}/40 · Exam ${m.exam ?? 0}/60 · <b>${m.total}</b>/100</small></div>`; };

/* ---------- Fees ---------- */
const led = studentLedger(student, { structures, payments, discounts });
const sessionsShown = [...led.sessions].reverse();
const tag = (it) => { const [t, c, i] = STATUS[statusOf(it)]; return `<span class="chip ${c}"><i class="fas ${i}"></i> ${t}</span>`; };
const payLabel = (p) => (p.scope === "session" ? "Whole session fee" : `${esc(p.term)} fee`);
const dt = (d) => { const x = d ? new Date(d.length === 10 ? d + "T00:00" : d) : null; return x && !isNaN(x) ? x.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : ""; };

function feeSession(sl) {
  const items = [...sl.terms.filter((t) => t.fee > 0 || t.paid > 0), ...(sl.sessionItem.fee > 0 ? [sl.sessionItem] : [])];
  const rows = items.map((it) => `<div class="fx"><div class="fx-name"><b>${esc(it.label)}</b>${it.covered ? "<small>included in session fee</small>" : it.blocked ? "<small>paying by term</small>" : ""}</div>
    <div class="fx-n"><small>Fee</small>${money(it.fee)}</div>${it.discount ? `<div class="fx-n"><small>Discount</small>−${money(it.discount)}</div>` : ""}
    <div class="fx-n"><small>Paid</small>${money(it.paid)}</div><div class="fx-n ${it.balance > 0 ? "owe" : ""}"><small>Balance</small>${it.blocked ? "—" : money(it.balance)}</div><div class="fx-s">${it.blocked ? "" : tag(it)}</div></div>`).join("");
  const done = sl.hasStructure && sl.outstanding <= 0;
  return `<details class="card fs" ${sl.session === state.activeSession || sl.outstanding > 0 ? "open" : ""}><summary><div><h3>${esc(sl.session)} session</h3><small>${esc(sl.class || "")}</small></div><div class="fs-sum"><span class="chip ${!sl.hasStructure ? "" : done ? "ok" : "red"}">${!sl.hasStructure ? "No fee set" : done ? "Cleared" : "Owing " + money(sl.outstanding)}</span><i class="fas fa-chevron-down"></i></div></summary>
    ${rows || '<p class="muted pad">No fee has been set for this class yet.</p>'}
    ${sl.hasStructure ? `<div class="fx tot"><div class="fx-name"><b>Session total</b></div><div class="fx-n"><small>Due</small>${money(sl.due)}</div><div class="fx-n"><small>Paid</small>${money(sl.paid)}</div><div class="fx-n ${sl.outstanding > 0 ? "owe" : ""}"><small>Balance</small>${money(sl.outstanding)}</div></div>` : ""}</details>`;
}
const payRow = (p) => `<li><span class="dot"><i class="fas fa-check"></i></span><div class="pi"><b>${payLabel(p)}</b><small>${esc(p.session)} · ${dt(p.date)} · ${esc(p.method || "Cash")}</small><small class="mono">${esc(p.receiptNo)}</small></div><div class="pa">${money(p.amount)}<small>${p.balanceAfter > 0 ? "balance " + money(p.balanceAfter) : "cleared"}</small></div><button class="btn btn-soft btn-sm" data-receipt="${p.id}" type="button"><i class="fas fa-receipt"></i><span>Receipt</span></button></li>`;

/* ---------- Pages ---------- */
const hour = new Date().getHours(), greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
const kpi = (ic, label, val, sub, cls = "") => `<div class="kpi ${cls}"><span class="kic"><i class="fas ${ic}"></i></span><small>${label}</small><strong>${val}</strong><em>${sub}</em></div>`;
const best = latest ? [...latest.marks].sort((a, b) => b.total - a.total)[0] : null;
const trend = [...terms].reverse().slice(-6);
const chart = trend.length > 1 ? `<div class="trend">${trend.map((t) => `<div class="tb"><span class="tv">${t.average}</span><i style="height:${Math.max(6, Math.min(100, t.average))}%"></i><small>${esc(t.session.slice(2, 4) + "/" + t.session.slice(-2))}<br>${esc(t.term.replace(/\s*term/i, ""))}</small></div>`).join("")}</div>` : '<p class="muted pad">Your progress chart appears after your second term of results.</p>';
const home = `
  <section class="hero"><span class="hr h1"></span><span class="hr h2"></span>
    ${avatar("lg")}<div class="hero-t"><small>${greet},</small><h1>${esc(first)}</h1><div class="hero-chips"><span><i class="fas fa-school"></i> ${esc(student.class || "—")}</span><span><i class="fas fa-id-card"></i> ${code}</span><span><i class="fas fa-calendar"></i> ${esc(state.activeSession)} · ${esc(state.activeTerm)}</span></div></div>
    <div class="hero-ar" lang="ar">${esc(state.school.arabic || "")}</div></section>
  <section class="kpis">
    ${kpi("fa-chart-line", "Latest average", latest ? latest.average : "—", latest ? esc(latest.tier) : "No results yet", "k-blue")}
    ${kpi("fa-book-open", "Subjects", latest ? latest.marks.length : "—", best ? "Best: " + esc(best.subject) : "&nbsp;", "k-gold")}
    ${kpi("fa-circle-check", "Fees paid", money(led.paid), led.due ? "of " + money(led.due) : "&nbsp;", "k-green")}
    ${kpi(led.outstanding > 0 ? "fa-hourglass-half" : "fa-badge-check", "Outstanding", money(led.outstanding), led.outstanding > 0 ? "Please see the bursar" : "All cleared", led.outstanding > 0 ? "k-red" : "k-green")}
  </section>
  <div class="cols">
    <section class="card"><div class="ch"><h2>${latest ? "Latest result" : "Results"}</h2>${latest ? `<small>${esc(latest.session)} · ${esc(latest.term)}</small>` : ""}</div>
      ${latest ? `<div class="subs">${latest.marks.slice(0, 6).map(scoreBar).join("")}</div><div class="cta"><a class="btn btn-primary" href="#results"><i class="fas fa-file-lines"></i> Open report card</a></div>` : '<div class="empty"><i class="fas fa-file-circle-question"></i><p>Your results will appear here once your teachers publish them.</p></div>'}</section>
    <div class="stack">
      <section class="card"><div class="ch"><h2>Progress</h2><small>Average per term</small></div>${chart}</section>
      <section class="card"><div class="ch"><h2>Recent payments</h2><a href="#fees">See all</a></div>
        ${payments.length ? `<ul class="pays">${[...payments].reverse().slice(0, 3).map(payRow).join("")}</ul>` : '<div class="empty small"><i class="fas fa-receipt"></i><p>No payment recorded yet.</p></div>'}</section>
    </div>
  </div>`;

const results = `
  <div class="ph"><div><h1>My results</h1><p>Open any term to see your scores and print your report card.</p></div></div>
  ${terms.length ? `
  <div class="chips" id="term-chips" role="tablist">${terms.map((t, i) => `<button role="tab" class="tchip${i ? "" : " on"}" data-term="${i}" type="button"><b>${esc(t.term)}</b><small>${esc(t.session)}</small></button>`).join("")}</div>
  <div id="term-body"></div>` : `<section class="card"><div class="empty"><i class="fas fa-file-circle-question"></i><h3>No results yet</h3><p>Your report card will show here as soon as your teachers enter your marks for a term.</p></div></section>`}`;

const fees = `
  <div class="ph"><div><h1>School fees</h1><p>Your balances, payments, receipts and statement.</p></div>
    <div class="ph-act"><button class="btn btn-ghost" id="stmt-view" type="button"><i class="fas fa-eye"></i> View statement</button><button class="btn btn-primary" id="stmt-print" type="button"><i class="fas fa-print"></i> Print statement</button></div></div>
  <section class="kpis four">${kpi("fa-file-invoice", "Total billed", money(led.billed), led.discount ? "after " + money(led.discount) + " discount" : "&nbsp;", "k-blue")}${kpi("fa-circle-check", "Total paid", money(led.paid), payments.length + " payment" + (payments.length === 1 ? "" : "s"), "k-green")}${kpi(led.outstanding > 0 ? "fa-hourglass-half" : "fa-badge-check", "Outstanding", money(led.outstanding), led.outstanding > 0 ? "Pay at the school bursar" : "You are all cleared", led.outstanding > 0 ? "k-red" : "k-green")}${kpi("fa-percent", "Paid so far", led.due ? Math.round((led.paid / led.due) * 100) + "%" : "—", "of amount due", "k-gold")}</section>
  <div class="cols fcols"><div class="stack">${sessionsShown.length ? sessionsShown.map(feeSession).join("") : '<section class="card"><div class="empty"><i class="fas fa-wallet"></i><p>No fees have been set for you yet.</p></div></section>'}</div>
    <section class="card"><div class="ch"><h2>Payment history</h2><small>${payments.length} receipt${payments.length === 1 ? "" : "s"}</small></div>
      ${payments.length ? `<ul class="pays">${[...payments].reverse().map(payRow).join("")}</ul>` : '<div class="empty small"><i class="fas fa-receipt"></i><p>No payment recorded yet.</p></div>'}</section></div>`;

const fact = (ic, k, v) => (v ? `<div class="fact"><i class="fas ${ic}"></i><div><small>${k}</small><b>${esc(v)}</b></div></div>` : "");
const me = `
  <div class="ph"><div><h1>My profile</h1><p>Your details as the school has them.</p></div></div>
  <div class="cols">
    <section class="card prof"><div class="prof-top">${avatar("xl")}<div><h2>${esc(student.name)}</h2><span class="idchip">${code}</span></div></div>
      <div class="facts">${fact("fa-school", "Class", student.class)}${fact("fa-venus-mars", "Gender", student.gender)}${fact("fa-cake-candles", "Date of birth", student.dob ? dt(student.dob) : "")}${fact("fa-user-shield", "Parent / guardian", student.guardian)}${fact("fa-phone", "Phone", student.phone)}${fact("fa-location-dot", "Address", student.address)}</div>
      <p class="hint">Something wrong? Please tell the school office so they can correct it.</p></section>
    <div class="stack">
      <section class="card"><div class="ch"><h2>Change password</h2></div>
        <form id="pw-form" class="form" novalidate onsubmit="return false"><div id="pw-msg" class="alert hide" role="alert"></div>
          <div class="field"><label for="cp0">Current password</label><input class="input" id="cp0" type="password" autocomplete="current-password"></div>
          <div class="field"><label for="cp1">New password</label><input class="input" id="cp1" type="password" autocomplete="new-password" placeholder="At least 6 characters"></div>
          <div class="field"><label for="cp2">Type the new password again</label><input class="input" id="cp2" type="password" autocomplete="new-password"></div>
          <button class="btn btn-primary" id="cp-go" type="submit"><i class="fas fa-key"></i> Change password</button></form></section>
      <section class="card school"><img src="assets/logo.png" alt=""><div><b>${esc(state.school.name)}</b><small>${esc(state.school.address || "")}</small>${state.school.phone ? `<small><i class="fas fa-phone"></i> ${esc(state.school.phone)}</small>` : ""}</div></section>
    </div></div>`;

$("#main").innerHTML = ["home", "results", "fees", "me"].map((t, i) => `<div class="tab${i ? " hide" : ""}" id="tab-${t}">${[home, results, fees, me][i]}</div>`).join("");
$("#sp-user").innerHTML = `${avatar()}<div><b>${esc(student.name)}</b><small>${code}</small></div>`;

/* ---------- Results detail ---------- */
function showTerm(i) {
  const t = terms[i]; if (!t) return;
  $$("#term-chips .tchip").forEach((b) => b.classList.toggle("on", +b.dataset.term === i));
  const ranked = [...t.marks].sort((a, b) => b.total - a.total), hi = ranked[0], lo = ranked[ranked.length - 1];
  $("#term-body").innerHTML = `
    <section class="sum"><div><small>Average</small><strong>${t.average}</strong></div><div><small>Total score</small><strong>${t.totalScore}</strong></div><div class="wide"><small>Class of result</small><strong class="tier">${esc(t.tier)}</strong></div><div><small>Decision</small><strong class="${t.average > 40 ? "okc" : "redc"}">${t.average > 40 ? "Promoted" : "Check advice"}</strong></div></section>
    <div class="cta top"><button class="btn btn-primary" data-card="${i}" type="button"><i class="fas fa-file-lines"></i> View report card</button><button class="btn btn-ghost" data-card-print="${i}" type="button"><i class="fas fa-print"></i> Print</button></div>
    <div class="cols"><section class="card"><div class="ch"><h2>Subjects</h2><small>${esc(t.className || student.class)} · ${t.marks.length} subject${t.marks.length === 1 ? "" : "s"}</small></div><div class="subs">${t.marks.map(scoreBar).join("")}</div></section>
    <div class="stack"><section class="card"><div class="ch"><h2>Highlights</h2></div>${t.marks.length > 1 ? `<div class="hl up"><i class="fas fa-arrow-trend-up"></i><div><small>Strongest subject</small><b>${esc(hi.subject)}</b></div><span>${hi.total}</span></div><div class="hl down"><i class="fas fa-arrow-trend-down"></i><div><small>Needs more work</small><b>${esc(lo.subject)}</b></div><span>${lo.total}</span></div>` : '<p class="muted pad">Highlights appear when you have two or more subjects.</p>'}</section>
    <section class="card"><div class="ch"><h2>Grading</h2></div><div class="legend"><span class="g-A">A <small>70–100</small></span><span class="g-B">B <small>60–69</small></span><span class="g-C">C <small>50–59</small></span><span class="g-D">D <small>45–49</small></span><span class="g-E">E <small>40–44</small></span><span class="g-F">F <small>0–39</small></span></div></section></div></div>`;
}
if (terms.length) showTerm(0);

/* ---------- Documents ---------- */
const docCard = (i) => { const t = terms[i]; return reportCardHTML({ student: { ...student, class: t.className || student.class }, marks: t.marks, totalScore: t.totalScore, average: t.average, tier: t.tier }, { session: t.session, term: t.term, nextTerm: "", classSize: 0, qr: "" }); };
const statementDoc = () => statementHTML(led, { code: `ST-${code.slice(3)}-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}`, qr: "" });
const receiptDoc = (p) => buildReceipt({ receiptNo: p.receiptNo, student: p.student, studentId: p.studentId, class: p.class, method: p.method, balanceAfter: p.balanceAfter, amount: p.amount, date: p.date, session: p.session, purpose: `School fees · ${p.scope === "session" ? "Whole session " + p.session : p.term + ", " + p.session}${p.balanceAfter > 0 ? " (part payment)" : ""}` }, { register: false });
let docHTML = "", docLandscape = false;
async function openDoc(title, html, landscape = false) {
  docHTML = html; docLandscape = landscape; $("#doc-title").textContent = title;
  $("#doc-modal").classList.add("active"); mountPreview($("#doc-stage"), html, landscape);
}
$("#doc-print").onclick = () => printHTML(docHTML, { landscape: docLandscape });

document.addEventListener("click", async (e) => {
  const t = e.target.closest("[data-term]"); if (t) return showTerm(+t.dataset.term);
  const c = e.target.closest("[data-card]"); if (c) { const i = +c.dataset.card; return openDoc(`Report card · ${terms[i].term}, ${terms[i].session}`, docCard(i)); }
  const cp = e.target.closest("[data-card-print]"); if (cp) return printHTML(docCard(+cp.dataset.cardPrint));
  const r = e.target.closest("[data-receipt]");
  if (r) { const p = payments.find((x) => x.id === r.dataset.receipt); if (!p) return; r.disabled = true; try { openDoc(`Receipt ${p.receiptNo}`, await receiptDoc(p)); } finally { r.disabled = false; } }
});
$("#stmt-view").onclick = () => openDoc("Statement of payments", statementDoc(), true);
$("#stmt-print").onclick = () => printHTML(statementDoc(), { landscape: true });

/* ---------- Password change and log out ---------- */
$("#pw-form").addEventListener("submit", async (e) => {
  e.preventDefault(); const m = $("#pw-msg"), say = (t, ok) => { m.className = "alert " + (ok ? "ok" : "error"); m.innerHTML = `<i class="fas ${ok ? "fa-circle-check" : "fa-circle-exclamation"}"></i><span>${t}</span>`; };
  const a = $("#cp0").value, b = $("#cp1").value, c = $("#cp2").value;
  if (!a) return say("Enter your current password.");
  if (b.length < 6) return say("The new password must have at least 6 characters.");
  if (b !== c) return say("The two new passwords are not the same.");
  const btn = $("#cp-go"); btn.disabled = true;
  try { await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, a)); await updatePassword(user, b); say("Your password has been changed.", true); e.target.reset(); toast("Password changed"); }
  catch (err) { say(["auth/invalid-credential", "auth/wrong-password"].includes(err.code) ? "Your current password is not right." : "Could not change the password. Please try again."); }
  btn.disabled = false;
});
const out = async () => { await signOut(auth); location.replace("student-login.html"); };
$("#logout").onclick = out; $("#logout2").onclick = out;

/* ---------- Tabs ---------- */
function route() {
  const h = (location.hash || "#home").slice(1), tab = ["home", "results", "fees", "me"].includes(h) ? h : "home";
  $$(".tab").forEach((x) => x.classList.toggle("hide", x.id !== "tab-" + tab));
  $$(".sp-nav a").forEach((a) => a.classList.toggle("on", a.dataset.tab === tab));
  document.title = `${{ home: "Home", results: "Results", fees: "Fees", me: "Profile" }[tab]} · ${state.school.name}`;
  scrollTo({ top: 0 });
}
addEventListener("hashchange", route); route();
$("#boot").classList.add("hide"); $("#sp").classList.remove("hide"); document.body.classList.add("ready");
