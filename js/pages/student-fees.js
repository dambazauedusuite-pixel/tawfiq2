import { initPage, state, $, $$, esc, money, toast, printHTML, softDelete, demoURL } from "../core.js";
import { db, collection, getDocs, getDoc, doc, updateDoc, query, where } from "../firebase.js";
import { buildReceipt, setReceiptStatus } from "../receipt.js";
import { loadFeeData, studentLedger, statusOf, STATUS, idCode, showLoadError } from "../fees-lib.js";
import { buildStatement } from "../fees-print.js";

await initPage("student-fees", "Payment history");
const root = $("#sf-root"), id = new URLSearchParams(location.search).get("id");
const dt = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "");
const chip = (k, text) => { const [t, c, ic] = STATUS[k]; return `<span class="fs-chip ${c}"><i class="fas ${ic}"></i> ${text || t}</span>`; };

let student, data;
async function load() {
  const snap = id ? await getDoc(doc(db, "students", id)) : null;
  if (!snap?.exists()) { root.innerHTML = '<div class="card"><div class="empty"><i class="fas fa-user-slash"></i>Student not found.<a class="btn btn-primary" href="fees.html">Back to Fees &amp; Payments</a></div></div>'; return false; }
  student = { id, ...snap.data() }; data = await loadFeeData();
  if (!student.feeStartSession) {            // remember where this student's fees begin so old balances never disappear
    const used = [...data.payments.filter((p) => p.studentId === id), ...data.discounts.filter((d) => d.studentId === id)].map((x) => x.session).sort();
    student.feeStartSession = used[0] || state.activeSession;
    try { await updateDoc(doc(db, "students", id), { feeStartSession: student.feeStartSession }); } catch (e) { console.warn(e); }
  }
  return true;
}

function termCard(it) {
  const covered = it.covered, blocked = it.blocked && it.scope === "session", k = blocked ? "none" : statusOf(it), pct = it.due > 0 ? Math.min(100, Math.round((it.paid / it.due) * 100)) : 0;
  const status = covered ? '<span class="fs-chip blue"><i class="fas fa-layer-group"></i> In session payment</span>' : blocked ? '<span class="fs-chip"><i class="fas fa-lock"></i> Paying by term</span>' : it.fee <= 0 ? chip("none") : chip(k);
  return `<div class="fee-item ${k} ${it.scope}"><div class="fi-top"><b>${it.scope === "session" ? '<i class="fas fa-calendar-check"></i> ' : ""}${esc(it.label)}</b>${status}</div>
    ${it.fee > 0 ? `<div class="fi-nums"><div><small>Fee</small><b>${money(it.fee)}</b></div>${it.discount ? `<div><small>Discount</small><b class="good">-${money(it.discount)}</b></div>` : ""}<div><small>Paid</small><b>${money(it.paid)}</b></div><div><small>Balance</small><b class="${it.balance > 0 && !blocked ? "bad" : ""}">${blocked ? "-" : money(it.balance)}</b></div></div><div class="meter"><i style="width:${blocked ? 0 : pct}%"></i></div>${it.discountRec ? `<p class="hint"><i class="fas fa-tag"></i> ${it.discountRec.type === "percent" ? it.discountRec.value + "%" : money(it.discountRec.value)} discount${it.discountRec.reason ? " · " + esc(it.discountRec.reason) : ""}</p>` : ""}` : '<p class="hint">No fee set.</p>'}</div>`;
}

function render() {
  const led = studentLedger(student, data), names = state.sessions.map((s) => s.name).sort();
  const sessions = [...led.sessions].reverse();
  root.innerHTML = `
    <div class="sf-hero"><div class="sf-id"><div class="sf-photo">${student.photo ? `<img src="${student.photo}" alt="">` : esc((student.name || "?")[0])}</div><div><h2>${esc(student.name)}</h2><p>${esc(student.class || "")} · ${idCode(id)}${student.guardian ? " · Guardian: " + esc(student.guardian) : ""}</p>
      <div class="sf-actions"><a class="btn btn-sm pri" href="fees.html?pay=${id}"><i class="fas fa-hand-holding-dollar"></i> Take payment</a><button class="btn btn-sm" id="sf-print"><i class="fas fa-print"></i> Print statement</button><button class="btn btn-sm" id="sf-close"><i class="fas fa-xmark"></i> Close tab</button></div></div></div></div>
    <div class="sf-tot"><div><small>Total fees</small><b>${money(led.due)}</b></div><div><small>Total paid</small><b class="good">${money(led.paid)}</b></div><div><small>Discounts given</small><b>${money(led.discount)}</b></div><div class="out ${led.outstanding > 0 ? "" : "clear"}"><small>Outstanding</small><b>${money(led.outstanding)}</b></div></div>
    <div class="sf-note"><span><i class="fas fa-circle-info"></i> Fees are counted from <b>${esc(led.from)}</b>. Unpaid balances from earlier sessions stay here until they are paid.</span><select class="select" id="sf-from" aria-label="Fees start from session">${names.map((n) => `<option${n === led.from ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></div>
    ${sessions.map((sl) => {
      const ok = sl.hasStructure && sl.outstanding <= 0, open = sl.session === state.activeSession || sl.outstanding > 0;
      return `<details class="sf-sess"${open ? " open" : ""}><summary><h3>${esc(sl.session)} <small class="hint">· ${esc(sl.class)}</small></h3><div class="sf-sum"><span>Fees <b>${money(sl.due)}</b></span><span>Paid <b class="good">${money(sl.paid)}</b></span><span>Balance <b class="${sl.outstanding > 0 ? "bad" : "good"}">${money(sl.outstanding)}</b></span></div>${!sl.hasStructure ? '<span class="fs-chip">No fee set</span>' : ok ? '<span class="fs-chip ok"><i class="fas fa-circle-check"></i> Cleared</span>' : sl.paid > 0 ? '<span class="fs-chip warn"><i class="fas fa-circle-half-stroke"></i> Part paid</span>' : '<span class="fs-chip red"><i class="fas fa-circle-exclamation"></i> Unpaid</span>'}<i class="fas fa-chevron-down caret"></i></summary>
        <div class="sf-body">${sl.hasStructure ? `<div class="sf-terms">${sl.terms.map(termCard).join("")}${sl.sessionItem.fee > 0 ? termCard(sl.sessionItem) : ""}</div>` : '<p class="hint" style="margin:1rem 0">No fee has been set for this class in this session.</p>'}
        <div class="sf-h">Payments (${sl.payments.length})</div>
        ${sl.payments.length ? [...sl.payments].reverse().map((p) => `<div class="sf-pay"><span class="dot"><i class="fas fa-check"></i></span><div class="info"><b>${p.scope === "session" ? "Whole session fee" : esc(p.term) + " fee"}</b><small>${dt(p.date)} · ${esc(p.method || "Cash")} · <span class="mono">${esc(p.receiptNo)}</span>${p.note ? " · " + esc(p.note) : ""}</small></div><div class="amt">${money(p.amount)}<small>${p.balanceAfter > 0 ? "balance " + money(p.balanceAfter) : "cleared"}</small></div><button class="icon-btn" data-rc="${p.id}" title="Reprint receipt"><i class="fas fa-print"></i></button><button class="icon-btn danger" data-void="${p.id}" title="Cancel this payment"><i class="fas fa-ban"></i></button></div>`).join("") : '<p class="hint">No payment yet.</p>'}</div></details>`;
    }).join("") || '<div class="card"><div class="empty"><i class="fas fa-receipt"></i>No sessions to show yet.</div></div>'}`;
  $("#sf-close").onclick = () => { window.close(); if (!window.closed) location.href = demoURL("fees.html"); };
  $("#sf-print").onclick = async (e) => { const b = e.currentTarget; b.disabled = true; try { const { html } = await buildStatement(student, data); printHTML(html, { landscape: true }); } catch (err) { console.error(err); toast("Could not build the statement", "error"); } b.disabled = false; };
  $("#sf-from").onchange = async (e) => { try { await updateDoc(doc(db, "students", id), { feeStartSession: e.target.value }); student.feeStartSession = e.target.value; toast("Fee start session updated"); render(); } catch (err) { console.error(err); toast("Could not update", "error"); } };
}

root.addEventListener("click", async (e) => {
  const rc = e.target.closest("[data-rc]"), vd = e.target.closest("[data-void]");
  const find = (pid) => data.payments.find((p) => p.id === pid);
  if (rc) { const p = find(rc.dataset.rc); printHTML(await buildReceipt({ receiptNo: p.receiptNo, student: p.student, studentId: p.studentId, class: p.class, method: p.method, balanceAfter: p.balanceAfter, amount: p.amount, date: p.date, session: p.session, purpose: `School fees · ${p.scope === "session" ? "Whole session " + p.session : p.term + ", " + p.session}${p.balanceAfter > 0 ? " (part payment)" : ""}` })); }
  if (vd) {
    const p = find(vd.dataset.void); if (!p || !confirm(`Cancel the ${money(p.amount)} payment (${p.receiptNo})?\n\nIt moves to the Recycle Bin and the student's balance goes back up.`)) return;
    try {
      const r = await getDocs(query(collection(db, "receipts"), where("feePaymentId", "==", p.id)));
      for (const d of r.docs) await softDelete("receipts", d.id);
      await softDelete("fee_payments", p.id); await setReceiptStatus(p, "Cancelled"); toast("Payment cancelled"); data = await loadFeeData(); render();
    } catch (err) { console.error(err); toast("Could not cancel the payment", "error"); }
  }
});

try { if (await load()) render(); }
catch (err) { showLoadError(root, err); }
