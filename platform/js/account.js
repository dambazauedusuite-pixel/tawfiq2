import { initPlatform, $, esc, money, spaced, toast } from "./pcore.js";
import { db, doc, getDoc, setDoc } from "../../js/firebase.js";

const admin = await initPlatform("account", "Payment account");
const ref = doc(db, "platform_config", "payment");
const s = await getDoc(ref), d = s.exists() ? s.data() : {};
$("#a-bank").value = d.bankName || ""; $("#a-num").value = d.accountNumber || ""; $("#a-name").value = d.accountName || ""; $("#a-note").value = d.note || "";

function preview() {
  const num = $("#a-num").value.replace(/\s+/g, "");
  $("#preview").innerHTML = `<div class="acct-card"><div class="ac-top"><span class="ac-chip"></span><span class="ac-bank">${esc($("#a-bank").value || "Bank name")}</span></div>
    <p class="ac-label">Account number</p><div class="ac-num">${esc(num ? spaced(num) : "0000 000 000")}</div>
    <div class="ac-row"><div><small>Account name</small><b>${esc($("#a-name").value || "Account name")}</b></div><span class="ac-copy">Copy number</span></div>
    <div class="ac-amount"><small>Amount to pay</small><b>${money(15000)}</b></div></div>${$("#a-note").value ? `<p class="ac-note"><i class="fas fa-circle-info"></i><span>${esc($("#a-note").value)}</span></p>` : ""}`;
}
["a-bank", "a-num", "a-name", "a-note"].forEach((id) => $("#" + id).addEventListener("input", preview)); preview();
$("#acct-form").addEventListener("submit", async (e) => {
  e.preventDefault(); const num = $("#a-num").value.replace(/\s+/g, "");
  if (!/^\d{6,20}$/.test(num)) return toast("Account number should contain digits only", "error");
  try { await setDoc(ref, { bankName: $("#a-bank").value.trim(), accountNumber: num, accountName: $("#a-name").value.trim(), note: $("#a-note").value.trim(), updatedAt: new Date().toISOString(), updatedBy: admin.email }); toast("Payment account saved"); }
  catch (err) { console.error(err); toast("Could not save. Check your permissions.", "error"); }
});
