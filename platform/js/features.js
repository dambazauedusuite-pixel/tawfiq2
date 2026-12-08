import { initPlatform, $, $$, esc, money, toast, FEATURES } from "./pcore.js";
import { db, doc, getDoc, setDoc } from "../../js/firebase.js";

await initPlatform("features", "Functions");
const ref = doc(db, "platform_config", "features");
let f = {};
const on = (id) => f[id]?.enabled !== false, tryable = (id) => f[id]?.demo !== false, price = (x) => Number(f[x.id]?.price ?? x.price);

function render() {
  $("#fn-summary").textContent = `${FEATURES.filter((x) => on(x.id)).length} of ${FEATURES.length} functions are active for the school.`;
  $("#fgrid").innerHTML = FEATURES.map((x) => `<div class="fcard${on(x.id) ? "" : " off"}"><div class="fc-top"><span class="fc-ic"><i class="fas ${x.icon}"></i></span><b>${esc(x.name)}</b>
    <label class="switch" title="${on(x.id) ? "Active" : "Locked"}"><input type="checkbox" data-sw="${x.id}" ${on(x.id) ? "checked" : ""} aria-label="Enable ${esc(x.name)}"><span></span></label></div>
    <p>${esc(x.desc)}</p><div class="fc-foot"><div class="field"><label>Price (₦)</label><input class="input" type="number" min="0" step="100" data-price="${x.id}" value="${price(x)}"></div><span class="badge ${on(x.id) ? "ok" : "red"}">${on(x.id) ? "Active" : "Locked"}</span></div>
    <label class="check fc-demo"><input type="checkbox" data-demo="${x.id}" ${tryable(x.id) ? "checked" : ""}> Allow staff to try a demo while locked</label></div>`).join("");
}
async function save(patch, msg) { try { await setDoc(ref, { features: patch }, { merge: true }); if (patch.applications?.enabled !== undefined) await setDoc(doc(db, "platform_config", "public"), { applications: patch.applications.enabled }, { merge: true }); toast(msg); } catch (e) { console.error(e); toast("Could not save. Check your permissions.", "error"); await reload(); } }
async function reload() { const s = await getDoc(ref); f = s.exists() ? s.data().features || {} : {}; render(); }

$("#fgrid").addEventListener("change", async (e) => {
  const sw = e.target.closest("[data-sw]"), pr = e.target.closest("[data-price]"), dm = e.target.closest("[data-demo]");
  if (dm) { f[dm.dataset.demo] = { ...f[dm.dataset.demo], demo: dm.checked }; await save({ [dm.dataset.demo]: { demo: dm.checked } }, dm.checked ? "Demo allowed" : "Demo switched off"); }
  if (sw) { f[sw.dataset.sw] = { ...f[sw.dataset.sw], enabled: sw.checked }; render(); await save({ [sw.dataset.sw]: { enabled: sw.checked } }, sw.checked ? "Function unlocked" : "Function locked"); }
  if (pr) { const v = Math.max(0, Number(pr.value) || 0); f[pr.dataset.price] = { ...f[pr.dataset.price], price: v }; await save({ [pr.dataset.price]: { price: v } }, `Price set to ${money(v)}`); }
});
const bulk = (v) => { FEATURES.forEach((x) => (f[x.id] = { ...f[x.id], enabled: v })); render(); return save(Object.fromEntries(FEATURES.map((x) => [x.id, { enabled: v }])), v ? "All functions unlocked" : "All functions locked"); };
$("#all-on").onclick = () => bulk(true);
$("#all-off").onclick = () => confirm("Lock every function for the school?") && bulk(false);
await reload();
