import { initPage, state, $, $$, esc, toast, fillClassSelect, fileToDataURL, softDelete, closeModal } from "../core.js";
import { db, collection, getDocs, addDoc, doc, updateDoc, query, where } from "../firebase.js";
import { ensureStudentLogins, resetStudentLogin, idCodeOf } from "../student-lib.js";

await initPage("students", "Students");
fillClassSelect($("#filter-class"), { all: true });
["new-std-class", "ed-class", "promote-from", "promote-to"].forEach((id) => fillClassSelect($("#" + id)));

let students = [], cards = new Map(), cardsReady = false;
const selected = new Set();
// every student gets a sign-in card, so they can create a password with their Student ID
async function syncLogins() {
  try { cards = await ensureStudentLogins((await getDocs(collection(db, "students"))).docs.map((d) => ({ id: d.id }))); } catch (e) { console.warn("Student sign-in cards not ready", e); }
  cardsReady = true; if (students.length) load();
}
async function load() {
  const body = $("#students-body");
  body.innerHTML = '<tr><td colspan="5"><div class="loader" style="margin:1.5rem auto"></div></td></tr>';
  const cls = $("#filter-class").value;
  const snap = await getDocs(cls === "All" ? collection(db, "students") : query(collection(db, "students"), where("class", "==", cls)));
  const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.name.localeCompare(b.name));
  students = rows;
  selected.forEach((id) => { if (!rows.some((r) => r.id === id)) selected.delete(id); });
  $("#count").textContent = `${rows.length} student${rows.length === 1 ? "" : "s"}`;
  body.innerHTML = rows.length ? rows.map((s) => `
    <tr data-id="${s.id}">
      <td data-label=""><input type="checkbox" class="row-pick" value="${s.id}" aria-label="Select ${esc(s.name)}" ${selected.has(s.id) ? "checked" : ""}></td>
      <td data-label=""><div class="mini-avatar">${s.photo ? `<img src="${s.photo}" alt="">` : esc(s.name[0] || "?")}</div></td>
      <td data-label="Name"><b>${esc(s.name)}</b><small class="sid">${idCodeOf(s.id)}${cards.get(idCodeOf(s.id))?.claimed ? " · login active" : ""}</small></td>
      <td data-label="Class"><span class="badge">${esc(s.class)}</span></td>
      <td class="end" data-label=""><a class="icon-btn" href="verify-student.html?id=${s.id}" title="View full record"><i class="fas fa-id-card"></i></a><button class="icon-btn" data-reset="${s.id}" title="Student login: ${cards.get(idCodeOf(s.id))?.claimed ? "active" : "not set up yet"}. Click to reset the password"><i class="fas fa-key"></i></button><button class="icon-btn" data-edit="${s.id}" title="Edit details"><i class="fas fa-pen"></i></button><button class="icon-btn danger" data-del="${s.id}" title="Move to recycle bin"><i class="fas fa-trash"></i></button></td>
    </tr>`).join("") : '<tr><td colspan="5"><div class="empty"><i class="fas fa-user-graduate"></i>No students found</div></td></tr>';
  search();
}
function search() {
  const t = $("#search").value.toLowerCase();
  $$("#students-body tr").forEach((r) => (r.style.display = r.textContent.toLowerCase().includes(t) ? "" : "none"));
  selection();
}
const visiblePicks = () => $$("#students-body tr").filter((r) => r.style.display !== "none").map((r) => $(".row-pick", r)).filter(Boolean);
function selection() {
  const shown = visiblePicks(), on = shown.filter((c) => c.checked).length;
  $("#sel-all").checked = shown.length > 0 && on === shown.length;
  $("#sel-all").indeterminate = on > 0 && on < shown.length;
  $("#sel-bar").classList.toggle("hide", !selected.size);
  $("#sel-count").textContent = `${selected.size} student${selected.size === 1 ? "" : "s"} selected`;
}
$("#filter-class").onchange = () => { selected.clear(); load(); };
$("#search").oninput = search;

const pickRow = (c, on) => { c.checked = on; selected[on ? "add" : "delete"](c.value); };
$("#students-body").addEventListener("change", (e) => { const c = e.target.closest(".row-pick"); if (c) { pickRow(c, c.checked); selection(); } });
$("#sel-all").onchange = (e) => { const on = e.target.checked; visiblePicks().forEach((c) => pickRow(c, on)); selection(); };
$("#sel-clear").onclick = () => { selected.clear(); $$(".row-pick").forEach((c) => (c.checked = false)); selection(); };
$("#students-body").addEventListener("click", async (e) => {
  const ed = e.target.closest("[data-edit]"); if (ed) return openEdit(ed.dataset.edit);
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

/* ---------- Edit one student ---------- */
const TEXT = ["name", "class", "gender", "dob", "guardian", "phone", "address"];
const valueOf = (st, k) => String(st[k] ?? "");
// Only the details that were actually changed are written
const changesFor = (st, read) => Object.fromEntries(TEXT.map((k) => [k, read(k).trim()]).filter(([k, v]) => v !== valueOf(st, k).trim()));
// Keeps an unusual stored value (an old class, for example) selectable, so opening the editor never changes it
const keepOption = (sel, v) => { if (v && ![...sel.options].some((o) => o.value === v)) sel.add(new Option(v, v)); sel.value = v; };
let editingId = null;
function openEdit(id) {
  const st = students.find((x) => x.id === id); if (!st) return;
  editingId = id; $("#edit-form").reset();
  TEXT.forEach((k) => { const el = $("#ed-" + k); if (el.tagName === "SELECT") keepOption(el, valueOf(st, k)); else el.value = valueOf(st, k); });
  $("#edit-modal").classList.add("active");
}
$("#edit-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const st = students.find((x) => x.id === editingId), btn = e.submitter; btn.disabled = true;
  try {
    const data = changesFor(st, (k) => $("#ed-" + k).value);
    if (data.name === "") throw new Error("empty-name");
    const f = $("#ed-photo").files[0]; if (f) data.photo = await fileToDataURL(f);
    if (Object.keys(data).length) { await updateDoc(doc(db, "students", st.id), data); toast("Student details saved"); load(); }
    closeModal("edit-modal");
  } catch (err) { console.error(err); toast(err.message === "empty-name" ? "The name cannot be empty" : "Could not save changes", "error"); }
  btn.disabled = false;
});

/* ---------- Edit many students at once ---------- */
let batch = [];
const classOptions = (v) => [...new Set(["", ...state.classes, v])].map((c) => `<option value="${esc(c)}"${c === v ? " selected" : ""}>${c ? esc(c) : "Select…"}</option>`).join("");
const genderOptions = (v) => [...new Set(["", "Male", "Female", v])].map((g) => `<option value="${esc(g)}"${g === v ? " selected" : ""}>${g ? esc(g) : "Select…"}</option>`).join("");
const LABEL = { name: "Full name", class: "Class", gender: "Gender", dob: "Date of birth", guardian: "Parent / guardian", phone: "Guardian phone", address: "Home address" };
function cellHTML(st, k) {
  const v = valueOf(st, k), attr = `data-k="${k}"`;
  const input = k === "class" ? `<select class="select" ${attr}>${classOptions(v)}</select>`
    : k === "gender" ? `<select class="select" ${attr}>${genderOptions(v)}</select>`
    : `<input class="input" ${attr} type="${k === "dob" ? "date" : "text"}" value="${esc(v)}" ${k === "name" ? "required" : ""} ${k === "phone" ? 'inputmode="tel"' : ""}>`;
  return `<label class="bk-${k}"><small>${LABEL[k]}</small>${input}</label>`;
}
$("#bulk-open").onclick = () => {
  batch = students.filter((x) => selected.has(x.id)); if (!batch.length) return;
  $("#bulk-title").textContent = `Edit ${batch.length} student${batch.length === 1 ? "" : "s"}`;
  $("#bulk-rows").innerHTML = batch.map((st, i) => `<fieldset class="bk" data-i="${i}"><legend>${i + 1}. ${esc(st.name)}</legend>${TEXT.map((k) => cellHTML(st, k)).join("")}</fieldset>`).join("");
  allValueInput(); markChanges(); $("#bulk-modal").classList.add("active");
};
function allValueInput() {
  const k = $("#all-field").value;
  $("#all-value").innerHTML = k === "class" ? `<select class="select" id="all-input">${classOptions("")}</select>` : k === "gender" ? `<select class="select" id="all-input">${genderOptions("")}</select>` : `<input class="input" id="all-input" placeholder="New ${LABEL[k].toLowerCase()}">`;
}
$("#all-field").onchange = allValueInput;
$("#all-apply").onclick = () => {
  const k = $("#all-field").value, v = $("#all-input").value.trim();
  if (!v) return toast("Choose or type the new value first", "error");
  $$(`#bulk-rows [data-k="${k}"]`).forEach((el) => (el.value = v));
  markChanges(); toast("Filled in. Check, then press Save.");
};
function pending() {
  return $$("#bulk-rows .bk").map((row) => { const st = batch[+row.dataset.i]; return { st, row, data: changesFor(st, (k) => $(`[data-k="${k}"]`, row).value) }; }).filter((x) => Object.keys(x.data).length);
}
function markChanges() {
  $$("#bulk-rows .bk").forEach((row) => $$("[data-k]", row).forEach((el) => el.classList.toggle("changed", el.value.trim() !== valueOf(batch[+row.dataset.i], el.dataset.k).trim())));
  const n = pending().length;
  $("#bulk-sum").textContent = n ? `${n} student${n === 1 ? "" : "s"} changed` : "No changes yet";
  $("#bulk-save").disabled = !n;
}
$("#bulk-rows").addEventListener("input", markChanges);
$("#bulk-rows").addEventListener("change", markChanges);
const closeBulk = () => { if (!pending().length || confirm("Close without saving your changes?")) closeModal("bulk-modal"); };
$("#bulk-x").onclick = $("#bulk-cancel").onclick = closeBulk;
$("#bulk-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const list = pending(); if (!list.length) return;
  if (list.some((x) => x.data.name === "")) return toast("A name cannot be empty", "error");
  if (!confirm(`Save changes to ${list.length} student${list.length === 1 ? "" : "s"}?`)) return;
  const btn = $("#bulk-save"); btn.disabled = true;
  let done = 0;
  try {
    for (const part of chunks(list, 25)) await Promise.all(part.map(async (x) => { await updateDoc(doc(db, "students", x.st.id), x.data); Object.assign(x.st, x.data); done++; }));
    toast(`${done} student${done === 1 ? "" : "s"} updated`); closeModal("bulk-modal"); selected.clear(); load();
  } catch (err) { console.error(err); toast(`Only ${done} of ${list.length} saved. Press Save to try the rest.`, "error"); markChanges(); load(); }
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
$("#students-body").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-reset]"); if (!b) return;
  const s = students.find((x) => x.id === b.dataset.reset); if (!s) return;
  const on = cards.get(idCodeOf(s.id))?.claimed;
  if (!confirm(`${on ? "Reset the login of" : "Re-open the first-time login for"} ${s.name} (${idCodeOf(s.id)})?\n\nThe old password will stop working. ${s.name.split(" ")[0]} then signs in with the Student ID and creates a new password.`)) return;
  try { await resetStudentLogin(s.id); toast("Login reset. The student can create a new password now."); await syncLogins(); } catch (err) { console.error(err); toast("Could not reset the login", "error"); }
});
load(); syncLogins();
