import { initPlatform, $, $$, esc, money, toast, openModal, closeModal, fmtDate } from "./pcore.js";
import { db, collection, getDocs, doc, updateDoc, setDoc, deleteDoc } from "../../js/firebase.js";
import { newReceiptNo, receiptCode, invoiceCode, receiptRecord, itemsOf } from "../../js/cv-lib.js";

const admin = await initPlatform("requests", "Payment receipts");
let all = [], tab = "pending", cur = null;

async function load() {
  all = (await getDocs(collection(db, "upgrade_requests"))).docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.createdAt.localeCompare(a.createdAt)); render();
}
function render() {
  const n = (s) => all.filter((r) => s === "all" || r.status === s).length;
  $("#tabs").innerHTML = [["pending", "Receipt sent"], ["ordered", "Awaiting payment"], ["approved", "Approved"], ["rejected", "Not approved"], ["all", "All"]].map(([k, l]) => `<button class="pill${tab === k ? " on" : ""}" data-tab="${k}">${l}<b>${n(k)}</b></button>`).join("");
  const q = $("#search").value.toLowerCase();
  const rows = all.filter((r) => (tab === "all" || r.status === tab) && `${r.email} ${r.schoolName || ""} ${r.orderNo || ""} ${r.senderName || ""} ${(r.featureNames || []).join(" ")} ${r.reference || ""}`.toLowerCase().includes(q));
  $("#req-list").innerHTML = rows.length ? rows.map((r) => `<div class="rq"><div class="rq-img" data-view="${r.id}" style="background-image:url('${r.receipt || ""}')" title="View"></div>
    <div><b>${esc(r.email)}</b><small>${esc(r.orderNo || "")} · ${fmtDate(r.createdAt)}${r.senderName ? " · paid by " + esc(r.senderName) : ""}</small><div class="chips">${itemsOf(r).map((x) => `<span class="chip">${esc(x.name)}</span>`).join("")}</div></div>
    <div class="rq-amt">${money(r.amount)}</div><div class="rq-act"><span class="st ${esc(r.status)}" style="margin-right:.5rem">${esc(r.status === "rejected" ? "not approved" : r.status === "ordered" ? "awaiting payment" : r.status)}</span><button class="btn btn-soft btn-sm" data-view="${r.id}"><i class="fas fa-eye"></i> Review</button></div></div>`).join("")
    : '<div class="empty"><i class="fas fa-file-invoice-dollar"></i>No receipts here</div>';
}
$("#tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) { tab = b.dataset.tab; render(); } });
$("#search").oninput = render;
$("#req-list").addEventListener("click", (e) => { const v = e.target.closest("[data-view]"); if (v) open(v.dataset.view); });

function open(id) {
  cur = all.find((r) => r.id === id); if (!cur) return;
  $("#rv-img").src = cur.receipt || ""; $("#rv-note").value = cur.adminNote || "";
  const st = $("#rv-status"); st.className = "st " + cur.status; st.textContent = cur.status === "rejected" ? "Not approved" : cur.status[0].toUpperCase() + cur.status.slice(1);
  const row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  $("#rv-info").innerHTML = row("Order no.", esc(cur.orderNo || "—")) + row("School", esc(cur.schoolName || "—")) + row("School account", esc(cur.email)) + row("Paid by", esc(cur.senderName)) + row("Amount", `<span style="color:var(--blue);font-family:var(--display);font-size:1.2rem">${money(cur.amount)}</span>`) + row("Date paid", esc(cur.paidOn || "—")) + row("Reference", esc(cur.reference || "—")) + row("Sent", fmtDate(cur.createdAt)) + row("Functions", itemsOf(cur).map((x) => `<span class="chip" style="padding:.15rem .6rem;font-size:.72rem;margin:.1rem">${esc(x.name)}${x.price == null ? "" : " · " + money(x.price)}</span>`).join("")) + (cur.note ? row("School's note", esc(cur.note)) : "");
  $("#rv-approve").classList.toggle("hide", cur.status === "approved" || cur.status === "ordered"); $("#rv-reject").classList.toggle("hide", cur.status === "ordered"); $("#rv-img").parentElement.parentElement.classList.toggle("hide", !cur.receipt); openModal("rv-modal");
}
$("#rv-open").onclick = async () => { const b = await (await fetch(cur.receipt)).blob(); window.open(URL.createObjectURL(b), "_blank", "noopener"); };

async function decide(status) {
  const now = new Date().toISOString(), approving = status === "approved";
  if (approving && !cur.orderNo) cur.orderNo = "CV-" + cur.id.slice(0, 8).toUpperCase();
  const base = { ...(approving ? { receiptNo: cur.receiptNo || newReceiptNo(), approvedAt: now, seen: false, orderNo: cur.orderNo } : {}), status, adminNote: $("#rv-note").value.trim(), reviewedAt: new Date().toISOString(), reviewedBy: admin.email };
  try {
    await updateDoc(doc(db, "upgrade_requests", cur.id), base);
    if (approving) {
      const o = { ...cur, ...base }, school = cur.schoolName || cur.email;
      await setDoc(doc(db, "verifications", receiptCode(o)), { ...receiptRecord(o, school), school }, { merge: true });
      try { await updateDoc(doc(db, "verifications", invoiceCode(o)), { status: "Paid" }); } catch (e) { console.warn(e); }
    }
    if (status === "approved") await setDoc(doc(db, "platform_config", "features"), { features: Object.fromEntries((cur.featureIds || []).map((id) => [id, { enabled: true }])) }, { merge: true });
    if (status === "approved" && (cur.featureIds || []).includes("applications")) await setDoc(doc(db, "platform_config", "public"), { applications: true }, { merge: true });
    toast(status === "approved" ? "Approved. Functions are now unlocked." : "Marked as not approved"); closeModal("rv-modal"); load();
  } catch (e) { console.error(e); toast("Action failed", "error"); }
}
$("#rv-approve").onclick = () => decide("approved");
$("#rv-reject").onclick = () => decide("rejected");
$("#rv-delete").onclick = async () => { if (!confirm("Delete this receipt record permanently?")) return; await deleteDoc(doc(db, "upgrade_requests", cur.id)); toast("Deleted"); closeModal("rv-modal"); load(); };
load();
