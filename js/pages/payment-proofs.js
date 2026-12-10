// Staff: see the receipts students uploaded, then approve (records the real fee payment and receipt) or reject.
import { initPage, state, $, $$, esc, money, toast } from "../core.js";
import { db, collection, getDocs, getDoc, doc, updateDoc } from "../firebase.js";
import { recordPayment, showLoadError } from "../fees-lib.js";

await initPage("payment-proofs", "Payment Proofs");
let proofs = [], filter = "pending", current = null;
const when = (d) => { const x = d ? new Date(d.length === 10 ? d + "T00:00" : d) : null; return x && !isNaN(x) ? x.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : ""; };
const item = (p) => (p.scope === "session" ? `Whole session ${p.session}` : `${p.term}, ${p.session}`);

async function load() {
  try { proofs = (await getDocs(collection(db, "payment_proofs"))).docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")); render(); }
  catch (err) { console.error(err); showLoadError($("#pp-list"), err); }
}
function render() {
  ["pending", "approved", "rejected"].forEach((s) => ($("#n-" + s).textContent = proofs.filter((p) => p.status === s).length));
  $$("#pp-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.f === filter));
  const list = proofs.filter((p) => p.status === filter);
  $("#pp-list").innerHTML = list.length ? list.map((p) => `<article class="pp-card"><button class="pp-thumb" data-img="${p.id}" type="button" title="Open receipt"><img src="${p.image}" alt="Uploaded receipt"></button>
    <div class="pp-main"><h3>${esc(p.student)}</h3><p>${esc(p.class || "")} · ${esc(item(p))}</p><div class="pp-amt">${money(p.amount)}</div>
      <div class="pp-meta"><span><i class="fas fa-calendar"></i> Paid ${when(p.date)}</span>${p.reference ? `<span><i class="fas fa-hashtag"></i> ${esc(p.reference)}</span>` : ""}<span><i class="fas fa-clock"></i> Sent ${when(p.createdAt)}</span></div>
      ${p.status === "approved" ? `<p class="pp-note good"><i class="fas fa-circle-check"></i> Approved${p.receiptNo ? ` · receipt ${esc(p.receiptNo)}` : ""}${p.reviewedBy ? ` by ${esc(p.reviewedBy)}` : ""}</p>` : ""}
      ${p.status === "rejected" ? `<p class="pp-note bad"><i class="fas fa-circle-xmark"></i> ${esc(p.adminNote || "Not approved")}</p>` : ""}</div>
    ${p.status === "pending" ? `<div class="pp-act"><button class="btn btn-primary" data-ap="${p.id}" type="button"><i class="fas fa-check"></i> Approve</button><button class="btn btn-ghost" data-rj="${p.id}" type="button"><i class="fas fa-xmark"></i> Reject</button></div>` : ""}</article>`).join("")
    : `<div class="pp-empty"><i class="fas fa-file-circle-check"></i>${filter === "pending" ? "No payment is waiting for approval." : "Nothing here yet."}</div>`;
}
const sum = (p) => `<b>${esc(p.student)} · ${money(p.amount)}</b><span>${esc(p.class || "")} · ${esc(item(p))}</span><span>Paid ${when(p.date)}${p.reference ? " · ref " + esc(p.reference) : ""}</span>`;
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-f]"); if (t && t.closest("#pp-tabs")) { filter = t.dataset.f; return render(); }
  const im = e.target.closest("[data-img]"); if (im) { const p = proofs.find((x) => x.id === im.dataset.img); $("#im-title").textContent = `${p.student} · ${money(p.amount)}`; $("#im-stage").innerHTML = `<img src="${p.image}" alt="Uploaded receipt">`; return $("#im-modal").classList.add("active"); }
  const ap = e.target.closest("[data-ap]"); if (ap) { current = proofs.find((x) => x.id === ap.dataset.ap); $("#ap-sum").innerHTML = sum(current); $("#ap-amt").value = current.amount; $("#ap-msg").classList.add("hide"); return $("#ap-modal").classList.add("active"); }
  const rj = e.target.closest("[data-rj]"); if (rj) { current = proofs.find((x) => x.id === rj.dataset.rj); $("#rj-sum").innerHTML = sum(current); $("#rj-note").value = ""; return $("#rj-modal").classList.add("active"); }
});
$("#ap-go").onclick = async () => {
  const p = current, btn = $("#ap-go"), msg = $("#ap-msg"), amt = Number($("#ap-amt").value);
  if (!(amt > 0)) { msg.textContent = "Enter the amount received."; return msg.classList.remove("hide"); }
  btn.disabled = true; msg.classList.add("hide");
  try {
    const s = await getDoc(doc(db, "students", p.studentId)); if (!s.exists()) throw new Error("This student no longer exists. Reject the payment instead.");
    const st = { id: s.id, ...s.data() };
    const out = await recordPayment({ student: st, session: p.session, scope: p.scope, term: p.term, amount: amt, date: p.date || new Date().toISOString().slice(0, 10), method: "Bank transfer", note: `Online transfer${p.reference ? " · ref " + p.reference : ""}` });
    const upd = { status: "approved", reviewedAt: new Date().toISOString(), reviewedBy: state.user?.email || "", paymentId: out.payment.id, receiptNo: out.receipt.receiptNo, approvedAmount: amt };
    await updateDoc(doc(db, "payment_proofs", p.id), upd); Object.assign(p, upd);
    $("#ap-modal").classList.remove("active"); toast(`Approved. Receipt ${out.receipt.receiptNo} created.`); render();
  } catch (err) { console.error(err); msg.textContent = err.message || "Could not approve this payment."; msg.classList.remove("hide"); }
  btn.disabled = false;
};
$("#rj-go").onclick = async () => {
  const p = current, note = $("#rj-note").value.trim(); if (!note) return toast("Please write a reason for the student", "error");
  try { const upd = { status: "rejected", adminNote: note, reviewedAt: new Date().toISOString(), reviewedBy: state.user?.email || "" }; await updateDoc(doc(db, "payment_proofs", p.id), upd); Object.assign(p, upd); $("#rj-modal").classList.remove("active"); toast("Payment rejected"); render(); }
  catch (err) { console.error(err); toast("Could not save", "error"); }
};
await load();
