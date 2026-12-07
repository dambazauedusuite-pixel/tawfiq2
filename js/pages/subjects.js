import { initPage, state, $, esc, toast, fillClassSelect, softDelete } from "../core.js";
import { db, collection, getDocs, addDoc, doc, setDoc } from "../firebase.js";

await initPage("subjects", "Subjects");
fillClassSelect($("#subject-class"));

async function load() {
  const snap = await getDocs(collection(db, "subjects"));
  const by = {};
  snap.docs.forEach((d) => { const s = d.data(); (by[s.className] ||= []).push({ id: d.id, name: s.name }); });
  const order = [...state.classes, ...Object.keys(by).filter((c) => !state.classes.includes(c))].filter((c) => by[c]);
  $("#subjects-list").innerHTML = order.length ? order.map((c) => `
    <div class="subj-group"><h4>${esc(c)} <span class="badge">${by[c].length}</span></h4>
      <div class="chips">${by[c].sort((a, b) => a.name.localeCompare(b.name)).map((s) => `<span class="chip">${esc(s.name)}<button data-del="${s.id}" title="Remove" aria-label="Remove ${esc(s.name)}"><i class="fas fa-xmark"></i></button></span>`).join("")}</div>
    </div>`).join("") : '<div class="empty"><i class="fas fa-book"></i>No subjects yet. Add the first one.</div>';
}

$("#add-subject-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#subject-name").value.trim(); if (!name) return;
  const cls = $("#subject-class").value, id = "sub_" + (cls + "_" + name).toLowerCase().replace(/[^a-z0-9]+/g, "_");
  await setDoc(doc(db, "subjects", id), { className: cls, name });   // same subject in the same class can never be saved twice
  toast("Subject added"); $("#subject-name").value = ""; $("#subject-name").focus(); load();
});
$("#subjects-list").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-del]"); if (!b || !confirm("Move this subject to the recycle bin?")) return;
  await softDelete("subjects", b.dataset.del); toast("Subject moved to recycle bin"); load();
});
load();
