// Public page: confirms a printed document using its QR code / document number. No sign-in needed.
import { db, doc, getDoc } from "../firebase.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ord = (n) => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const card = $("#card");

const shell = (cls, icon, title, sub, body = "") => `<div class="vf-top ${cls}"><div class="big"><i class="fas ${icon}"></i></div><h1>${title}</h1><p>${sub}</p></div>${body ? `<div class="vf-body">${body}</div>` : ""}`;

async function verify(id) {
  id = (id || "").trim().toUpperCase();
  if (!id) { card.innerHTML = shell("idle", "fa-qrcode", "Verify a document", "Scan the QR code on a document, or type its document number below."); return; }
  if (id.startsWith("DEMO-")) { card.innerHTML = shell("bad", "fa-flask", "Demo document", "This was made while trying a demo. It is not a real school document."); return; }
  card.innerHTML = '<div class="loader"></div>';
  try {
    const snap = await getDoc(doc(db, "verifications", id));
    if (!snap.exists()) { card.innerHTML = shell("bad", "fa-xmark", "Not verified", "We have no record of this document. It may be fake or the number may be mistyped.", `<p class="vf-doc">Document number checked: <b>${esc(id)}</b></p>`); return; }
    const d = snap.data(), cell = (k, v) => (v || v === 0 ? `<div><small>${k}</small><b>${esc(v)}</b></div>` : "");
    if (d.status === "Cancelled") { card.innerHTML = shell("bad", "fa-ban", "Cancelled receipt", "The school has cancelled this receipt. It is no longer valid.", `<p class="vf-doc">Receipt number <b>${esc(d.receiptNo || id)}</b></p>`); return; }
    const issued = d.issuedAt ? new Date(d.issuedAt).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : "";
    card.innerHTML = shell("", "fa-check", "Genuine document", `Issued by ${esc(d.issuer || d.school || "Daruttaufiq Academy")}`, `
      <span class="vf-type">${esc(d.type || "Document")}</span><div class="vf-name">${esc(d.studentName || "")}</div>
      <div class="vf-grid">${cell(/Invoice/.test(d.type || "") ? "Invoice / Order No." : "Receipt No.", d.receiptNo)}${cell(/Invoice/.test(d.type || "") ? "Amount due" : "Amount paid", d.amount)}${cell(/CodeVerge/.test(d.type || "") ? "Functions" : "Payment for", d.purpose)}${cell("Date paid", d.paidOn)}${cell("Balance after payment", d.balance)}${cell("Student ID", d.idCode)}${d.term ? cell("Term", `${d.term}, ${d.session}`) : ""}${cell("Class", d.class)}${cell("Session", d.session)}${cell("Term", d.term)}${cell("Average", d.average)}${cell("Position", d.position ? `${ord(d.position)}${d.classSize ? " of " + d.classSize : ""}` : "")}${cell("Terms on record", d.terms)}${cell("Students listed", d.count)}${cell("Total paid", d.paid)}${cell("Outstanding", d.outstanding)}${cell("Total collected", d.collected)}${cell("Transactions", d.transactions)}${/CodeVerge/.test(d.type || "") ? cell("Status", d.status) : ""}${cell("Valid until", d.validUntil)}${cell("Date issued", issued)}</div>
      <p class="vf-doc">Document number <b>${esc(id)}</b></p>`);
  } catch (e) {
    console.error(e);
    card.innerHTML = shell("bad", "fa-triangle-exclamation", "Couldn't check right now", "Please check your internet connection and try again.");
  }
}
$("#manual").addEventListener("submit", (e) => { e.preventDefault(); const v = $("#code").value.trim(); if (v) { history.replaceState(null, "", "?v=" + encodeURIComponent(v)); verify(v); } });
verify(new URLSearchParams(location.search).get("v"));
