// The A4 school fee receipt: design, QR verification, and cancel/restore of its public record.
import { state, esc, money, vid, qrDataURL, registerVerification, toast } from "./core.js";
import { db, doc, getDoc, updateDoc } from "./firebase.js";
import { LOGO, DEV_CREDIT, VERIFY_BASE } from "./config.js";
import { demo } from "./demo.js";

// The same receipt always gets the same code, so a reprint verifies exactly like the original
export const receiptCode = (r) => vid("RP", `${r.receiptNo}|${r.studentId || r.student}`);

/* Amount in words, e.g. "Twenty-five thousand naira only" */
const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const under1000 = (n) => {
  const h = Math.floor(n / 100), r = n % 100;
  const rest = r < 20 ? ONES[r] : TENS[Math.floor(r / 10)] + (r % 10 ? "-" + ONES[r % 10] : "");
  return [h ? ONES[h] + " hundred" : "", rest].filter(Boolean).join(" and ");
};
const words = (n) => {
  if (!n) return "zero";
  const out = [];
  for (const [size, name] of [[1e9, "billion"], [1e6, "million"], [1e3, "thousand"]]) if (n >= size) { out.push(`${words(Math.floor(n / size))} ${name}`); n %= size; }
  if (n) out.push((out.length && n < 100 ? "and " : "") + under1000(n));
  return out.join(" ");
};
export const amountInWords = (v) => {
  const total = Math.round((Number(v) || 0) * 100), naira = Math.floor(total / 100), kobo = total % 100;
  const s = `${words(naira)} naira${kobo ? `, ${words(kobo)} kobo` : ""} only`;
  return s[0].toUpperCase() + s.slice(1);
};

const longDate = (d) => { const x = new Date(String(d).length === 10 ? d + "T00:00:00" : d); return isNaN(x) ? String(d || "") : x.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }); };
const idCode = (id) => (id ? "DA-" + String(id).slice(0, 6).toUpperCase() : "");

function receiptHTML(r, { code, qr }) {
  const sc = state.school;
  const known = typeof r.balanceAfter === "number";   // fee receipts know what is left; hand-written receipts do not
  const balance = known ? r.balanceAfter : 0, paid = Number(r.amount) || 0, before = paid + balance;
  const pct = known && before > 0 ? Math.round((paid / before) * 100) : 100;
  const [kind, status] = !known ? ["full", "Payment received"] : balance > 0 ? ["part", "Part payment"] : ["full", "Paid in full"];
  const qrImg = qr ? `<img src="${qr}" alt="QR">` : '<span class="fr-noqr">QR unavailable</span>';
  const cell = (k, v, cls = "") => (v ? `<div class="${cls}"><small>${k}</small><b>${esc(v)}</b></div>` : "");
  return `<section class="doc a4 fr ${kind}">
    <aside class="fr-spine"><span>Official Receipt</span><b>${esc(r.receiptNo)}</b></aside>
    <div class="fr-body">
      <img class="fr-wm" src="${LOGO}" alt="">
      <header class="fr-head"><img src="${LOGO}" alt=""><div>${sc.arabic ? `<div class="ar">${esc(sc.arabic)}</div>` : ""}<h1>${esc(sc.name)}</h1>${sc.address ? `<p>${esc(sc.address)}</p>` : ""}<p>${[sc.phone ? "Tel: " + esc(sc.phone) : "", esc(sc.email || "")].filter(Boolean).join(" · ")}</p></div></header>
      <div class="fr-title"><div><h2>School Fee Receipt</h2><p>Receipt No. <b>${esc(r.receiptNo)}</b> · ${esc(longDate(r.date))}</p></div><span class="fr-status">${status}</span></div>

      <div class="fr-amount"><small>Amount received</small><strong>${money(paid)}</strong><p>${esc(amountInWords(paid))}</p></div>

      <div class="fr-grid">
        ${cell("Received for", r.student, "wide name")}
        ${cell("Student ID", idCode(r.studentId))}${cell("Class", r.class)}
        ${cell("Session", r.session)}${cell("Payment method", r.method)}
        ${cell("Payment for", r.purpose, "wide")}
      </div>

      ${known ? `<div class="fr-ledger">
        <div><small>Due before payment</small><b>${money(before)}</b></div><i>−</i>
        <div><small>Paid now</small><b>${money(paid)}</b></div><i>=</i>
        <div class="bal"><small>Balance remaining</small><b>${money(balance)}</b></div>
        <div class="fr-meter"><span style="width:${pct}%"></span></div></div>` : ""}

      <div class="fr-verify"><div class="fr-qr">${qrImg}</div><div><h3>Check that this receipt is genuine</h3><p>Scan the code with any phone camera. The school's verification page must show the same name, receipt number and amount as printed here.</p><p class="fr-code">${esc(code)}</p></div></div>

      <div class="fr-signs">
        <div><div class="line"></div><small>Received by (Bursar)</small></div>
        <div class="fr-seal"><span>${kind === "part" ? "PART" : "PAID"}</span></div>
        <div><div class="line">${sc.signature ? `<img src="${sc.signature}" alt="">` : ""}</div><small>${esc(sc.principal || "Principal")}</small></div>
      </div>
      <p class="fr-note">Please keep this receipt. Fees paid are recorded against the student named above.${sc.motto ? ` <em>${esc(sc.motto)}</em>` : ""}</p>

      <div class="fr-tear"><i class="fas fa-scissors"></i><span>School copy</span></div>
      <div class="fr-stub">
        <div class="fr-stub-main"><b>${esc(sc.name)}</b>
          <div>${cell("Receipt No.", r.receiptNo)}${cell("Date", longDate(r.date))}${cell("Student", r.student)}${cell("Class", r.class)}${cell("Amount", money(paid))}${known ? cell("Balance", money(balance)) : ""}</div></div>
        <div class="fr-qr small">${qrImg}</div>
      </div>
      <p class="fr-dev">Printed ${esc(new Date().toLocaleString("en-GB"))} · ${esc(DEV_CREDIT)}</p>
    </div></section>`;
}

const within = (ms, p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);

/* Saves the public verification record, makes the QR code and returns the printable page */
export async function buildReceipt(r, { register = true } = {}) {
  const code = receiptCode(r);
  let url = "", qr = "";
  if (!register) {   // a student reprinting their own receipt: show the QR only if the school already registered this receipt
    try { if ((await within(6000, getDoc(doc(db, "verifications", code)))).exists()) qr = await within(6000, qrDataURL(`${VERIFY_BASE}?v=${encodeURIComponent(code)}`, 220)); } catch (e) { console.warn(e); }
    return receiptHTML(r, { code, qr });
  }
  try {
    url = await within(6000, registerVerification(code, { type: "School Fee Receipt", status: "Valid", studentName: r.student, class: r.class || "", session: r.session || "", receiptNo: r.receiptNo, amount: money(r.amount), purpose: r.purpose || "", paidOn: r.date || "", balance: typeof r.balanceAfter === "number" ? money(r.balanceAfter) : "" }));
    qr = await within(6000, qrDataURL(url, 220));
  } catch (e) {
    console.error(e);
    if (!demo.on) toast("The QR code could not be created. Check your internet, then reprint the receipt.", "error");
  }
  return receiptHTML(r, { code, qr });
}

/* A cancelled receipt must stop verifying as genuine (and a restored one verifies again) */
export async function setReceiptStatus(r, status) {
  if (!r?.receiptNo) return;
  try { await within(6000, updateDoc(doc(db, "verifications", receiptCode(r)), { status })); }
  catch (e) { console.warn("No verification record to update", e); }   // never printed, so there is nothing to change
}
