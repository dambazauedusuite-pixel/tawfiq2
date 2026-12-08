import { initPage, state, $, esc, money, toast, fillClassSelect, fillSessionTerm, softDelete, printHTML } from "../core.js";
import { db, collection, getDocs, addDoc, query, where } from "../firebase.js";
import { buildReceipt, setReceiptStatus } from "../receipt.js";

await initPage("receipts", "Receipts");
fillClassSelect($("#receipt-class"));
fillSessionTerm($("#receipt-session"), null);
$("#receipt-date").valueAsDate = new Date();

async function loadStudents() {
  const sel = $("#receipt-student"); sel.innerHTML = "<option>Loading…</option>";
  const snap = await getDocs(query(collection(db, "students"), where("class", "==", $("#receipt-class").value)));
  const list = snap.docs.map((d) => ({ id: d.id, name: d.data().name })).sort((a, b) => a.name.localeCompare(b.name));
  sel.innerHTML = list.length ? list.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join("") : '<option value="">No students in this class</option>';
}
$("#receipt-class").onchange = loadStudents;

let all = [];
async function loadHistory() {
  const snap = await getDocs(collection(db, "receipts"));
  all = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));
  renderHistory();
}
function renderHistory() {
  const t = $("#history-search").value.toLowerCase();
  const rows = all.filter((r) => `${r.receiptNo} ${r.student} ${r.purpose}`.toLowerCase().includes(t));
  $("#history-body").innerHTML = rows.length ? rows.map((r) => `
    <tr><td data-label="No."><span class="mono">${esc(r.receiptNo)}</span></td><td data-label="Student"><b>${esc(r.student)}</b><br><small class="hint">${esc(r.purpose)}</small></td>
    <td data-label="Amount"><b>${money(r.amount)}</b></td><td data-label="Date">${esc(r.date)}</td>
    <td class="end" data-label=""><button class="icon-btn" data-print="${r.id}" title="Print"><i class="fas fa-print"></i></button><button class="icon-btn danger" data-del="${r.id}" title="Move to recycle bin"><i class="fas fa-trash"></i></button></td></tr>`).join("")
    : '<tr><td colspan="5"><div class="empty"><i class="fas fa-receipt"></i>No receipts found</div></td></tr>';
}
$("#history-search").oninput = renderHistory;
$("#history-body").addEventListener("click", async (e) => {
  const p = e.target.closest("[data-print]"), d = e.target.closest("[data-del]");
  if (p) return printHTML(await buildReceipt(all.find((r) => r.id === p.dataset.print)));
  if (d && confirm("Move this receipt to the recycle bin?")) { const gone = all.find((r) => r.id === d.dataset.del); await softDelete("receipts", d.dataset.del); await setReceiptStatus(gone, "Cancelled"); toast("Receipt moved to recycle bin"); loadHistory(); }
});

$("#receipt-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const sSel = $("#receipt-student"), studentId = sSel.value, student = sSel.selectedOptions[0]?.textContent; if (!studentId) return toast("Choose a student", "error");
  const d = new Date(), no = `DA-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}-${Math.floor(1000 + Math.random() * 9000)}`;
  const data = { receiptNo: no, student, studentId, class: $("#receipt-class").value, amount: $("#receipt-amount").value, purpose: $("#receipt-purpose").value.trim(), date: $("#receipt-date").value, session: $("#receipt-session").value, timestamp: d };
  const btn = e.submitter; btn.disabled = true;
  try { await addDoc(collection(db, "receipts"), data); toast(`Receipt ${no} saved`); e.target.reset(); $("#receipt-date").valueAsDate = new Date(); loadHistory(); printHTML(await buildReceipt(data)); }
  catch (err) { console.error(err); toast("Could not save receipt", "error"); }
  btn.disabled = false;
});

$("#validate-btn").onclick = async () => {
  const no = $("#validate-no").value.trim().toUpperCase(), out = $("#validate-out"); if (!no) return;
  const snap = await getDocs(query(collection(db, "receipts"), where("receiptNo", "==", no)));
  out.classList.remove("hide");
  if (snap.empty) { out.className = "alert error"; out.innerHTML = `<i class="fas fa-circle-xmark"></i><span>No receipt found with number <b>${esc(no)}</b>.</span>`; return; }
  const r = snap.docs[0].data(); out.className = "alert ok";
  out.innerHTML = `<i class="fas fa-circle-check"></i><span><b>Valid receipt.</b> ${esc(r.student)} (${esc(r.class)}) paid ${money(r.amount)} for ${esc(r.purpose)} on ${esc(r.date)}.</span>`;
};
loadStudents(); loadHistory();
