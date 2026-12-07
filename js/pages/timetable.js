import { initPage, $, $$, esc, toast, fillClassSelect, fillSessionTerm, printHTML } from "../core.js";
import { db, collection, getDocs, addDoc, doc, updateDoc, query, where } from "../firebase.js";
import { timetableHTML } from "../templates.js";

await initPage("timetable", "Timetable");
fillClassSelect($("#tt-class")); fillSessionTerm($("#tt-session"), $("#tt-term"));

const DEFAULT = () => ({ headers: ["8:00-8:40", "8:40-9:20", "9:20-10:00", "Break", "10:30-11:10", "11:10-11:50", "11:50-12:30"], rows: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], values: {} });
let docId = "";
const meta = () => ({ className: $("#tt-class").value, session: $("#tt-session").value, term: $("#tt-term").value });

function render(t) {
  $("#tt-table").innerHTML = `<thead><tr><th class="corner">Day / Time</th>${t.headers.map((h, i) => `<th><input class="tt-h" data-i="${i}" value="${esc(h)}" aria-label="Period ${i + 1}"></th>`).join("")}</tr></thead>
    <tbody>${t.rows.map((r, ri) => `<tr><td class="day"><input class="tt-r" data-i="${ri}" value="${esc(r)}" aria-label="Day ${ri + 1}"></td>${t.headers.map((_, ci) => `<td><input class="tt-c" data-key="${ri}-${ci}" value="${esc(t.values[`${ri}-${ci}`] || "")}" placeholder="…"></td>`).join("")}</tr>`).join("")}</tbody>`;
  $("#tt-wrap").classList.remove("hide");
}
function scrape() {
  const values = {}; $$(".tt-c").forEach((i) => { if (i.value.trim()) values[i.dataset.key] = i.value; });
  return { headers: $$(".tt-h").map((i) => i.value), rows: $$(".tt-r").map((i) => i.value), values };
}

async function load() {
  const m = meta();
  const snap = await getDocs(query(collection(db, "timetable"), where("class", "==", m.className), where("session", "==", m.session), where("term", "==", m.term)));
  let t = DEFAULT(); docId = "";
  if (!snap.empty) {
    docId = snap.docs[0].id;
    try { const p = JSON.parse(snap.docs[0].data().json); t = p.headers ? p : { ...t, values: p }; } catch (e) { console.error(e); }
  }
  render(t);
}
$("#tt-load").onclick = load;

const mutate = (fn) => { const t = scrape(); fn(t); render(t); };
$("#add-col").onclick = () => mutate((t) => t.headers.push("New Period"));
$("#add-row").onclick = () => mutate((t) => t.rows.push("New Day"));
$("#del-col").onclick = () => mutate((t) => { if (t.headers.length > 1) { t.headers.pop(); Object.keys(t.values).forEach((k) => k.endsWith(`-${t.headers.length}`) && delete t.values[k]); } });
$("#del-row").onclick = () => mutate((t) => { if (t.rows.length > 1) { t.rows.pop(); Object.keys(t.values).forEach((k) => k.startsWith(`${t.rows.length}-`) && delete t.values[k]); } });

$("#tt-save").onclick = async () => {
  const m = meta(), payload = { class: m.className, session: m.session, term: m.term, json: JSON.stringify(scrape()) };
  try {
    if (docId) await updateDoc(doc(db, "timetable", docId), payload); else docId = (await addDoc(collection(db, "timetable"), payload)).id;
    toast("Timetable saved");
  } catch (err) { console.error(err); toast("Could not save timetable", "error"); }
};
$("#tt-print").onclick = () => printHTML(timetableHTML(scrape(), meta()), { landscape: true });
load();
