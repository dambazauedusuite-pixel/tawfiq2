// Student ID card: 3.4 in tall x 2.2 in wide, front and back. Shared by the staff page and the student portal.
import { esc, vid } from "./core.js";
import { LOGO, DEV_CREDIT } from "./config.js";

export const idCodeOf = (docId) => "DA-" + String(docId).slice(0, 6).toUpperCase();
export const cardCode = (sid) => vid("ID", sid);
const longDate = (d) => { if (!d) return ""; const x = new Date(String(d).length === 10 ? d + "T00:00:00" : d); return isNaN(x) ? String(d) : x.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); };
const initials = (n) => (String(n).trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("") || "?").toUpperCase();

/* ctx = { school, session, validUntil, qr } */
export function cardFront(s, ctx) {
  const sc = ctx.school, parts = String(s.name || "").trim().split(/\s+/), last = parts.length > 1 ? parts.pop() : "", first = parts.join(" ");
  return `<div class="idc front">
    <div class="idc-top"><span class="idc-r r1"></span><span class="idc-r r2"></span>
      <div class="idc-brand"><img src="${LOGO}" alt=""><div><b>${esc(sc.name || "")}</b>${sc.arabic ? `<span class="ar" lang="ar">${esc(sc.arabic)}</span>` : ""}</div></div>
      <span class="idc-kind">Student ID card</span></div>
    <div class="idc-photo"><div class="ph">${s.photo ? `<img src="${s.photo}" alt="">` : `<span>${esc(initials(s.name))}</span>`}</div></div>
    <div class="idc-name"><h3>${esc(first)}</h3>${last ? `<h4>${esc(last)}</h4>` : ""}<span class="idc-class">${esc(s.class || "Student")}</span></div>
    <dl class="idc-facts"><div><dt>ID No.</dt><dd class="mono">${esc(s.idCode || idCodeOf(s.id))}</dd></div>
      <div><dt>Session</dt><dd>${esc(ctx.session || "")}</dd></div>
      ${s.gender ? `<div><dt>Gender</dt><dd>${esc(s.gender)}</dd></div>` : ""}
      ${ctx.validUntil ? `<div><dt>Valid until</dt><dd>${esc(longDate(ctx.validUntil))}</dd></div>` : ""}</dl>
    <div class="idc-foot"><i></i><i></i><i></i></div></div>`;
}
export function cardBack(s, ctx) {
  const sc = ctx.school;
  return `<div class="idc back">
    <div class="idc-bt"><img src="${LOGO}" alt=""><b>${esc(sc.name || "")}</b></div>
    <div class="idc-qr">${ctx.qr ? `<img src="${ctx.qr}" alt="QR">` : `<span class="noqr"><i class="fas fa-qrcode"></i></span>`}<small>${ctx.qr ? "Scan to verify this card" : "Verification code pending"}</small></div>
    <p class="idc-terms">Property of the school. Carry it on school premises. Not transferable.</p>
    <div class="idc-ret"><small>If found, please return to</small><b>${esc(sc.name || "")}</b>${sc.address ? `<span>${esc(sc.address)}</span>` : ""}${sc.phone ? `<span><i class="fas fa-phone"></i> ${esc(sc.phone)}</span>` : ""}</div>
    <div class="idc-sig"><div class="sg">${sc.signature ? `<img src="${sc.signature}" alt="">` : ""}</div><small>${esc(sc.principal || "Principal")}</small></div>
    ${sc.motto ? `<p class="idc-motto">${esc(sc.motto)}</p>` : ""}
    <div class="idc-bf"><span>${esc(DEV_CREDIT.split("|")[0].replace("Developed by", "Portal by").trim())}</span></div></div>`;
}

/* A4 sheets: 3 x 3 cards. Fronts first, then backs. Backs are mirrored per row so they line up when printed on both sides (flip on the long edge). */
export function sheetsHTML(items, ctx, { duplex = true } = {}) {
  const per = 9, pages = [];
  for (let i = 0; i < items.length; i += per) pages.push(items.slice(i, i + per));
  const sheet = (cards, back) => {
    const cells = cards.map((s) => (back ? cardBack(s, { ...ctx, qr: s.qr }) : cardFront(s, ctx)));
    if (back && duplex) { const rows = []; for (let i = 0; i < cells.length; i += 3) rows.push(...[...cells.slice(i, i + 3), "", ""].slice(0, 3).reverse()); return `<section class="doc a4 idsheet"><span class="idsheet-tag">${back ? "Back" : "Front"}</span><div class="idgrid">${rows.map((c) => `<div class="idcell">${c}</div>`).join("")}</div></section>`; }
    return `<section class="doc a4 idsheet"><span class="idsheet-tag">${back ? "Back" : "Front"}</span><div class="idgrid">${cells.map((c) => `<div class="idcell">${c}</div>`).join("")}</div></section>`;
  };
  return pages.map((p) => sheet(p, false) + sheet(p, true)).join("");
}
