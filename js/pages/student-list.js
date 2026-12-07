import { initPage, state, $, $$, esc, toast, optionsHTML, qrDataURL, printHTML, mountPreview, randomId, registerVerification } from "../core.js";
import { db, collection, getDocs } from "../firebase.js";
import { studentListHTML } from "../templates.js";
import { studentListWorkbook, saveBuffer } from "../excel.js";

await initPage("student-list", "Student List");
const COLS = [["photo", "Photo"], ["id", "Student ID"], ["class", "Class"], ["gender", "Gender"], ["dob", "Date of birth"], ["guardian", "Parent / guardian"], ["phone", "Phone"], ["address", "Address"], ["adm", "Admission no."]];
const ON = new Set(["id", "class", "gender", "dob", "guardian", "phone"]);
$("#sl-class").innerHTML = '<option value="All">All classes</option>' + optionsHTML(state.classes);
$("#sl-cols").innerHTML = COLS.map(([k, l]) => `<label><input type="checkbox" value="${k}" ${ON.has(k) ? "checked" : ""}> ${l}</label>`).join("");

const students = (await getDocs(collection(db, "students"))).docs.map((d) => ({ id: d.id, idCode: "DA-" + d.id.slice(0, 6).toUpperCase(), name: d.data().name || "", class: d.data().class || "", gender: d.data().gender || "", dob: d.data().dob || "", guardian: d.data().guardian || "", phone: d.data().phone || "", address: d.data().address || "", admissionNo: d.data().admissionNo || "", photo: d.data().photo || "" }));
const ci = (c) => { const i = state.classes.indexOf(c); return i < 0 ? 99 : i; };
const cols = () => ["name", ...$$("#sl-cols input:checked").map((c) => c.value)];
function rows() {
  const c = $("#sl-class").value, r = students.filter((s) => c === "All" || s.class === c);
  return r.sort((a, b) => ($("#sl-sort").value === "class" || $("#sl-group").checked ? ci(a.class) - ci(b.class) : 0) || a.name.localeCompare(b.name));
}
const title = () => ($("#sl-class").value === "All" ? "All classes" : $("#sl-class").value);
function show() {
  const r = rows(); $("#sl-count").textContent = `${r.length} student${r.length === 1 ? "" : "s"} · ${title()}`;
  $("#sl-body").innerHTML = r.length ? r.slice(0, 300).map((s, i) => `<tr><td data-label="#">${i + 1}</td><td data-label="Name"><b>${esc(s.name)}</b></td><td data-label="Class"><span class="badge">${esc(s.class)}</span></td><td data-label="Gender">${esc(s.gender || "—")}</td><td data-label="Guardian">${esc(s.guardian || "—")}</td><td data-label="Phone">${esc(s.phone || "—")}</td></tr>`).join("") + (r.length > 300 ? `<tr><td colspan="6" class="hint" style="text-align:center">…and ${r.length - 300} more (all are included when you print or export)</td></tr>` : "")
    : '<tr><td colspan="6"><div class="empty"><i class="fas fa-user-graduate"></i>No students in this class yet</div></td></tr>';
}
["sl-class", "sl-sort", "sl-group"].forEach((id) => $("#" + id).addEventListener("change", show)); $("#sl-cols").addEventListener("change", show);
$("#sl-class").addEventListener("change", () => { $("#sl-group").checked = $("#sl-class").value === "All"; show(); });

async function register(r) {
  const code = randomId("SL"), url = await registerVerification(code, { type: "Student List", studentName: `Student list · ${title()}`, class: title(), session: state.activeSession, count: r.length });
  return { code, url, qr: await qrDataURL(url, 150) };
}
async function build() {
  const r = rows(); if (!r.length) { toast("There are no students to list", "error"); return null; }
  const v = await register(r);
  return studentListHTML(r, { title: title(), session: state.activeSession, code: v.code, qr: v.qr, cols: cols(), grouped: $("#sl-group").checked && $("#sl-class").value === "All", classOrder: state.classes });
}
$("#b-print").onclick = async () => { const h = await build(); if (h) printHTML(h, { landscape: true }); };
$("#sl-print2").onclick = $("#b-print").onclick;
$("#b-prev").onclick = async () => { const h = await build(); if (h) { $("#sl-modal").classList.add("active"); mountPreview($("#sl-stage"), h, true); } };

$("#b-xlsx").onclick = async () => {
  const r = rows(); if (!r.length) return toast("There are no students to export", "error");
  const btn = $("#b-xlsx"); btn.disabled = true; btn.innerHTML = '<span class="loader" style="width:18px;height:18px;border-width:2px"></span> Building…';
  try {
    const v = await register(r), on = cols(), fd = (d) => (d ? new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "");
    const spec = { name: { header: "Full name", width: 34, get: (s) => s.name, bold: true }, id: { header: "Student ID", width: 15, get: (s) => s.idCode, align: "center" }, class: { header: "Class", width: 14, get: (s) => s.class, align: "center" }, gender: { header: "Gender", width: 10, get: (s) => s.gender, align: "center" }, dob: { header: "Date of birth", width: 16, get: (s) => fd(s.dob), align: "center" }, guardian: { header: "Parent / guardian", width: 28, get: (s) => s.guardian }, phone: { header: "Phone", width: 16, get: (s) => s.phone, align: "center" }, address: { header: "Address", width: 36, get: (s) => s.address }, adm: { header: "Admission no.", width: 16, get: (s) => s.admissionNo, align: "center" } };
    const columns = [{ header: "S/N", width: 7, get: (s, i) => i + 1, align: "center" }, ...["name", "id", "class", "gender", "dob", "guardian", "phone", "address", "adm"].filter((k) => on.includes(k)).map((k) => spec[k])];
    const summary = state.classes.map((c) => { const x = r.filter((s) => s.class === c); return { class: c, boys: x.filter((s) => s.gender === "Male").length, girls: x.filter((s) => s.gender === "Female").length, none: x.filter((s) => !s.gender).length, total: x.length }; }).filter((x) => x.total);
    saveBuffer(await studentListWorkbook(r, { title: title(), session: state.activeSession, columns, qr: v.qr, code: v.code, url: v.url, summary }), `${state.school.name.replace(/\s+/g, "-")}-Student-List-${title().replace(/\s+/g, "-")}.xlsx`);
    toast("Excel file downloaded");
  } catch (e) { console.error(e); toast("Could not build the Excel file. Check your internet connection and try again.", "error"); }
  btn.disabled = false; btn.innerHTML = '<i class="fas fa-file-excel"></i> Download Excel';
};
show();
