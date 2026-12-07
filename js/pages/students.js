import { initPage, state, $, $$, esc, toast, fillClassSelect, fileToDataURL, softDelete, closeModal } from "../core.js";
import { db, collection, getDocs, addDoc, doc, updateDoc, query, where } from "../firebase.js";

await initPage("students", "Students");
fillClassSelect($("#filter-class"), { all: true });
["new-std-class", "promote-from", "promote-to"].forEach((id) => fillClassSelect($("#" + id)));

async function load() {
  const body = $("#students-body");
  body.innerHTML = '<tr><td colspan="4"><div class="loader" style="margin:1.5rem auto"></div></td></tr>';
  const cls = $("#filter-class").value;
  const snap = await getDocs(cls === "All" ? collection(db, "students") : query(collection(db, "students"), where("class", "==", cls)));
  const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.name.localeCompare(b.name));
  $("#count").textContent = `${rows.length} student${rows.length === 1 ? "" : "s"}`;
  body.innerHTML = rows.length ? rows.map((s) => `
    <tr>
      <td data-label=""><div class="mini-avatar">${s.photo ? `<img src="${s.photo}" alt="">` : esc(s.name[0] || "?")}</div></td>
      <td data-label="Name"><b>${esc(s.name)}</b></td>
      <td data-label="Class"><span class="badge">${esc(s.class)}</span></td>
      <td class="end" data-label=""><a class="icon-btn" href="verify-student.html?id=${s.id}" title="View full record"><i class="fas fa-id-card"></i></a><button class="icon-btn danger" data-del="${s.id}" title="Move to recycle bin"><i class="fas fa-trash"></i></button></td>
    </tr>`).join("") : '<tr><td colspan="4"><div class="empty"><i class="fas fa-user-graduate"></i>No students found</div></td></tr>';
  search();
}
function search() {
  const t = $("#search").value.toLowerCase();
  $$("#students-body tr").forEach((r) => (r.style.display = r.textContent.toLowerCase().includes(t) ? "" : "none"));
}
$("#filter-class").onchange = load;
$("#search").oninput = search;

$("#students-body").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-del]"); if (!b || !confirm("Move this student to the recycle bin?")) return;
  await softDelete("students", b.dataset.del); toast("Student moved to recycle bin"); load();
});

$("#create-student-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = e.submitter; btn.disabled = true;
  try {
    const f = $("#new-std-photo").files[0];
    await addDoc(collection(db, "students"), { name: $("#new-std-name").value.trim(), class: $("#new-std-class").value, gender: $("#new-std-gender").value, dob: $("#new-std-dob").value, guardian: $("#new-std-guardian").value.trim(), phone: $("#new-std-phone").value.trim(), address: $("#new-std-address").value.trim(), photo: f ? await fileToDataURL(f) : null, createdAt: new Date() });
    toast("Student added"); closeModal("add-student-modal"); e.target.reset(); load();
  } catch (err) { console.error(err); toast("Could not add student", "error"); }
  btn.disabled = false;
});

/* Promote */
async function loadPromote() {
  const box = $("#promote-list"); box.innerHTML = '<div class="loader"></div>';
  const snap = await getDocs(query(collection(db, "students"), where("class", "==", $("#promote-from").value)));
  box.innerHTML = snap.empty ? '<div class="empty">No students in this class.</div>' : snap.docs.map((d) =>
    `<li><label class="check" style="color:inherit"><input type="checkbox" class="pk" value="${d.id}" checked> ${esc(d.data().name)}</label></li>`).join("");
}
$("#open-promote").addEventListener("click", loadPromote);
$("#promote-from").onchange = loadPromote;
$("#pick-all").onclick = () => $$(".pk").forEach((c) => (c.checked = true));
$("#pick-none").onclick = () => $$(".pk").forEach((c) => (c.checked = false));
$("#do-promote").onclick = async () => {
  const to = $("#promote-to").value, ids = $$(".pk:checked").map((c) => c.value);
  if (!ids.length) return toast("No students selected", "error");
  if (!confirm(`Promote ${ids.length} student(s) to ${to}?`)) return;
  try { await Promise.all(ids.map((id) => updateDoc(doc(db, "students", id), { class: to }))); toast("Students promoted"); closeModal("promote-modal"); load(); }
  catch (err) { console.error(err); toast("Promotion failed", "error"); }
};

/* ---------- Promote ALL classes at once ---------- */
let ladder = [], lastMove = null;
const hasNum = (c) => /\d/.test(c);
async function loadLadder() {
  const box = $("#pa-list"); box.innerHTML = '<div class="loader" style="margin:1.5rem auto"></div>';
  const snap = await getDocs(collection(db, "students")), by = {};
  snap.docs.forEach((d) => { (by[d.data().class] ||= []).push(d.id); });
  const cls = state.classes;
  // default: each class moves to the next one in the list. The last class, and a class that is followed by one with no number (e.g. Primary 6 then Islamiyya), stays.
  ladder = cls.map((c, i) => { const next = cls[i + 1], stay = !next || (hasNum(c) && !hasNum(next)); return { from: c, ids: by[c] || [], to: stay ? c : next, on: !stay && (by[c] || []).length > 0 }; });
  box.innerHTML = ladder.map((r, i) => `<div class="pa-row${r.ids.length ? "" : " empty-row"}" data-i="${i}">
    <label class="pa-from"><input type="checkbox" class="pa-on" ${r.on ? "checked" : ""} ${r.ids.length ? "" : "disabled"}><span><b>${esc(r.from)}</b><small>${r.ids.length} student${r.ids.length === 1 ? "" : "s"}</small></span></label>
    <i class="fas fa-arrow-right pa-arrow"></i>
    <select class="select pa-to">${cls.map((c) => `<option value="${esc(c)}"${c === r.to ? " selected" : ""}>${c === r.from ? `Stay in ${esc(c)}` : esc(c)}</option>`).join("")}</select></div>`).join("") || '<div class="empty">Add classes in Settings first.</div>';
  paSummary();
}
function paRead() { return $$("#pa-list .pa-row").map((row) => { const r = ladder[+row.dataset.i]; return { ...r, on: $(".pa-on", row).checked && r.ids.length > 0, to: $(".pa-to", row).value }; }); }
function paSummary() {
  const rows = paRead(), mv = rows.filter((r) => r.on && r.to !== r.from), n = mv.reduce((a, r) => a + r.ids.length, 0);
  $$("#pa-list .pa-row").forEach((row, i) => row.classList.toggle("moving", rows[i].on && rows[i].to !== rows[i].from));
  $("#pa-sum").innerHTML = n ? `<i class="fas fa-users"></i> <b>${n}</b> student${n > 1 ? "s" : ""} in <b>${mv.length}</b> class${mv.length > 1 ? "es" : ""} will move up.` : '<i class="fas fa-circle-info"></i> Nothing will move yet. Tick a class and choose where it goes.';
  $("#pa-go").disabled = !n;
}
$("#open-promote-all").addEventListener("click", loadLadder);
$("#pa-list").addEventListener("change", paSummary);
const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
async function applyMoves(moves) { for (const part of chunks(moves, 25)) await Promise.all(part.map((m) => updateDoc(doc(db, "students", m.id), { class: m.to }))); }
$("#pa-go").onclick = async () => {
  const mv = paRead().filter((r) => r.on && r.to !== r.from); if (!mv.length) return;
  const lines = mv.map((r) => `${r.from} → ${r.to}  (${r.ids.length})`).join("\n");
  if (!confirm(`Promote ${mv.reduce((a, r) => a + r.ids.length, 0)} students?\n\n${lines}\n\nEach student moves only ONE step.`)) return;
  const btn = $("#pa-go"); btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Promoting…';
  try {
    // every student's old class was recorded before anything is written, so nobody can be moved twice
    const moves = mv.flatMap((r) => r.ids.map((id) => ({ id, from: r.from, to: r.to })));
    await applyMoves(moves); lastMove = moves;
    toast(`${moves.length} students promoted`); $("#pa-undo").classList.remove("hide"); load(); await loadLadder();
  } catch (err) { console.error(err); toast("Promotion failed. Some students may have moved, please check.", "error"); }
  btn.innerHTML = '<i class="fas fa-stairs"></i> Promote everyone'; paSummary();
};
$("#pa-undo").onclick = async () => {
  if (!lastMove || !confirm(`Undo the last promotion and move ${lastMove.length} students back?`)) return;
  try { await applyMoves(lastMove.map((m) => ({ id: m.id, to: m.from }))); lastMove = null; $("#pa-undo").classList.add("hide"); toast("Promotion undone"); load(); loadLadder(); }
  catch (err) { console.error(err); toast("Could not undo", "error"); }
};
load();
