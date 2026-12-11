// Shared helpers for platform orders: numbers, document codes and the public verification records.
// No page code in here, so the platform console can use it too.
import { CV, VERIFY_BASE } from "./config.js";

export function vid(prefix, key) {
  let h1 = 0x811c9dc5, h2 = 0x1b873593;
  for (const ch of String(key)) { const x = ch.charCodeAt(0); h1 = Math.imul(h1 ^ x, 16777619); h2 = Math.imul(h2 + x, 2246822519) ^ (h2 >>> 13); }
  return `${prefix}-${((h1 >>> 0).toString(36) + (h2 >>> 0).toString(36)).toUpperCase().padStart(10, "0").slice(0, 10)}`;
}
const pad = (n, l = 2) => String(n).padStart(l, "0");
const rnd = () => [...crypto.getRandomValues(new Uint8Array(4))].map((b) => (b % 36).toString(36)).join("").toUpperCase();
export const newOrderNo = (d = new Date()) => `CV-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${rnd()}`;
export const newReceiptNo = (d = new Date()) => `CVR-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${rnd()}`;
export const invoiceCode = (o) => vid("CV-INV", o.orderNo);
export const receiptCode = (o) => vid("CV-RCT", o.orderNo);
export const verifyURL = (code) => `${VERIFY_BASE}?v=${encodeURIComponent(code)}`;

export const itemsOf = (o) => (o.items?.length ? o.items : (o.featureNames || []).map((name, i) => ({ id: (o.featureIds || [])[i], name, price: null })));
export const money = (n) => "₦" + (Number(n) || 0).toLocaleString("en-NG");

const base = (o, school) => ({ issuer: CV.name, school, studentName: school, purpose: itemsOf(o).map((i) => i.name).join(", "), amount: money(o.amount) });
export const invoiceRecord = (o, school, status = "Unpaid") => ({ ...base(o, school), type: "CodeVerge Invoice", status, receiptNo: o.orderNo, issuedAt: o.createdAt });
export const receiptRecord = (o, school) => ({ ...base(o, school), type: "CodeVerge Payment Receipt", status: "Valid", receiptNo: o.receiptNo, paidOn: o.paidOn || "", issuedAt: o.approvedAt || new Date().toISOString() });
