import { initPage, state, $, $$, esc, money, spaced, toast, fileToDataURL, featureOn, featurePrice, demoAllowed } from "../core.js";
import { db, collection, getDocs, addDoc, doc, getDoc, query, where } from "../firebase.js";
import { FEATURES, PAGE_FEATURE } from "../config.js";

await initPage("upgrade", "Upgrade");

let pay = null; const picked = new Set((new URLSearchParams(location.search).get("f") || "").split(",").filter((id) => FEATURES.some((f) => f.id === id && !featureOn(id))));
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

/* 2. Account card (bank-card style) */
function renderAccount() {
  const amt = total();
  $("#acct").innerHTML = pay?.accountNumber ? `
    <div class="acct-card"><div class="ac-top"><span class="ac-chip"></span><span class="ac-bank">${esc(pay.bankName || "Bank")}</span></div>
      <p class="ac-label">Account number</p><div class="ac-num">${esc(spaced(pay.accountNumber))}</div>
      <div class="ac-row"><div><small>Account name</small><b>${esc(pay.accountName || "")}</b></div><button type="button" class="ac-copy" id="copy"><i class="fas fa-copy"></i> Copy number</button></div>
      <div class="ac-amount"><small>Amount to pay</small><b>${money(amt)}</b></div></div>
    ${pay.note ? `<p class="ac-note"><i class="fas fa-circle-info"></i><span>${esc(pay.note)}</span></p>` : ""}`
    : '<div class="acct-empty"><i class="fas fa-triangle-exclamation"></i><span>The payment account hasn\'t been set up yet. Please contact the platform administrator.</span></div>';
  $("#copy")?.addEventListener("click", async (e) => { try { await navigator.clipboard.writeText(String(pay.accountNumber).replace(/\s+/g, "")); e.currentTarget.classList.add("done"); e.currentTarget.innerHTML = '<i class="fas fa-check"></i> Copied'; setTimeout(renderAccount, 1800); } catch { toast("Copy failed, please copy it manually", "error"); } });
}
function refresh() {
  $("#sum-list").innerHTML = chosen().length ? chosen().map((f) => `<li><span><i class="fas ${f.icon}" style="color:var(--blue);margin-right:.5rem"></i>${esc(f.name)}</span><b>${money(featurePrice(f.id))}</b></li>`).join("") : '<li style="justify-content:center;color:var(--muted)">Nothing selected yet</li>';
  $("#sum-total").textContent = money(total()); renderAccount();
}
$("#fn-grid").addEventListener("change", refresh);

/* 3. Receipt upload */
$("#rc-file").addEventListener("change", (e) => {
  const f = e.target.files[0]; if (!f) return;
  const r = new FileReader(); r.onload = () => { $("#drop-prev").src = r.result; $("#drop-prev").classList.remove("hide"); $("#drop-empty").classList.add("hide"); }; r.readAsDataURL(f);
});
const say = (t, ok) => { const m = $("#rc-msg"); m.className = "alert " + (ok ? "ok" : "error"); m.innerHTML = `<i class="fas ${ok ? "fa-circle-check" : "fa-circle-exclamation"}"></i><span>${t}</span>`; };
$("#rc-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fs = chosen(), file = $("#rc-file").files[0], sender = $("#rc-sender").value.trim();
  if (!fs.length) return say("Choose at least one function to unlock (step 1).");
  if (!sender || !$("#rc-date").value) return say("Please enter the name on the payment and the date paid.");
  if (!file) return say("Please upload a photo or screenshot of your payment receipt.");
  const btn = $("#rc-submit"); btn.disabled = true; btn.innerHTML = '<span class="loader" style="width:18px;height:18px;border-width:2px"></span> Sending…';
  try {
    await addDoc(collection(db, "upgrade_requests"), { uid: state.user.uid, email: state.user.email, featureIds: fs.map((f) => f.id), featureNames: fs.map((f) => f.name), amount: total(), senderName: sender, reference: $("#rc-ref").value.trim(), paidOn: $("#rc-date").value, note: $("#rc-note").value.trim(), receipt: await fileToDataURL(file, 1100), status: "pending", createdAt: new Date().toISOString() });
    toast("Receipt sent. We'll confirm your payment shortly."); say("Receipt sent. Your functions will be unlocked as soon as the payment is confirmed.", true);
    $("#rc-form").reset(); $("#rc-date").valueAsDate = new Date(); $("#drop-prev").classList.add("hide"); $("#drop-empty").classList.remove("hide"); $$("#fn-grid input").forEach((c) => (c.checked = false)); refresh(); loadMine();
  } catch (err) { console.error(err); say("Couldn't send the receipt. Check your connection and try again."); }
  btn.disabled = false; btn.innerHTML = '<i class="fas fa-paper-plane"></i> Send receipt for confirmation';
});

/* My payments */
async function loadMine() {
  const box = $("#my-requests");
  try {
    const rows = (await getDocs(query(collection(db, "upgrade_requests"), where("uid", "==", state.user.uid)))).docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const B = { pending: ["warn", "Checking payment"], approved: ["ok", "Approved"], rejected: ["red", "Not approved"] };
    box.innerHTML = rows.length ? rows.map((r) => `<div class="req"><div class="req-top"><span class="badge ${B[r.status]?.[0] || ""}">${B[r.status]?.[1] || esc(r.status)}</span><b>${money(r.amount)}</b></div>
      <small>${new Date(r.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</small>
      <div class="chips">${(r.featureNames || []).map((n) => `<span class="chip">${esc(n)}</span>`).join("")}</div>${r.status === "rejected" && r.adminNote ? `<div class="why"><b>Reason:</b> ${esc(r.adminNote)}</div>` : ""}</div>`).join("")
      : '<div class="empty" style="padding:1rem"><i class="fas fa-receipt"></i>No payments sent yet</div>';
  } catch (e) { console.error(e); box.innerHTML = '<div class="empty" style="padding:1rem">Couldn\'t load your payments.</div>'; }
}
refresh(); loadMine();
