// A4 invoice and payment receipt issued by Abu-Abdurrahman CodeVerge Technology, each with a QR code that opens the verification page.
import { state, esc, qrDataURL, registerVerification } from "./core.js";
import { db, doc, getDoc } from "./firebase.js";
import { CV } from "./config.js";
import { amountInWords } from "./receipt.js";
import { invoiceCode, receiptCode, verifyURL, itemsOf, money, invoiceRecord } from "./cv-lib.js";

const within = (ms, p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);
const day = (d) => { const x = new Date(String(d || "").length === 10 ? d + "T00:00:00" : d); return isNaN(x) ? String(d || "—") : x.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }); };

const dens = (o) => { const n = itemsOf(o).length; return n > 8 ? " dense tight" : n > 3 ? " dense" : ""; };
const head = (kind, no, date, status, tone) => `
  <header class="cv-head"><div class="cv-brand"><span class="cv-logo"><img src="${CV.logo}" alt=""></span>
    <div><small>${esc(CV.tagline)}</small><h1>${esc(CV.name)}</h1><p>${esc(CV.rc)} <i></i> ${esc(CV.phone)}</p></div></div>
    <span class="cv-ring"></span><span class="cv-ring r2"></span></header>
  <div class="cv-title"><div><h2>${kind}</h2><p>No. <b>${esc(no)}</b> · ${esc(day(date))}</p></div><span class="cv-chip ${tone}">${status}</span></div>`;

function table(o) {
  const rows = itemsOf(o);
  const body = rows.map((r, i) => `<tr><td class="n">${i + 1}</td><td><b>${esc(r.name)}</b></td><td class="a">${r.price == null ? "" : money(r.price)}</td></tr>`).join("");
  return `<table class="cv-items"><thead><tr><th class="n">#</th><th>Function</th><th class="a">Amount</th></tr></thead><tbody>${body}</tbody>
    <tfoot><tr><td></td><td class="tl">Total ${rows.length > 1 ? `(${rows.length} functions)` : ""}</td><td class="a">${money(o.amount)}</td></tr></tfoot></table>
    <p class="cv-words">${esc(amountInWords(o.amount))}</p>`;
}
const foot = (code, qr, txt) => `
  <div class="cv-verify"><div class="cv-qr">${qr ? `<img src="${qr}" alt="QR">` : "<span>QR unavailable</span>"}</div>
    <div><h3>Check that this document is genuine</h3><p>${txt}</p><p class="cv-code">${esc(code)}</p></div></div>
  <div class="cv-signs"><div><div class="line"></div><small>Customer</small></div><div><div class="line cv-sig">${esc(CV.short)}</div><small>For ${esc(CV.name)}</small></div></div>
  <footer class="cv-foot"><b>${esc(CV.name)}</b> · ${esc(CV.rc)} · ${esc(CV.phone)}<br>Printed ${esc(new Date().toLocaleString("en-GB"))}</footer>`;

export function invoiceHTML(o, { pay, qr, code }) {
  const sc = state.school, paid = o.status === "approved";
  return `<section class="doc a4 cv${dens(o)}">${head("Invoice", o.orderNo, o.createdAt, paid ? "Paid" : "Unpaid", paid ? "ok" : "due")}
    <div class="cv-cols"><div class="cv-box"><small>Billed to</small><b>${esc(sc.name)}</b><p>${esc(sc.address || "")}</p><p>${[sc.phone, o.email].filter(Boolean).map(esc).join(" · ")}</p></div>
      <div class="cv-box"><small>Invoice details</small><dl><dt>Invoice no.</dt><dd>${esc(o.orderNo)}</dd><dt>Issued</dt><dd>${esc(day(o.createdAt))}</dd><dt>Payable to</dt><dd>${esc(CV.short)}</dd></dl></div></div>
    <p class="cv-lead">Activation of the following portal functions for <b>${esc(sc.name)}</b>:</p>
    ${table(o)}
    ${pay?.accountNumber ? `<div class="cv-pay"><div><small>Pay into this account</small><b class="num">${esc(pay.accountNumber)}</b></div><div><small>Bank</small><b>${esc(pay.bankName || "")}</b></div><div><small>Account name</small><b>${esc(pay.accountName || "")}</b></div></div>
    <p class="cv-hint">After paying, open <b>Upgrade</b> in your school portal, choose this order and send a photo of your bank receipt. Functions are enabled once the payment is verified.${pay.note ? " " + esc(pay.note) : ""}</p>` : ""}
    ${foot(code, qr, "Scan the code with a phone camera. The page must show this invoice number, the amount and the functions listed above.")}</section>`;
}

export function receiptHTML(o, { qr, code }) {
  const sc = state.school;
  return `<section class="doc a4 cv paid${dens(o) || " dense"}">${head("Payment Receipt", o.receiptNo || "—", o.approvedAt || o.reviewedAt, "Paid", "ok")}
    <div class="cv-amt"><small>Amount received</small><strong>${money(o.amount)}</strong><p>${esc(amountInWords(o.amount))}</p><span class="cv-stamp">PAID</span></div>
    <div class="cv-cols"><div class="cv-box"><small>Received from</small><b>${esc(sc.name)}</b><p>${esc(o.senderName ? "Paid by " + o.senderName : "")}</p><p>${esc(o.email || "")}</p></div>
      <div class="cv-box"><small>Payment details</small><dl><dt>Receipt no.</dt><dd>${esc(o.receiptNo || "—")}</dd><dt>Invoice no.</dt><dd>${esc(o.orderNo || "—")}</dd><dt>Date paid</dt><dd>${esc(o.paidOn ? day(o.paidOn) : "—")}</dd><dt>Reference</dt><dd>${esc(o.reference || "—")}</dd><dt>Verified</dt><dd>${esc(day(o.approvedAt || o.reviewedAt))}</dd></dl></div></div>
    <p class="cv-lead">Functions enabled for <b>${esc(sc.name)}</b>:</p>
    ${table(o)}
    ${foot(code, qr, "Scan the code with a phone camera. The page must show this receipt number, the amount and the functions listed above.")}</section>`;
}

export async function buildInvoice(o, pay) {
  const code = invoiceCode(o); let qr = "";
  try { await within(6000, registerVerification(code, invoiceRecord(o, state.school.name, o.status === "approved" ? "Paid" : "Unpaid"))); qr = await within(6000, qrDataURL(verifyURL(code), 240)); } catch (e) { console.warn(e); }
  return invoiceHTML(o, { pay, qr, code });
}
export async function buildCvReceipt(o) {
  const code = receiptCode(o); let qr = "";
  try { if ((await within(6000, getDoc(doc(db, "verifications", code)))).exists()) qr = await within(6000, qrDataURL(verifyURL(code), 240)); } catch (e) { console.warn(e); }
  return receiptHTML(o, { qr, code });
}
