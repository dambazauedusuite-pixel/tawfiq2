// Fees & payments: one place for the money rules, so every page agrees.
//   fee_structures  : the fee for every class, per session  (3 term fees + an optional whole-session fee)
//   fee_discounts   : a discount given to one student for one term or for the whole session
//   fee_payments    : every payment (full or part). The outstanding balance is always worked out from these.
import { db, collection, getDocs, addDoc, setDoc, deleteDoc, doc, query, where } from "./firebase.js";
import { state, money, esc } from "./core.js";
import { DEFAULT_TERMS } from "./config.js";

export const slug = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
export const structId = (session, cls) => `fs_${slug(session)}__${slug(cls)}`;
export const discountId = (studentId, session, key) => `fd_${studentId}__${slug(session)}__${slug(key)}`;
export const termsOf = (session) => state.sessions.find((s) => s.name === session)?.terms || DEFAULT_TERMS;
export const idCode = (id) => "DA-" + String(id).slice(0, 6).toUpperCase();
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export async function loadFeeData() {
  const get = async (n) => (await getDocs(collection(db, n))).docs.map((d) => ({ id: d.id, ...d.data() }));
  const [structures, payments, discounts] = await Promise.all([get("fee_structures"), get("fee_payments"), get("fee_discounts")]);
  payments.sort((a, b) => (a.date || "").localeCompare(b.date || "") || (a.timestamp?.seconds || 0) - (b.timestamp?.seconds || 0));
  return { structures, payments, discounts };
}

const discountOf = (fee, d) => {
  if (!d) return 0;
  const v = Number(d.value) || 0;
  return Math.min(fee, r2(d.type === "percent" ? (fee * v) / 100 : v));
};

/* One student, one session. `cls` is the class the fees are charged for. */
export function sessionLedger(studentId, cls, session, data) {
  const st = data.structures.find((s) => s.session === session && s.class === cls);
  const pays = data.payments.filter((p) => p.studentId === studentId && p.session === session);
  const disc = (key) => data.discounts.find((d) => d.studentId === studentId && d.session === session && d.key === key);
  const item = (key, label, fee, extra) => { const rec = disc(key), dis = discountOf(fee, rec); return { key, label, fee, discount: dis, discountRec: rec || null, due: r2(fee - dis), ...extra }; };

  const terms = termsOf(session).map((t) => item("term:" + t, t, Number(st?.terms?.[t]) || 0, { scope: "term", term: t }));
  const sess = item("session", "Whole session", Number(st?.sessionFee) || 0, { scope: "session", term: "" });
  const sessPaid = r2(pays.filter((p) => p.scope === "session").reduce((a, p) => a + Number(p.amount), 0));
  const termPaid = r2(pays.filter((p) => p.scope === "term").reduce((a, p) => a + Number(p.amount), 0));
  const mode = sessPaid > 0 ? "session" : termPaid > 0 ? "term" : "none";   // a student pays a session EITHER by term OR as a whole

  const sumTermDue = r2(terms.reduce((a, t) => a + t.due, 0)), sumTermFee = r2(terms.reduce((a, t) => a + t.fee, 0));
  terms.forEach((t) => {
    if (mode === "session") { t.paid = sumTermDue > 0 ? r2((sessPaid * t.due) / sumTermDue) : 0; t.covered = true; }   // part of the session payment
    else t.paid = r2(pays.filter((p) => p.scope === "term" && p.term === t.term).reduce((a, p) => a + Number(p.amount), 0));
    t.balance = r2(Math.max(0, t.due - t.paid));
  });
  sess.paid = sessPaid; sess.balance = r2(Math.max(0, sess.due - sess.paid));
  sess.available = sess.fee > 0 && mode !== "term";
  sess.blocked = mode === "term";
  terms.forEach((t) => { t.blocked = mode === "session"; });
  const hasStructure = sumTermFee > 0 || sess.fee > 0;
  const basis = mode === "session" ? "session" : mode === "term" ? "term" : sumTermFee > 0 ? "term" : sess.fee > 0 ? "session" : "term";
  const billed = basis === "session" ? sess.fee : sumTermFee;
  const discount = basis === "session" ? sess.discount : r2(terms.reduce((a, t) => a + t.discount, 0));
  const due = r2(billed - discount), paid = basis === "session" ? sessPaid : termPaid;
  const saving = mode === "none" && sess.fee > 0 && sumTermFee > 0 ? r2(sumTermDue - sess.due) : 0;   // what paying the whole session at once saves
  return { session, class: cls, structure: st || null, hasStructure, mode, basis, terms, sessionItem: sess, billed, discount, due, paid, outstanding: r2(Math.max(0, due - paid)), saving, payments: pays };
}

/* One student across every session since billing started. Unpaid money from earlier sessions stays on the record. */
export function studentLedger(student, data) {
  const names = state.sessions.map((s) => s.name).sort();
  const from = student.feeStartSession && names.includes(student.feeStartSession) ? student.feeStartSession : state.activeSession || names[names.length - 1];
  const touched = new Set([...data.payments.filter((p) => p.studentId === student.id), ...data.discounts.filter((d) => d.studentId === student.id)].map((x) => x.session));
  const list = names.filter((n) => n >= from || touched.has(n));
  const sessions = list.map((n) => {
    const last = data.payments.filter((p) => p.studentId === student.id && p.session === n).pop();
    return sessionLedger(student.id, last?.class || student.class, n, data);
  });
  const sum = (k) => r2(sessions.reduce((a, s) => a + s[k], 0));
  return { student, sessions, billed: sum("billed"), discount: sum("discount"), due: sum("due"), paid: sum("paid"), outstanding: sum("outstanding"), from };
}

/* The rules that stop double payment and overpayment. Returns an error message, or "" when the payment is allowed. */
export function checkPayment(sl, scope, term, amount) {
  const amt = r2(amount);
  if (!(amt > 0)) return "Enter an amount greater than zero.";
  if (!sl.hasStructure) return "No fee has been set for this class and session yet.";
  if (scope === "term") {
    const t = sl.terms.find((x) => x.term === term); if (!t) return "Choose a term.";
    if (sl.mode === "session") return "This student is already paying the whole session fee. A term payment would be a double payment.";
    if (t.fee <= 0) return `No fee has been set for ${term}.`;
    if (t.balance <= 0) return `${term} is already fully paid. No further payment is needed.`;
    if (amt > t.balance + 0.001) return `The amount is more than the ${term} balance of ${money(t.balance)}.`;
  } else {
    const s = sl.sessionItem;
    if (sl.mode === "term") return "This student is paying by term already. A whole-session payment would be a double payment.";
    if (s.fee <= 0) return "No whole-session fee has been set for this class.";
    if (s.balance <= 0) return "The whole session is already fully paid.";
    if (amt > s.balance + 0.001) return `The amount is more than the session balance of ${money(s.balance)}.`;
  }
  return "";
}

export const statusOf = (it) => (it.fee <= 0 ? "none" : it.balance <= 0 ? "paid" : it.paid > 0 ? "part" : "unpaid");
export const STATUS = { paid: ["Paid", "ok", "fa-circle-check"], part: ["Part paid", "warn", "fa-circle-half-stroke"], unpaid: ["Unpaid", "red", "fa-circle-exclamation"], none: ["No fee set", "", "fa-minus"] };

/* Saves a payment. It re-reads the student's payments from the server first, so two staff members
   (or a double click) cannot slip a second payment past the rules. Also creates the normal receipt. */
export async function recordPayment({ student, session, scope, term, amount, date, method, note }) {
  const fresh = (await getDocs(query(collection(db, "fee_payments"), where("studentId", "==", student.id)))).docs.map((d) => ({ id: d.id, ...d.data() }));
  const data = { ...(recordPayment.data || (await loadFeeData())), payments: fresh };
  const sl = sessionLedger(student.id, student.class, session, data);
  const err = checkPayment(sl, scope, term, amount); if (err) throw new Error(err);
  const amt = r2(amount), item = scope === "session" ? sl.sessionItem : sl.terms.find((x) => x.term === term);
  const balanceAfter = r2(item.balance - amt);
  const d = new Date(), receiptNo = `DA-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}-${Math.floor(1000 + Math.random() * 9000)}`;
  const label = scope === "session" ? `School fees · Whole session ${session}` : `School fees · ${term}, ${session}`;
  const purpose = `${label}${balanceAfter > 0 ? " (part payment)" : ""}`;
  const pay = { studentId: student.id, student: student.name, class: student.class, session, scope, term: scope === "term" ? term : "", amount: amt, date, method: method || "Cash", note: note || "", receiptNo, balanceAfter, recordedBy: state.user?.email || "", timestamp: d };
  const ref = await addDoc(collection(db, "fee_payments"), pay);
  const rcpt = { receiptNo, student: student.name, studentId: student.id, class: student.class, amount: amt, purpose, date, session, timestamp: d, feePaymentId: ref.id, balanceAfter, method: pay.method };
  await addDoc(collection(db, "receipts"), rcpt);
  return { payment: { id: ref.id, ...pay }, receipt: rcpt, ledger: sessionLedger(student.id, student.class, session, { ...data, payments: [...fresh, { id: ref.id, ...pay }] }) };
}

export async function saveDiscount({ student, session, key, type, value, reason }) {
  const id = discountId(student.id, session, key);
  const base = { studentId: student.id, student: student.name, session, key };
  if (!(Number(value) > 0)) { await deleteDoc(doc(db, "fee_discounts", id)); return { id, removed: true }; }
  await setDoc(doc(db, "fee_discounts", id), { ...base, type, value: Number(value), reason: reason || "", updatedAt: new Date().toISOString(), by: state.user?.email || "" });
  return { id, ...base, type, value: Number(value), reason: reason || "" };
}

/* Shown when the fee records cannot be read, so the page explains the problem instead of sitting there doing nothing. */
export function showLoadError(box, err) {
  console.error(err);
  const denied = err?.code === "permission-denied";
  const why = denied
    ? "The database is blocking the fee records. Open Firebase Console → Firestore Database → Rules, paste everything from the file firestore.rules in your project folder, press Publish, wait about a minute, then try again."
    : "Check your internet connection, then try again.";
  box.innerHTML = `<div class="card"><div class="empty"><i class="fas fa-triangle-exclamation"></i><h3>Fees could not load</h3><p>${why}</p><p class="hint">Error: ${esc(err?.code || err?.message || "unknown")}</p><button class="btn btn-primary" type="button">Try again</button></div></div>`;
  box.querySelector("button").onclick = () => location.reload();
}
