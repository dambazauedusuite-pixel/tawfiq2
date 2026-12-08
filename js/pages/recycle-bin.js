import { initPage, $, esc, toast } from "../core.js";
import { setReceiptStatus } from "../receipt.js";
import { db, collection, getDocs, doc, getDoc, setDoc, deleteDoc } from "../firebase.js";

await initPage("recycle-bin", "Recycle Bin");

const label = (i) => ({ students: i.data.name, subjects: i.data.name, classes: i.data.name, sessions: i.data.name, receipts: `${i.data.receiptNo || "N/A"} · ${i.data.student || ""}`, fee_payments: `${i.data.receiptNo || "N/A"} · ${i.data.student || ""} · ₦${i.data.amount || 0}` }[i.originalCollection] || i.originalId);
const ICON = { students: "fa-user-graduate", subjects: "fa-book", receipts: "fa-receipt", fee_payments: "fa-wallet", classes: "fa-layer-group", sessions: "fa-calendar" };

async function load() {
  const snap = await getDocs(collection(db, "recycle_bin"));
  const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.deletedAt?.seconds || 0) - (a.deletedAt?.seconds || 0));
  $("#bin-count").textContent = rows.length;
  $("#bin-body").innerHTML = rows.length ? rows.map((i) => `
    <tr><td data-label="Type"><span class="badge"><i class="fas ${ICON[i.originalCollection] || "fa-file"}"></i> ${esc(i.originalCollection)}</span></td>
    <td data-label="Item"><b>${esc(label(i))}</b></td>
    <td data-label="Deleted">${i.deletedAt ? new Date(i.deletedAt.seconds * 1000).toLocaleString() : "Unknown"}</td>
    <td class="end" data-label=""><button class="btn btn-soft btn-sm" data-restore="${i.id}"><i class="fas fa-rotate-left"></i> Restore</button> <button class="btn btn-danger-soft btn-sm" data-purge="${i.id}"><i class="fas fa-trash"></i> Delete forever</button></td></tr>`).join("")
    : '<tr><td colspan="4"><div class="empty"><i class="fas fa-trash-can"></i>The recycle bin is empty</div></td></tr>';
}
$("#bin-body").addEventListener("click", async (e) => {
  const r = e.target.closest("[data-restore]"), p = e.target.closest("[data-purge]");
  try {
    if (r) {
      const ref = doc(db, "recycle_bin", r.dataset.restore), s = await getDoc(ref); if (!s.exists()) return;
      const { originalCollection, originalId, data } = s.data();
      await setDoc(doc(db, originalCollection, originalId), data); await deleteDoc(ref); if (originalCollection === "receipts" || originalCollection === "fee_payments") await setReceiptStatus(data, "Valid"); toast("Item restored"); load();
    } else if (p && confirm("Permanently delete this item? This cannot be undone.")) {
      await deleteDoc(doc(db, "recycle_bin", p.dataset.purge)); toast("Deleted permanently"); load();
    }
  } catch (err) { console.error(err); toast("Action failed", "error"); }
});
load();
