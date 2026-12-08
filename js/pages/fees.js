import { initPage, state, $, $$, esc, money, toast, optionsHTML, printHTML, mountPreview, openModal } from "../core.js";
import { db, collection, getDocs, setDoc, doc } from "../firebase.js";
import { buildReceipt } from "../receipt.js";
import { loadFeeData, sessionLedger, studentLedger, checkPayment, recordPayment, saveDiscount, statusOf, STATUS, structId, termsOf, idCode, showLoadError } from "../fees-lib.js";
import { buildStatement, buildRevenue } from "../fees-print.js";

await initPage("fees", "Fees & Payments");

const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const METHODS = ["Cash", "Bank transfer", "POS", "Cheque", "Other"];
const S = { students: [], data: { structures: [], payments: [], discounts: [] }, student: null, session: state.activeSession, sel: null };
const chip = (k, text) => { const [t, c, ic] = STATUS[k] || ["", "", ""]; return `<span class="fs-chip ${c}"><i class="fas ${ic}"></i> ${text || t}</span>`; };

async function refresh() { S.data = await loadFeeData(); recordPayment.data = S.data; }
async function boot() {
  const snap = await getDocs(collection(db, "students"));
  S.students = snap.docs.map((d) => ({ id: d.id, ...d.data(), name: d.data().name || "", class: d.data().class || "" })).sort((a, b) => a.name.localeCompare(b.name));
  await refresh();
}
try { await boot(); }
catch (err) { showLoadError($("#page-content"), err); await new Promise(() => {}); }   // stop here: nothing below can work without the records

/* ---------- Tabs ---------- */
function showTab(t) {
  $$(".fee-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
  $$(".tab").forEach((x) => x.classList.toggle("hide", x.id !== "tab-" + t));
  if (t === "accounts") renderAccounts(); if (t === "setup") renderSetup(); if (t === "revenue") renderRevenue();
}
$$(".fee-tabs button").forEach((b) => (b.onclick = () => showTab(b.dataset.tab)));

/* =====================  TAKE PAYMENT  ===================== */
const sessNames = () => state.sessions.map((s) => s.name);
function search() {
  const q = $("#p-search").value.trim().toLowerCase(), box = $("#p-results");
  if (!q) { box.innerHTML = ""; return; }
  const parts = q.split(/\s+/), hit = S.students.filter((s) => parts.every((p) => s.name.toLowerCase().includes(p))).slice(0, 8);
  box.innerHTML = hit.length ? hit.map((s) => { const o = studentLedger(s, S.data).outstanding; return `<button class="res" data-id="${s.id}"><span class="av">${s.photo ? `<img src="${s.photo}" alt="">` : esc(s.name[0] || "?")}</span><span class="rn"><b>${esc(s.name)}</b><small>${esc(s.class)} · ${idCode(s.id)}</small></span>${o > 0 ? `<span class="fs-chip red">${money(o)}</span>` : ""}</button>`; }).join("") : '<div class="hint pad">No student found with that name.</div>';
}
$("#p-search").oninput = search;
$("#p-results").onclick = (e) => { const b = e.target.closest(".res"); if (b) pick(S.students.find((s) => s.id === b.dataset.id)); };

function pick(stu, session) {
  S.student = stu; S.session = session || S.session || state.activeSession; S.sel = null;
  $("#p-results").innerHTML = ""; $("#p-search").value = "";
  renderPay();
  $("#p-main").scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderPay() {
  const stu = S.student; if (!stu) return;
  const full = studentLedger(stu, S.data), sl = sessionLedger(stu.id, stu.class, S.session, S.data);
  const card = $("#p-student"); card.classList.remove("hide");
  card.innerHTML = `<div class="stu-hero"><span class="av lg">${stu.photo ? `<img src="${stu.photo}" alt="">` : esc(stu.name[0] || "?")}</span><div><h3 style="margin:0">${esc(stu.name)}</h3><p class="hint">${esc(stu.class)} · ${idCode(stu.id)}</p></div></div>
    <div class="mini-sum"><div><small>All-time paid</small><b>${money(full.paid)}</b></div><div class="${full.outstanding > 0 ? "bad" : "good"}"><small>All-time outstanding</small><b>${money(full.outstanding)}</b></div></div>
    <div class="btn-row"><a class="btn btn-soft btn-sm" href="student-fees.html?id=${stu.id}" target="_blank" rel="noopener"><i class="fas fa-clock-rotate-left"></i> Payment history <i class="fas fa-arrow-up-right-from-square"></i></a><button class="btn btn-ghost btn-sm" id="p-stmt"><i class="fas fa-print"></i> Statement</button></div>`;
  const items = [...sl.terms.map((t) => itemCard(t, sl)), sl.sessionItem.fee > 0 ? itemCard(sl.sessionItem, sl) : ""].join("");
  $("#p-main").innerHTML = `<div class="pm-head"><div><h3 style="margin:0"><i class="fas fa-receipt"></i> Fees for ${esc(S.session)}</h3><p class="hint">Class: <b>${esc(sl.class)}</b>${sl.mode === "session" ? " · paying the whole session" : sl.mode === "term" ? " · paying by term" : ""}</p></div>
    <select class="select" id="p-session">${optionsHTML(sessNames(), S.session)}</select></div>
    ${!sl.hasStructure ? `<div class="alert error"><i class="fas fa-triangle-exclamation"></i><span>No fee has been set for <b>${esc(sl.class)}</b> in ${esc(S.session)}. Go to <a href="#" id="go-setup"><b>Fee setup</b></a> first.</span></div>` : ""}
    <div class="sess-sum"><div><small>Fees (after discount)</small><b>${money(sl.due)}</b></div><div><small>Paid</small><b>${money(sl.paid)}</b></div><div class="${sl.outstanding > 0 ? "bad" : "good"}"><small>Balance</small><b>${money(sl.outstanding)}</b></div></div>
    ${sl.saving > 0 ? `<div class="alert ok"><i class="fas fa-piggy-bank"></i><span>Paying the <b>whole session</b> at once saves <b>${money(sl.saving)}</b> compared with paying termly.</span></div>` : ""}
    <div class="items">${items}</div><div id="p-form"></div>`;
  if (!S.sel) { const first = sl.mode === "session" ? sl.sessionItem : [...sl.terms].find((t) => !t.blocked && t.fee > 0 && t.balance > 0); S.sel = first && first.balance > 0 ? { scope: first.scope, term: first.term } : null; }
  markSel(); renderForm();
  $("#p-stmt").onclick = () => printStatement(stu);
  const gs = $("#go-setup"); if (gs) gs.onclick = (e) => { e.preventDefault(); showTab("setup"); };
}

function itemCard(it, sl) {
  const k = it.scope === "session" ? (it.blocked ? "none" : statusOf(it)) : statusOf(it);
  const covered = it.scope === "term" && it.covered, blocked = it.blocked && it.scope === "session";
  const pct = it.due > 0 ? Math.min(100, Math.round((it.paid / it.due) * 100)) : 0, payable = !it.blocked && it.fee > 0 && it.balance > 0 && !(it.scope === "session" && !it.available);
  const status = covered ? '<span class="fs-chip blue"><i class="fas fa-layer-group"></i> In session payment</span>' : blocked ? '<span class="fs-chip"><i class="fas fa-lock"></i> Paying by term</span>' : it.fee <= 0 ? chip("none") : chip(k);
  const d = it.discountRec;
  return `<div class="fee-item ${k} ${it.scope}" data-key="${esc(it.key)}"><div class="fi-top"><b>${it.scope === "session" ? '<i class="fas fa-calendar-check"></i> ' : ""}${esc(it.label)}</b>${status}</div>
    ${it.fee > 0 ? `<div class="fi-nums"><div><small>Fee</small><b>${money(it.fee)}</b></div>${it.discount ? `<div><small>Discount</small><b class="good">-${money(it.discount)}</b></div>` : ""}<div><small>Paid</small><b>${money(it.paid)}</b></div><div><small>Balance</small><b class="${it.balance > 0 && !blocked ? "bad" : ""}">${blocked ? "-" : money(it.balance)}</b></div></div>
    <div class="meter"><i style="width:${blocked ? 0 : pct}%"></i></div>${d ? `<p class="hint"><i class="fas fa-tag"></i> Discount: ${d.type === "percent" ? d.value + "%" : money(d.value)}${d.reason ? " · " + esc(d.reason) : ""}</p>` : ""}
    <div class="fi-act">${payable ? `<button class="btn btn-primary btn-sm" data-pick="${esc(it.key)}"><i class="fas fa-hand-holding-dollar"></i> Pay</button>` : ""}${!blocked && !covered ? `<button class="btn btn-ghost btn-sm" data-disc="${esc(it.key)}"><i class="fas fa-tag"></i> Discount</button>` : ""}</div>
    <div class="disc-form hide" data-df="${esc(it.key)}"><div class="form-grid cols-3"><div class="field"><label>Type</label><select class="select" data-dt><option value="amount"${d?.type === "amount" ? " selected" : ""}>Amount (₦)</option><option value="percent"${d?.type === "percent" ? " selected" : ""}>Percent (%)</option></select></div><div class="field"><label>Value</label><input class="input" type="number" min="0" step="any" inputmode="decimal" data-dv value="${d ? d.value : ""}"></div><div class="field"><label>Reason</label><input class="input" data-dr placeholder="e.g. Staff child" value="${esc(d?.reason || "")}"></div></div><div class="btn-row"><button class="btn btn-primary btn-sm" data-dsave="${esc(it.key)}">Save discount</button>${d ? `<button class="btn btn-danger-soft btn-sm" data-dremove="${esc(it.key)}">Remove</button>` : ""}</div></div>` : `<p class="hint">${it.scope === "term" ? "No fee set for this term." : ""}</p>`}</div>`;
}

const findItem = (key) => { const sl = sessionLedger(S.student.id, S.student.class, S.session, S.data); return key === "session" ? sl.sessionItem : sl.terms.find((t) => t.key === key); };
function markSel() { $$(".fee-item").forEach((x) => x.classList.toggle("sel", !!S.sel && x.dataset.key === (S.sel.scope === "session" ? "session" : "term:" + S.sel.term))); }

function renderForm() {
  const box = $("#p-form"); if (!box) return;
  if (!S.sel) { box.innerHTML = `<div class="done-note"><i class="fas fa-circle-check"></i> Nothing to pay right now for this session.</div>`; return; }
  const it = findItem(S.sel.scope === "session" ? "session" : "term:" + S.sel.term);
  box.innerHTML = `<form class="pay-form" id="pf"><h4><i class="fas fa-cash-register"></i> Payment for <span>${S.sel.scope === "session" ? "the whole session" : esc(S.sel.term)}</span></h4>
    <div class="form-grid cols-2"><div class="field"><label>Amount (₦)</label><input class="input big" type="number" min="1" step="any" inputmode="decimal" id="pf-amt" value="${it.balance}" required><div class="quick"><button type="button" data-q="1">Full balance</button><button type="button" data-q=".5">Half</button></div></div>
      <div class="field"><label>Date</label><input class="input" type="date" id="pf-date" value="${today()}" required></div>
      <div class="field"><label>Method</label><select class="select" id="pf-method">${optionsHTML(METHODS)}</select></div>
      <div class="field"><label>Note (optional)</label><input class="input" id="pf-note" placeholder="e.g. paid by mother"></div></div>
    <div class="after" id="pf-after"></div>
    <label class="check"><input type="checkbox" id="pf-print" checked> Print the receipt after saving</label>
    <button class="btn btn-primary btn-lg" type="submit" id="pf-go"><i class="fas fa-check"></i> Record payment</button></form>`;
  const upd = () => {
    const amt = Number($("#pf-amt").value) || 0, sl = sessionLedger(S.student.id, S.student.class, S.session, S.data), err = checkPayment(sl, S.sel.scope, S.sel.term, amt);
    const left = Math.max(0, it.balance - amt), after = $("#pf-after");
    after.className = "after " + (err ? "bad" : left > 0 ? "part" : "good");
    after.innerHTML = err ? `<i class="fas fa-circle-exclamation"></i> ${esc(err)}` : left > 0 ? `<i class="fas fa-hourglass-half"></i> Part payment. <b>${money(left)}</b> will remain outstanding on this student's record.` : `<i class="fas fa-circle-check"></i> This clears the balance completely.`;
    $("#pf-go").disabled = !!err;
  };
  $("#pf-amt").oninput = upd; upd();
  $$("[data-q]", box).forEach((b) => (b.onclick = () => { $("#pf-amt").value = Math.round(it.balance * Number(b.dataset.q) * 100) / 100; upd(); }));
  $("#pf").onsubmit = submitPayment;
}

let paying = false;
async function submitPayment(e) {
  e.preventDefault(); if (paying) return;   // a double click can never save twice
  paying = true; const btn = $("#pf-go"); btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving…';
  try {
    const out = await recordPayment({ student: S.student, session: S.session, scope: S.sel.scope, term: S.sel.term, amount: Number($("#pf-amt").value), date: $("#pf-date").value, method: $("#pf-method").value, note: $("#pf-note").value.trim() });
    const print = $("#pf-print").checked;
    toast(`Payment saved · receipt ${out.receipt.receiptNo}`);
    await refresh(); S.sel = null; renderPay();
    if (print) await printHTML(await buildReceipt(out.receipt));
  } catch (err) { console.error(err); toast(err.message || "Could not save the payment", "error"); await refresh(); renderPay(); }
  paying = false;
}

$("#p-main").addEventListener("change", (e) => { if (e.target.id === "p-session") { S.session = e.target.value; S.sel = null; renderPay(); } });
$("#p-main").addEventListener("click", async (e) => {
  const pk = e.target.closest("[data-pick]"), dc = e.target.closest("[data-disc]"), ds = e.target.closest("[data-dsave]"), dr = e.target.closest("[data-dremove]");
  if (pk) { const it = findItem(pk.dataset.pick); S.sel = { scope: it.scope, term: it.term }; markSel(); renderForm(); $("#p-form").scrollIntoView({ behavior: "smooth", block: "center" }); }
  if (dc) $(`[data-df="${CSS.escape(dc.dataset.disc)}"]`).classList.toggle("hide");
  if (ds || dr) {
    const key = (ds || dr).dataset.dsave || (ds || dr).dataset.dremove, f = $(`[data-df="${CSS.escape(key)}"]`), val = dr ? 0 : Number($("[data-dv]", f).value);
    const type = $("[data-dt]", f).value; if (!dr && type === "percent" && val > 100) return toast("A percentage cannot be more than 100", "error");
    try { await saveDiscount({ student: S.student, session: S.session, key, type, value: val, reason: $("[data-dr]", f).value.trim() }); toast(dr || !val ? "Discount removed" : "Discount saved"); await refresh(); renderPay(); }
    catch (err) { console.error(err); toast("Could not save the discount", "error"); }
  }
});

async function printStatement(stu) {
  const t = $("#p-stmt"); try { const { html } = await buildStatement(stu, S.data); printHTML(html, { landscape: true }); } catch (err) { console.error(err); toast("Could not build the statement", "error"); }
}

/* =====================  STUDENT ACCOUNTS  ===================== */
function fillSessions(sel) { sel.innerHTML = optionsHTML(sessNames()); sel.value = state.activeSession || sel.value; }
fillSessions($("#a-session")); $("#a-class").innerHTML = '<option value="All">All classes</option>' + optionsHTML(state.classes);
["a-session", "a-class", "a-status"].forEach((id) => ($("#" + id).onchange = renderAccounts)); $("#a-search").oninput = renderAccounts;

function renderAccounts() {
  const ses = $("#a-session").value, cls = $("#a-class").value, st = $("#a-status").value, q = $("#a-search").value.trim().toLowerCase();
  let list = S.students.filter((s) => (cls === "All" || s.class === cls) && (!q || s.name.toLowerCase().includes(q)));
  let rows = list.map((s) => ({ s, sl: sessionLedger(s.id, s.class, ses, S.data), all: studentLedger(s, S.data) }));
  if (st === "owing") rows = rows.filter((r) => r.all.outstanding > 0);
  if (st === "cleared") rows = rows.filter((r) => r.sl.hasStructure && r.sl.outstanding <= 0);
  if (st === "unpaid") rows = rows.filter((r) => r.sl.hasStructure && r.sl.paid <= 0);
  const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
  $("#a-kpis").innerHTML = [["fa-file-invoice-dollar", "Fees this session", money(sum((r) => r.sl.due)), ""], ["fa-circle-check", "Collected", money(sum((r) => r.sl.paid)), "ok"], ["fa-hourglass-half", "Balance this session", money(sum((r) => r.sl.outstanding)), "red"], ["fa-triangle-exclamation", "All-time outstanding", money(sum((r) => r.all.outstanding)), "red"]].map(([ic, l, v, c]) => `<div class="stat ${c}"><div class="ic"><i class="fas ${ic}"></i></div><small>${l}</small><strong>${v}</strong></div>`).join("");
  $("#a-body").innerHTML = rows.length ? rows.map(({ s, sl, all }) => `<tr><td data-label="Student"><div class="who"><span class="av">${s.photo ? `<img src="${s.photo}" alt="">` : esc(s.name[0] || "?")}</span><b>${esc(s.name)}</b></div></td><td data-label="Class">${esc(s.class)}</td>
    <td class="r" data-label="Fees">${sl.hasStructure ? money(sl.due) : '<span class="hint">no fee set</span>'}</td><td class="r" data-label="Paid">${money(sl.paid)}</td><td class="r" data-label="Balance"><b class="${sl.outstanding > 0 ? "bad" : "good"}">${money(sl.outstanding)}</b></td>
    <td class="r" data-label="All-time outstanding">${all.outstanding > 0 ? `<span class="fs-chip red">${money(all.outstanding)}</span>` : '<span class="fs-chip ok">Cleared</span>'}</td>
    <td class="end" data-label=""><button class="btn btn-primary btn-sm" data-pay="${s.id}"><i class="fas fa-hand-holding-dollar"></i> Pay</button> <a class="btn btn-soft btn-sm" target="_blank" rel="noopener" href="student-fees.html?id=${s.id}"><i class="fas fa-clock-rotate-left"></i> History</a> <button class="icon-btn" data-stmt="${s.id}" title="Print statement"><i class="fas fa-print"></i></button></td></tr>`).join("")
    : '<tr><td colspan="7"><div class="empty"><i class="fas fa-users"></i>No students match.</div></td></tr>';
}
$("#a-body").onclick = async (e) => {
  const p = e.target.closest("[data-pay]"), m = e.target.closest("[data-stmt]");
  if (p) { showTab("pay"); pick(S.students.find((s) => s.id === p.dataset.pay), $("#a-session").value); }
  if (m) { try { const { html } = await buildStatement(S.students.find((s) => s.id === m.dataset.stmt), S.data); printHTML(html, { landscape: true }); } catch (err) { console.error(err); toast("Could not build the statement", "error"); } }
};

/* =====================  FEE SETUP  ===================== */
fillSessions($("#s-session"));
function renderSetup() {
  const ses = $("#s-session").value, terms = termsOf(ses);
  const others = sessNames().filter((n) => n !== ses && S.data.structures.some((x) => x.session === n));
  $("#s-copy").innerHTML = '<option value="">Choose a session…</option>' + optionsHTML(others);
  $("#s-grid").innerHTML = state.classes.map((c) => { const st = S.data.structures.find((x) => x.session === ses && x.class === c);
    return `<div class="card setup-card" data-class="${esc(c)}"><h3><i class="fas fa-layer-group"></i> ${esc(c)}</h3><div class="form-grid cols-2">${terms.map((t) => `<div class="field"><label>${esc(t)}</label><input class="input" type="number" min="0" step="any" inputmode="decimal" data-t="${esc(t)}" value="${st?.terms?.[t] || ""}" placeholder="0"></div>`).join("")}<div class="field span2"><label>Whole session (optional)</label><input class="input" type="number" min="0" step="any" inputmode="decimal" data-sf value="${st?.sessionFee || ""}" placeholder="0"></div></div><p class="hint sum-line"></p></div>`; }).join("")
    || '<div class="card"><div class="empty"><i class="fas fa-layer-group"></i>Add classes in Settings first.</div></div>';
  $$(".setup-card").forEach(sumLine);
}
function sumLine(card) {
  const t = $$("[data-t]", card).reduce((a, i) => a + (Number(i.value) || 0), 0), sf = Number($("[data-sf]", card).value) || 0;
  $(".sum-line", card).innerHTML = `Terms total: <b>${money(t)}</b>${sf && t ? ` · whole-session price ${sf < t ? `saves <b class="good">${money(t - sf)}</b>` : sf > t ? `is <b class="bad">${money(sf - t)} more</b> than termly` : "equals termly"}` : ""}`;
}
$("#s-grid").oninput = (e) => { const c = e.target.closest(".setup-card"); if (c) sumLine(c); };
$("#s-session").onchange = renderSetup;
$("#s-copy").onchange = (e) => {
  const from = e.target.value; if (!from) return; const ft = termsOf(from), tt = termsOf($("#s-session").value);
  $$(".setup-card").forEach((card) => { const st = S.data.structures.find((x) => x.session === from && x.class === card.dataset.class);
    $$("[data-t]", card).forEach((inp, i) => (inp.value = st?.terms?.[ft[i]] || "")); $("[data-sf]", card).value = st?.sessionFee || ""; sumLine(card); });
  toast("Amounts copied. Check them, then press Save fees.");
};
$("#s-save").onclick = async () => {
  const ses = $("#s-session").value, btn = $("#s-save"); btn.disabled = true; let n = 0;
  try {
    for (const card of $$(".setup-card")) {
      const cls = card.dataset.class, terms = {}; $$("[data-t]", card).forEach((i) => (terms[i.dataset.t] = Number(i.value) || 0));
      const sessionFee = Number($("[data-sf]", card).value) || 0, had = S.data.structures.some((x) => x.session === ses && x.class === cls);
      if (!had && !sessionFee && !Object.values(terms).some(Boolean)) continue;
      await setDoc(doc(db, "fee_structures", structId(ses, cls)), { session: ses, class: cls, terms, sessionFee, updatedAt: new Date().toISOString(), by: state.user?.email || "" }); n++;
    }
    await refresh(); toast(n ? `Fees saved for ${n} class${n > 1 ? "es" : ""}` : "Nothing to save");
  } catch (err) { console.error(err); toast("Could not save the fees", "error"); }
  btn.disabled = false;
};

/* =====================  REVENUE  ===================== */
fillSessions($("#r-session")); $("#r-class").innerHTML = '<option value="All">All classes</option>' + optionsHTML(state.classes);
function fillScope() { const ses = $("#r-session").value; $("#r-scope").innerHTML = `<option value="all">All payments</option>${termsOf(ses).map((t) => `<option value="${esc(t)}">${esc(t)} fees only</option>`).join("")}<option value="session">Whole-session fees only</option>`; }
fillScope();
$("#r-session").onchange = () => { fillScope(); renderRevenue(); };
["r-scope", "r-class", "r-from", "r-to"].forEach((id) => ($("#" + id).onchange = renderRevenue));

function revenueData() {
  const session = $("#r-session").value, scope = $("#r-scope").value, cls = $("#r-class").value, from = $("#r-from").value, to = $("#r-to").value;
  const rows = S.data.payments.filter((p) => p.session === session && (cls === "All" || p.class === cls) && (scope === "all" || (scope === "session" ? p.scope === "session" : p.scope === "term" && p.term === scope)) && (!from || p.date >= from) && (!to || p.date <= to));
  const showExpected = scope === "all" && !from && !to;
  const classes = (cls === "All" ? state.classes : [cls]);
  const byClass = classes.map((c) => {
    const stu = S.students.filter((s) => s.class === c), led = stu.map((s) => sessionLedger(s.id, s.class, session, S.data)), mine = rows.filter((p) => p.class === c);
    return { class: c, students: stu.length, count: mine.length, collected: mine.reduce((a, p) => a + Number(p.amount), 0), expected: led.reduce((a, l) => a + l.due, 0), discount: led.reduce((a, l) => a + l.discount, 0), outstanding: led.reduce((a, l) => a + l.outstanding, 0) };
  }).filter((c) => c.count || (showExpected && c.expected > 0));
  const known = new Set(classes); const stray = rows.filter((p) => !known.has(p.class));   // payments from a class that no longer exists
  if (stray.length) byClass.push({ class: "Other / moved", students: 0, count: stray.length, collected: stray.reduce((a, p) => a + Number(p.amount), 0), expected: 0, discount: 0, outstanding: 0 });
  const mm = {}; rows.forEach((p) => { const k = p.method || "Cash"; (mm[k] ||= { method: k, count: 0, amount: 0 }); mm[k].count++; mm[k].amount += Number(p.amount); });
  const total = rows.reduce((a, p) => a + Number(p.amount), 0), scopeLabel = scope === "all" ? "All fees" : scope === "session" ? "Whole-session fees" : scope;
  return { title: `${cls === "All" ? "All classes" : cls} · ${scopeLabel}`, className: cls === "All" ? "All classes" : cls, session, scopeLabel, rows, byClass, byMethod: Object.values(mm).sort((a, b) => b.amount - a.amount), total, showExpected, outstanding: byClass.reduce((a, c) => a + c.outstanding, 0), period: from || to ? `${from || "start"} to ${to || "today"}` : "All dates" };
}
function renderRevenue() {
  const r = revenueData(), by = (k) => r.byMethod.find((m) => m.method === k)?.amount || 0;
  $("#r-kpis").innerHTML = [["fa-sack-dollar", "Total collected", money(r.total), "ok"], ["fa-receipt", "Payments", r.rows.length, ""], r.showExpected ? ["fa-hourglass-half", "Still outstanding", money(r.outstanding), "red"] : ["fa-money-bill-wave", "Average payment", money(r.rows.length ? r.total / r.rows.length : 0), ""], ["fa-building-columns", "Transfers / POS", money(by("Bank transfer") + by("POS")), ""]].map(([ic, l, v, c]) => `<div class="stat ${c}"><div class="ic"><i class="fas ${ic}"></i></div><small>${l}</small><strong>${v}</strong></div>`).join("");
  $("#r-head").innerHTML = r.showExpected ? "<tr><th>Class</th><th class='r'>Students</th><th class='r'>Fees billed</th><th class='r'>Discounts</th><th class='r'>Collected</th><th class='r'>Outstanding</th><th class='r'>Collected %</th></tr>" : "<tr><th>Class</th><th class='r'>Payments</th><th class='r'>Collected</th></tr>";
  $("#r-body").innerHTML = r.byClass.length ? r.byClass.map((c) => r.showExpected
    ? `<tr><td data-label="Class"><b>${esc(c.class)}</b></td><td class="r" data-label="Students">${c.students}</td><td class="r" data-label="Fees billed">${money(c.expected + c.discount)}</td><td class="r" data-label="Discounts">${c.discount ? "-" + money(c.discount) : "-"}</td><td class="r" data-label="Collected"><b class="good">${money(c.collected)}</b></td><td class="r" data-label="Outstanding"><b class="${c.outstanding > 0 ? "bad" : "good"}">${money(c.outstanding)}</b></td><td class="r" data-label="Collected %">${c.expected ? Math.round((c.collected / c.expected) * 100) : 0}%</td></tr>`
    : `<tr><td data-label="Class"><b>${esc(c.class)}</b></td><td class="r" data-label="Payments">${c.count}</td><td class="r" data-label="Collected"><b class="good">${money(c.collected)}</b></td></tr>`).join("")
    : '<tr><td colspan="7"><div class="empty"><i class="fas fa-chart-column"></i>No payments match these filters.</div></td></tr>';
  $("#r-note").innerHTML = r.showExpected ? "Outstanding is what is still owed for this session as of today." : "Outstanding is hidden when you filter by one fee type or by dates, because it only makes sense for a whole session.";
}
let lastRevenue = "";
async function revHTML() { try { const r = revenueData(); if (!r.rows.length) { toast("There are no payments to print for these filters", "error"); return ""; } return (lastRevenue = await buildRevenue(r)); } catch (err) { console.error(err); toast("Could not build the statement", "error"); return ""; } }
$("#r-print").onclick = async () => { const h = await revHTML(); if (h) printHTML(h, { landscape: true }); };
$("#r-prev").onclick = async () => { const h = await revHTML(); if (h) { openModal("doc-modal"); mountPreview($("#doc-stage"), h, true); } };
$("#doc-print").onclick = () => lastRevenue && printHTML(lastRevenue, { landscape: true });

/* ---------- start ---------- */
const wanted = new URLSearchParams(location.search).get("pay");
if (wanted) { const s = S.students.find((x) => x.id === wanted); if (s) pick(s); }
