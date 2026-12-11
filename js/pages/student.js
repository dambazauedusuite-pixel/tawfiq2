// Student portal: home, results, fees (statement and receipts) and profile. A student can only ever read their own records.
import { auth, db, onAuthStateChanged, signOut, signInWithEmailAndPassword, updatePassword, reauthenticateWithCredential, EmailAuthProvider, collection, getDocs, getDoc, doc, query, where, addDoc } from "../firebase.js";
import { state, $, $$, esc, money, ordinal, calcGrade, tierOf, toast, printHTML, mountPreview, fileToDataURL } from "../core.js";
import { SCHOOL_DEFAULTS, DEFAULT_TERMS } from "../config.js";
import { isStudentUser, idCodeOf } from "../student-lib.js";
import { reportCardHTML } from "../templates.js";
import { studentLedger, statusOf, STATUS, checkPayment } from "../fees-lib.js";
import { statementHTML } from "../fees-print.js";
import { buildReceipt } from "../receipt.js";
import { cardFront, cardBack, sheetsHTML, cardCode } from "../idcard.js";
import { pickExam, termCleared, sheetsHTML as examSheets, examCardCode, period, timeText } from "../exam-card.js";
import { qrDataURL } from "../core.js";
import { VERIFY_BASE } from "../config.js";

const goLogin = () => { location.replace("student-login.html"); return new Promise(() => {}); };
const user = await new Promise((res) => { const off = onAuthStateChanged(auth, (u) => { off(); res(u); }); });
if (!user) await goLogin();
if (!isStudentUser(user)) { location.replace("dashboard.html"); await new Promise(() => {}); }

/* ---------- Load this student's records ---------- */
const acct = await getDoc(doc(db, "student_accounts", user.uid)).catch(() => null);
if (!acct?.exists()) { await signOut(auth).catch(() => {}); await goLogin(); }
const sid = acct.data().studentId;
const mine = (col) => getDocs(query(collection(db, col), where("studentId", "==", sid))).then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })));
let student, marks, payments, discounts, structures, proofs, bank = {}, idcfg = null, exams = [];
try {
  const [st, mk, pay, dis, fs, ses, sch, pri, glob, prf, bnk, idc, exx] = await Promise.all([
    getDoc(doc(db, "students", sid)), mine("marks"), mine("fee_payments"), mine("fee_discounts"),
    getDocs(collection(db, "fee_structures")), getDocs(collection(db, "sessions")),
    getDoc(doc(db, "settings", "school")), getDoc(doc(db, "settings", "principal")), getDoc(doc(db, "settings", "global")),
    mine("payment_proofs").catch(() => []), getDoc(doc(db, "settings", "bank")).catch(() => null), getDoc(doc(db, "settings", "idcard")).catch(() => null), getDocs(collection(db, "exams")).catch(() => null),
  ]);
  exams = exx?.docs.map((d) => d.data()) || [];
  idcfg = idc?.exists() && idc.data().enabled !== false ? idc.data() : null;
  proofs = prf; bank = bnk?.exists() ? bnk.data() : {};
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
  ${examBanner()}
  ${idcfg ? `<a class="idc-promo" href="#idcard"><i class="fas fa-id-card"></i><span><b>Your ID card is ready</b><small>View it, turn it over and print it</small></span><i class="fas fa-arrow-right"></i></a>` : ""}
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
    <div class="ph-act"><button class="btn btn-gold" id="pay-open" type="button"><i class="fas fa-building-columns"></i> Pay school fees</button><button class="btn btn-ghost" id="stmt-view" type="button"><i class="fas fa-eye"></i> View statement</button><button class="btn btn-primary" id="stmt-print" type="button"><i class="fas fa-print"></i> Print statement</button></div></div>
  <section class="kpis four">${kpi("fa-file-invoice", "Total billed", money(led.billed), led.discount ? "after " + money(led.discount) + " discount" : "&nbsp;", "k-blue")}${kpi("fa-circle-check", "Total paid", money(led.paid), payments.length + " payment" + (payments.length === 1 ? "" : "s"), "k-green")}${kpi(led.outstanding > 0 ? "fa-hourglass-half" : "fa-badge-check", "Outstanding", money(led.outstanding), led.outstanding > 0 ? "Pay at the school bursar" : "You are all cleared", led.outstanding > 0 ? "k-red" : "k-green")}${kpi("fa-percent", "Paid so far", led.due ? Math.round((led.paid / led.due) * 100) + "%" : "—", "of amount due", "k-gold")}</section>
  <div id="proofs-box"></div>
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

const idcardTab = `
  <div class="ph"><div><h1>My ID card</h1><p>Your school ID card, front and back. Tap the card to turn it over.</p></div><div class="ph-act"><button class="btn btn-primary" id="idc-print" type="button"><i class="fas fa-print"></i> Print my ID card</button></div></div>
  <section class="card idc-wrap"><div class="idflip big" id="idc-flip"><div class="idflip-in"><div class="face fr" id="idc-f"></div><div class="face bk" id="idc-b"></div></div></div>
    <div class="idc-side"><h2>${esc(student.name)}</h2><p>Your ID number is <b>${code}</b>. Print the card on A4 paper and cut along the dotted lines, or ask the school office for a printed card.</p><button class="btn btn-ghost" id="idc-turn" type="button"><i class="fas fa-rotate"></i> Turn card</button></div></section>`;
$("#main").innerHTML = ["home", "results", "fees", "me", "idcard"].map((t, i) => `<div class="tab${i ? " hide" : ""}" id="tab-${t}">${[home, results, fees, me, idcardTab][i]}</div>`).join("");
if (idcfg) $("#nav-idcard").classList.remove("hide");
let idCtx = null;
async function loadIdCard() {
  if (idCtx) return;
  let qr = ""; const c = cardCode(sid);
  try { if ((await getDoc(doc(db, "verifications", c))).exists()) qr = await qrDataURL(`${VERIFY_BASE}?v=${encodeURIComponent(c)}`, 200); } catch (e) { console.warn(e); }
  idCtx = { school: state.school, session: state.activeSession, validUntil: idcfg?.validUntil || "", qr };
  const me2 = { ...student, idCode: code };
  $("#idc-f").innerHTML = cardFront(me2, idCtx); $("#idc-b").innerHTML = cardBack(me2, idCtx);
  const t = () => $("#idc-flip").classList.toggle("flipped");
  $("#idc-flip").onclick = t; $("#idc-turn").onclick = t;
  $("#idc-print").onclick = () => printHTML(sheetsHTML([{ ...me2, qr }], idCtx, { duplex: false }));
}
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

/* ---------- Pay by bank transfer (stays pending until the school approves) ---------- */
const PROOF = { pending: ["Waiting for approval", "warn", "fa-hourglass-half"], approved: ["Approved", "ok", "fa-circle-check"], rejected: ["Not approved", "red", "fa-circle-xmark"] };
const proofItem = (p) => (p.scope === "session" ? `Whole session ${esc(p.session)}` : `${esc(p.term)}, ${esc(p.session)}`);
function renderProofs() {
  const list = [...proofs].sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  $("#proofs-box").innerHTML = list.length ? `<section class="card proofs"><div class="ch"><h2>My payment requests</h2><small>${list.filter((p) => p.status === "pending").length} waiting for the school</small></div><ul class="plist">${list.map((p) => {
    const [t, c, i] = PROOF[p.status] || PROOF.pending;
    return `<li><button class="thumb" data-proof-img="${p.id}" type="button" aria-label="View uploaded receipt"><img src="${p.image}" alt=""></button><div class="pi"><b>${proofItem(p)}</b><small>${money(p.amount)} · sent ${dt(p.createdAt)}</small>${p.status === "rejected" && p.adminNote ? `<small class="why"><i class="fas fa-circle-info"></i> ${esc(p.adminNote)}</small>` : ""}${p.status === "approved" && p.receiptNo ? `<small>Receipt <span class="mono">${esc(p.receiptNo)}</span> is in your payment history</small>` : ""}</div><span class="chip ${c}"><i class="fas ${i}"></i> ${t}</span></li>`;
  }).join("")}</ul></section>` : "";
}
renderProofs();
const pendingFor = (session, scope, term) => proofs.filter((p) => p.status === "pending" && p.session === session && p.scope === scope && (scope === "session" || p.term === term)).reduce((a, p) => a + (+p.amount || 0), 0);
function payOptions() {
  const out = [];
  led.sessions.forEach((sl) => {
    if (!sl.hasStructure) return;
    sl.terms.forEach((t) => { if (t.fee > 0 && t.balance > 0 && sl.mode !== "session") out.push({ key: `${sl.session}|term|${t.term}`, sl, scope: "term", term: t.term, label: `${sl.session} · ${t.term}`, avail: Math.max(0, t.balance - pendingFor(sl.session, "term", t.term)), balance: t.balance }); });
    if (sl.sessionItem.fee > 0 && sl.sessionItem.balance > 0 && sl.mode !== "term") out.push({ key: `${sl.session}|session|`, sl, scope: "session", term: "", label: `${sl.session} · Whole session`, avail: Math.max(0, sl.sessionItem.balance - pendingFor(sl.session, "session", "")), balance: sl.sessionItem.balance });
  });
  return out;
}
let payFile = "";
function openPay() {
  const opts = payOptions(), hasBank = bank.accountNumber;
  const copy = (v, l) => `<button class="copy" data-copy="${esc(v)}" type="button" aria-label="Copy ${l}"><i class="fas fa-copy"></i></button>`;
  $("#pay-body").innerHTML = `
    <ol class="paysteps"><li><b>1</b> Transfer</li><li><b>2</b> Upload receipt</li><li><b>3</b> School approves</li></ol>
    ${hasBank ? `<div class="bankcard"><span class="bk-ic"><i class="fas fa-building-columns"></i></span><div class="bk-l"><small>Bank</small><b>${esc(bank.bankName)}</b></div>
      <div class="bk-l"><small>Account number</small><b class="acc">${esc(bank.accountNumber)}</b>${copy(bank.accountNumber, "account number")}</div><div class="bk-l"><small>Account name</small><b>${esc(bank.accountName)}</b></div>
      ${bank.instructions ? `<p class="bk-i"><i class="fas fa-circle-info"></i> ${esc(bank.instructions)}</p>` : ""}</div>` : `<div class="alert error"><i class="fas fa-circle-exclamation"></i><span>The school has not added its bank account yet. Please pay at the school bursar, or try again later.</span></div>`}
    ${hasBank && !opts.length ? `<div class="empty small"><i class="fas fa-badge-check"></i><p>There is nothing to pay right now. Your fees are cleared, or the school has not set them yet.</p></div>` : ""}
    ${hasBank && opts.length ? `<form id="pay-form" class="form" novalidate onsubmit="return false"><div id="pay-msg" class="alert hide" role="alert"></div>
      <div class="field"><label for="pf-item">What are you paying for?</label><select class="input" id="pf-item">${opts.map((o) => `<option value="${esc(o.key)}">${esc(o.label)}</option>`).join("")}</select><small class="hint" id="pf-avail"></small></div>
      <div class="two"><div class="field"><label for="pf-amt">Amount you sent (₦)</label><input class="input" id="pf-amt" type="number" inputmode="decimal" min="1" step="any"></div>
      <div class="field"><label for="pf-date">Date you paid</label><input class="input" id="pf-date" type="date" max="${new Date().toISOString().slice(0, 10)}" value="${new Date().toISOString().slice(0, 10)}"></div></div>
      <div class="field"><label for="pf-ref">Transfer reference <span class="hint">(optional)</span></label><input class="input" id="pf-ref" maxlength="60" placeholder="Reference or teller number"></div>
      <div class="field"><label>Upload your payment receipt</label><label class="drop" id="pf-drop"><input type="file" id="pf-file" accept="image/*" hidden><img id="pf-prev" class="hide" alt="Receipt preview"><span id="pf-empty"><i class="fas fa-cloud-arrow-up"></i><b>Tap to choose a photo or screenshot</b><small>Clear picture of the bank receipt or transfer screen</small></span></label></div>
      <p class="hint">Your payment shows as <b>waiting for approval</b> until the school confirms the money. It is added to your fees after approval.</p>
      <button class="btn btn-primary btn-block" id="pf-go" type="submit"><i class="fas fa-paper-plane"></i> Send for approval</button></form>` : ""}`;
  payFile = ""; $("#pay-modal").classList.add("active");
  const sel = $("#pf-item"); if (!sel) return;
  const sync = () => { const o = opts.find((x) => x.key === sel.value); $("#pf-amt").value = o.avail > 0 ? o.avail : ""; $("#pf-avail").textContent = `Balance owing: ${money(o.balance)}.` + (o.avail < o.balance ? ` ${money(o.balance - o.avail)} of it is already waiting for approval.` : ""); };
  sel.onchange = sync; sync();
  $("#pf-file").onchange = async (e) => { const f = e.target.files[0]; if (!f) return;
    try { let url = await fileToDataURL(f, 1100); if (url.length > 700000) url = await fileToDataURL(f, 800); payFile = url; $("#pf-prev").src = url; $("#pf-prev").classList.remove("hide"); $("#pf-empty").classList.add("hide"); }
    catch (err) { console.error(err); toast("That file is not a picture. Please choose a photo or screenshot.", "error"); } };
  $("#pay-form").addEventListener("submit", async () => {
    const say = (t) => { const m = $("#pay-msg"); m.className = "alert error"; m.innerHTML = `<i class="fas fa-circle-exclamation"></i><span>${t}</span>`; m.scrollIntoView({ block: "nearest" }); };
    const o = opts.find((x) => x.key === sel.value), amt = Math.round(Number($("#pf-amt").value) * 100) / 100;
    if (!(amt > 0)) return say("Enter the amount you sent.");
    if (amt > o.avail + 0.001) return say(o.avail > 0 ? `The most you can pay for this is ${money(o.avail)}.` : "This is already covered by a payment waiting for approval.");
    const bad = checkPayment(o.sl, o.scope, o.term, amt); if (bad) return say(bad);
    if (!payFile) return say("Please upload your payment receipt.");
    const btn = $("#pf-go"); btn.disabled = true; btn.innerHTML = '<span class="loader" style="width:18px;height:18px;border-width:2px"></span> Sending…';
    try {
      const rec = { studentId: sid, student: student.name, class: student.class || "", session: o.sl.session, scope: o.scope, term: o.term, amount: amt, date: $("#pf-date").value, reference: $("#pf-ref").value.trim(), image: payFile, status: "pending", createdAt: new Date().toISOString() };
      const ref = await addDoc(collection(db, "payment_proofs"), rec); proofs.push({ id: ref.id, ...rec });
      renderProofs(); $("#pay-modal").classList.remove("active"); toast("Sent. The school will confirm your payment soon.");
    } catch (err) { console.error(err); say(err.code === "permission-denied" ? "The school has not switched on online payments yet. Please tell the school office." : "Could not send. Check your internet and try again."); btn.disabled = false; btn.innerHTML = '<i class="fas fa-paper-plane"></i> Send for approval'; }
  });
}
$("#pay-open").onclick = openPay;

/* ---------- Documents ---------- */
const docCard = (i) => { const t = terms[i]; return reportCardHTML({ student: { ...student, class: t.className || student.class }, marks: t.marks, totalScore: t.totalScore, average: t.average, tier: t.tier }, { session: t.session, term: t.term, nextTerm: "", classSize: 0, qr: "" }); };
const statementDoc = () => statementHTML(led, { code: `ST-${code.slice(3)}-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}`, qr: "" });
function examBanner() {
  const xm = pickExam(exams, student.class); if (!xm) return "";
  const c = termCleared(student, xm, { structures, payments, discounts });
  return `<div class="xm-ban ${c.ok ? "open" : "shut"}"><span class="xm-ic"><i class="fas ${c.ok ? "fa-ticket" : "fa-lock"}"></i></span>
    <div class="xm-tx"><small>Exam notice · ${esc(xm.term)}, ${esc(xm.session)}</small><b>${esc(xm.title || "Examination")}</b><p><i class="fas fa-calendar-days"></i> ${esc(period(xm))}${xm.time ? ` · report by ${esc(timeText(xm.time))}` : ""}${xm.venue ? ` · ${esc(xm.venue)}` : ""}</p>
      ${c.ok ? "" : `<p class="xm-lock">Your exam card unlocks when the ${esc(xm.term)} fee is paid. Balance: <b>${money(c.owing)}</b></p>`}</div>
    ${c.ok ? '<button class="btn btn-accent" data-exam type="button"><i class="fas fa-print"></i> Exam card</button>' : '<a class="btn btn-ghost" href="#fees"><i class="fas fa-wallet"></i> Pay fees</a>'}</div>`;
}
async function examCard() {
  const xm = pickExam(exams, student.class); if (!xm) return;
  if (!termCleared(student, xm, { structures, payments, discounts }).ok) return toast("Pay the term fee to unlock your exam card", "error");
  let qr = ""; const c = examCardCode(sid, xm);
  try { if ((await getDoc(doc(db, "verifications", c))).exists()) qr = await qrDataURL(`${VERIFY_BASE}?v=${encodeURIComponent(c)}`, 200); } catch (e) { console.warn(e); }
  openDoc("Exam card", examSheets([{ ...student, idCode: code, qr }], xm));
}
const receiptDoc = (p) => buildReceipt({ receiptNo: p.receiptNo, student: p.student, studentId: p.studentId, class: p.class, method: p.method, balanceAfter: p.balanceAfter, amount: p.amount, date: p.date, session: p.session, purpose: `School fees · ${p.scope === "session" ? "Whole session " + p.session : p.term + ", " + p.session}${p.balanceAfter > 0 ? " (part payment)" : ""}` }, { register: false });
let docHTML = "", docLandscape = false;
async function openDoc(title, html, landscape = false) {
  docHTML = html; docLandscape = landscape; $("#doc-title").textContent = title;
  $("#doc-modal").classList.add("active"); mountPreview($("#doc-stage"), html, landscape);
}
$("#doc-print").onclick = () => printHTML(docHTML, { landscape: docLandscape });

document.addEventListener("click", async (e) => {
  if (e.target.closest("[data-exam]")) return examCard();
  const t = e.target.closest("[data-term]"); if (t) return showTerm(+t.dataset.term);
  const c = e.target.closest("[data-card]"); if (c) { const i = +c.dataset.card; return openDoc(`Report card · ${terms[i].term}, ${terms[i].session}`, docCard(i)); }
  const cp = e.target.closest("[data-card-print]"); if (cp) return printHTML(docCard(+cp.dataset.cardPrint));
  const cpy = e.target.closest("[data-copy]"); if (cpy) { try { await navigator.clipboard.writeText(cpy.dataset.copy); toast("Account number copied"); } catch (x) { toast("Press and hold the number to copy it"); } return; }
  const pi = e.target.closest("[data-proof-img]"); if (pi) { const p = proofs.find((x) => x.id === pi.dataset.proofImg); if (p) { $("#img-title").textContent = `Receipt you uploaded · ${money(p.amount)}`; $("#img-stage").innerHTML = `<img src="${p.image}" alt="Uploaded receipt">`; $("#img-modal").classList.add("active"); } return; }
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
  const h = (location.hash || "#home").slice(1), tab = ["home", "results", "fees", "me", ...(idcfg ? ["idcard"] : [])].includes(h) ? h : "home";
  if (tab === "idcard") loadIdCard();
  $$(".tab").forEach((x) => x.classList.toggle("hide", x.id !== "tab-" + tab));
  $$(".sp-nav a").forEach((a) => a.classList.toggle("on", a.dataset.tab === tab));
  document.title = `${{ home: "Home", results: "Results", fees: "Fees", me: "Profile", idcard: "ID Card" }[tab]} · ${state.school.name}`;
  scrollTo({ top: 0 });
}
addEventListener("hashchange", route); route();
$("#boot").classList.add("hide"); $("#sp").classList.remove("hide"); document.body.classList.add("ready");

/* Guided tour (first visit, then on request) */
{
  const ctx = () => ({ key: `da_tour_stu_v1_${sid}`, name: student.name, hasId: !!idcfg, hasExam: !!document.querySelector(".xm-ban") });
  const start = () => import("../tour-student.js").then((m) => m.startStudentTour(ctx()));
  $("#tour-btn").onclick = start; $("#tour-btn2").onclick = start;
  import("../tour-student.js").then((m) => m.maybeAutoStartStudent(ctx())).catch(() => {});
}
