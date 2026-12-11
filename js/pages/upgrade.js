import { initPage, state, $, $$, esc, money, spaced, toast, fileToDataURL, featureOn, featurePrice, demoAllowed, openModal, closeModal, mountPreview, printHTML } from "../core.js";
import { db, collection, getDocs, addDoc, doc, getDoc, updateDoc, query, where } from "../firebase.js";
import { FEATURES, PAGE_FEATURE } from "../config.js";
import { newOrderNo, itemsOf } from "../cv-lib.js";
import { buildInvoice, buildCvReceipt } from "../cv-docs.js";

await initPage("upgrade", "Upgrade");

let pay = null, orders = [], payFor = null, lastOrder = null;
const picked = new Set((new URLSearchParams(location.search).get("f") || "").split(",").filter((id) => FEATURES.some((f) => f.id === id && !featureOn(id))));
try { const s = await getDoc(doc(db, "platform_config", "payment")); if (s.exists()) pay = s.data(); } catch (e) { console.warn(e); }
$("#rc-date").valueAsDate = new Date();

/* 1. Functions */
$("#fn-grid").innerHTML = FEATURES.map((f) => {
  const on = featureOn(f.id);
  return `<label class="fn${on ? " on-already" : ""}"><input type="checkbox" value="${f.id}" ${on ? "disabled" : ""} ${picked.has(f.id) ? "checked" : ""}><span class="tick"><i class="fas fa-check"></i></span>
    <span class="ic"><i class="fas ${f.icon}"></i></span><b>${esc(f.name)}</b><small>${esc(f.desc)}</small><span class="price">${on ? '<i class="fas fa-circle-check"></i> Already active' : money(featurePrice(f.id))}</span>${!on && demoAllowed(f.id) ? `<a class="fn-try" href="${Object.keys(PAGE_FEATURE).find((p) => PAGE_FEATURE[p] === f.id)}.html?demo=1"><i class="fas fa-play"></i> Try demo</a>` : ""}</label>`;
}).join("");
const chosen = () => FEATURES.filter((f) => $(`#fn-grid input[value="${f.id}"]`).checked);
const total = () => chosen().reduce((a, f) => a + featurePrice(f.id), 0);
function refresh() {
  const c = chosen();
  $("#sum-list").innerHTML = c.length ? c.map((f) => `<li><span><i class="fas ${f.icon}" style="color:var(--blue);margin-right:.5rem"></i>${esc(f.name)}</span><b>${money(featurePrice(f.id))}</b></li>`).join("") : '<li style="justify-content:center;color:var(--muted)">Nothing selected yet</li>';
  $("#sum-total").textContent = money(total()); $("#review").disabled = !c.length;
}
$("#fn-grid").addEventListener("change", refresh);

/* 2. Order summary, then place the order */
$("#review").onclick = () => {
  $("#ord-list").innerHTML = chosen().map((f) => `<li><i class="fas ${f.icon}"></i><span>${esc(f.name)}</span><b>${money(featurePrice(f.id))}</b></li>`).join("");
  $("#ord-total").textContent = money(total()); openModal("order-modal");
};
$("#place").onclick = async () => {
  const fs = chosen(); if (!fs.length) return;
  const btn = $("#place"); btn.disabled = true; btn.innerHTML = '<span class="loader" style="width:18px;height:18px;border-width:2px"></span> Placing…';
  const data = { uid: state.user.uid, email: state.user.email, orderNo: newOrderNo(), schoolName: state.school.name || "", featureIds: fs.map((f) => f.id), featureNames: fs.map((f) => f.name), items: fs.map((f) => ({ id: f.id, name: f.name, price: featurePrice(f.id) })), amount: total(), status: "ordered", createdAt: new Date().toISOString() };
  try {
    const ref = await addDoc(collection(db, "upgrade_requests"), data);
    lastOrder = { id: ref.id, ...data };
    $$("#fn-grid input").forEach((c) => (c.checked = false)); refresh(); closeModal("order-modal");
    $("#done-no").textContent = data.orderNo; $("#done-amt").textContent = money(data.amount); openModal("done-modal"); loadMine();
  } catch (e) { console.error(e); toast("Couldn't place the order. Check your connection and try again.", "error"); }
  btn.disabled = false; btn.innerHTML = '<i class="fas fa-check"></i> Place order';
};
$("#done-print").onclick = () => showDoc("invoice", lastOrder);
$("#done-pay").onclick = () => { closeModal("done-modal"); openPay(lastOrder); };

/* 3. Documents */
let docHTML = "";
async function showDoc(kind, o) {
  closeModal("done-modal"); openModal("doc-modal");
  $("#doc-title").textContent = kind === "invoice" ? `Invoice ${o.orderNo}` : `Receipt ${o.receiptNo}`;
  $("#doc-stage").innerHTML = '<div class="loader" style="margin:2rem auto"></div>';
  docHTML = kind === "invoice" ? await buildInvoice(o, pay) : await buildCvReceipt(o);
  mountPreview($("#doc-stage"), docHTML);
}
$("#doc-print").onclick = () => printHTML(docHTML);

/* 4. Pay and send the receipt */
function renderAccount(o) {
  $("#acct").innerHTML = pay?.accountNumber ? `
    <div class="acct-card"><div class="ac-top"><span class="ac-chip"></span><span class="ac-bank">${esc(pay.bankName || "Bank")}</span></div>
      <p class="ac-label">Account number</p><div class="ac-num">${esc(spaced(pay.accountNumber))}</div>
      <div class="ac-row"><div><small>Account name</small><b>${esc(pay.accountName || "")}</b></div><button type="button" class="ac-copy" id="copy"><i class="fas fa-copy"></i> Copy number</button></div>
      <div class="ac-amount"><small>Amount to pay</small><b>${money(o.amount)}</b></div></div>
    ${pay.note ? `<p class="ac-note"><i class="fas fa-circle-info"></i><span>${esc(pay.note)}</span></p>` : ""}`
    : '<div class="acct-empty"><i class="fas fa-triangle-exclamation"></i><span>The payment account hasn\'t been set up yet. Please contact the platform administrator.</span></div>';
  $("#copy")?.addEventListener("click", async (e) => { try { await navigator.clipboard.writeText(String(pay.accountNumber).replace(/\s+/g, "")); e.currentTarget.classList.add("done"); e.currentTarget.innerHTML = '<i class="fas fa-check"></i> Copied'; setTimeout(() => renderAccount(o), 1800); } catch { toast("Copy failed, please copy it manually", "error"); } });
}
function openPay(o) {
  payFor = o; $("#pay-for").innerHTML = `<span>Order <b>${esc(o.orderNo || "")}</b></span><span>${esc(itemsOf(o).map((i) => i.name).join(", "))}</span><b>${money(o.amount)}</b>`;
  renderAccount(o); $("#rc-msg").classList.add("hide"); openModal("pay-modal");
}
$("#rc-file").addEventListener("change", (e) => {
  const f = e.target.files[0]; if (!f) return;
  const r = new FileReader(); r.onload = () => { $("#drop-prev").src = r.result; $("#drop-prev").classList.remove("hide"); $("#drop-empty").classList.add("hide"); }; r.readAsDataURL(f);
});
const say = (t, ok) => { const m = $("#rc-msg"); m.className = "alert " + (ok ? "ok" : "error"); m.innerHTML = `<i class="fas ${ok ? "fa-circle-check" : "fa-circle-exclamation"}"></i><span>${t}</span>`; };
$("#rc-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const file = $("#rc-file").files[0], sender = $("#rc-sender").value.trim();
  if (!sender || !$("#rc-date").value) return say("Please enter the name on the payment and the date paid.");
  if (!file) return say("Please upload a photo or screenshot of your payment receipt.");
  const btn = $("#rc-submit"); btn.disabled = true; btn.innerHTML = '<span class="loader" style="width:18px;height:18px;border-width:2px"></span> Sending…';
  try {
    await updateDoc(doc(db, "upgrade_requests", payFor.id), { status: "pending", senderName: sender, reference: $("#rc-ref").value.trim(), paidOn: $("#rc-date").value, note: $("#rc-note").value.trim(), receipt: await fileToDataURL(file, 1100), sentAt: new Date().toISOString(), adminNote: "" });
    toast("Receipt sent to the platform."); $("#rc-form").reset(); $("#rc-date").valueAsDate = new Date(); $("#drop-prev").classList.add("hide"); $("#drop-empty").classList.remove("hide");
    closeModal("pay-modal"); loadMine();
  } catch (err) { console.error(err); say("Couldn't send the receipt. Check your connection and try again."); }
  btn.disabled = false; btn.innerHTML = '<i class="fas fa-paper-plane"></i> Send receipt to the platform';
});

/* My orders */
async function loadMine() {
  const box = $("#my-requests");
  try {
    orders = (await getDocs(query(collection(db, "upgrade_requests"), where("uid", "==", state.user.uid)))).docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const B = { ordered: ["warn", "Awaiting payment"], pending: ["warn", "Checking payment"], approved: ["ok", "Paid and verified"], rejected: ["red", "Not approved"] };
    box.innerHTML = orders.length ? orders.map((r) => `<div class="req"><div class="req-top"><span class="badge ${B[r.status]?.[0] || ""}">${B[r.status]?.[1] || esc(r.status)}</span><b>${money(r.amount)}</b></div>
      <small>${esc(r.orderNo || "Order")} · ${new Date(r.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</small>
      <div class="chips">${itemsOf(r).map((i) => `<span class="chip">${esc(i.name)}</span>`).join("")}</div>${r.status === "rejected" && r.adminNote ? `<div class="why"><b>Reason:</b> ${esc(r.adminNote)}</div>` : ""}
      <div class="req-act">${r.orderNo ? `<button class="btn btn-ghost btn-sm" data-inv="${r.id}"><i class="fas fa-file-invoice"></i> Invoice</button>` : ""}
        ${r.status === "ordered" || r.status === "rejected" ? `<button class="btn btn-accent btn-sm" data-pay="${r.id}"><i class="fas fa-paper-plane"></i> Send receipt</button>` : ""}
        ${r.status === "approved" && r.receiptNo ? `<button class="btn btn-primary btn-sm" data-rct="${r.id}"><i class="fas fa-print"></i> Receipt</button>` : ""}</div></div>`).join("")
      : '<div class="empty" style="padding:1rem"><i class="fas fa-receipt"></i>No orders yet. Choose functions above and press Review order.</div>';
  } catch (e) { console.error(e); box.innerHTML = '<div class="empty" style="padding:1rem">Couldn\'t load your orders.</div>'; }
}
$("#my-requests").addEventListener("click", (e) => {
  const g = (k) => orders.find((o) => o.id === e.target.closest(`[data-${k}]`)?.dataset[k]);
  const i = g("inv"), p = g("pay"), r = g("rct");
  if (i) showDoc("invoice", i); else if (p) openPay(p); else if (r) showDoc("receipt", r);
});
refresh(); await loadMine();
if (picked.size) $("#review").click();
