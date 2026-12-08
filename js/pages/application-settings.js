import { initPage, state, $, $$, esc, toast, qrDataURL } from "../core.js";
import { db, doc, getDoc, setDoc, updateDoc } from "../firebase.js";
import { APP_FORM_DEFAULT, APPLY_LINK, APPLY_URL, FIELD_TYPES } from "../config.js";

await initPage("application-settings", "Application Form");
const ref = doc(db, "application_config", "main");
const ICON = { text: "fa-font", textarea: "fa-align-left", select: "fa-list", date: "fa-calendar", tel: "fa-phone", email: "fa-envelope", number: "fa-hashtag", photo: "fa-camera", class: "fa-layer-group" };
let cfg = null, editing = null;

const snap = await getDoc(ref);
if (snap.exists()) { cfg = snap.data(); show(); } else $("#as-empty").classList.remove("hide"), $("#save-bar").classList.add("hide");

$("#create-link").onclick = async () => {
  cfg = { ...APP_FORM_DEFAULT(), classOptions: [...state.classes], createdAt: new Date().toISOString() }; cfg.letter.session = state.activeSession || "";
  await setDoc(ref, cfg); toast("Application link created"); show();
};

function show() {
  $("#as-empty").classList.add("hide"); $("#as-main").classList.remove("hide"); $("#save-bar").classList.remove("hide");
  $("#cf-title").value = cfg.title || ""; $("#cf-intro").value = cfg.intro || ""; $("#cf-closed").value = cfg.closedMessage || "";
  const L = cfg.letter || {}; $("#ls-session").value = L.session || ""; $("#ls-resume").value = L.resumption || ""; $("#ls-reqs").value = (L.requirements || []).join("\n"); $("#ls-fee").value = L.feeNote || ""; $("#ls-notes").value = L.notes || "";
  $("#cf-classes").innerHTML = state.classes.map((c) => `<label><input type="checkbox" value="${esc(c)}" ${(cfg.classOptions || state.classes).includes(c) ? "checked" : ""}> ${esc(c)}</label>`).join("");
  $("#lk-main").textContent = APPLY_LINK; $("#lk-alt").textContent = APPLY_URL; $("#lk-alt").href = APPLY_URL; $("#lk-open").href = APPLY_URL;
  qrDataURL(APPLY_LINK, 220).then((u) => { $("#lk-qr").href = u; });
  state$(); builder();
}
function state$() { const on = cfg.enabled !== false; $("#as-enabled").checked = on; $("#as-status").classList.toggle("off", !on); $("#as-state-t").textContent = on ? "OPEN" : "CLOSED"; $("#as-state-p").textContent = on ? "Parents can apply using your link." : "Parents see a “closed” message. They can still check an existing application."; }
$("#as-enabled").addEventListener("change", async (e) => { cfg.enabled = e.target.checked; state$(); await setDoc(ref, { enabled: cfg.enabled }, { merge: true }); toast(cfg.enabled ? "Applications are now open" : "Applications are now closed"); });
$("#lk-copy").onclick = async () => { try { await navigator.clipboard.writeText(APPLY_LINK); toast("Link copied"); } catch { toast("Copy it manually from the box", "error"); } };

/* ---------- Form builder ---------- */
// Question and step changes are saved at once, so they show on the parents' form without pressing "Save changes"
let saving = Promise.resolve();
function saveSteps(msg = "Saved. Parents see the change now.") {
  const steps = JSON.parse(JSON.stringify(cfg.steps));
  saving = saving.then(() => updateDoc(ref, { steps, updatedAt: new Date().toISOString() }))
    .then(() => toast(msg))
    .catch((e) => { console.error(e); toast("NOT saved. Check your internet, then press Save changes.", "error"); });
}
function builder() {
  $("#builder").innerHTML = cfg.steps.map((st, si) => `<div class="bstep"><div class="bstep-h"><span class="bnum">${si + 1}</span><input class="input" data-title="${si}" value="${esc(st.title)}" aria-label="Step ${si + 1} title">
    <div class="bctl"><button class="icon-btn" data-act="st-up" data-si="${si}" title="Move step up"><i class="fas fa-arrow-up"></i></button><button class="icon-btn" data-act="st-down" data-si="${si}" title="Move step down"><i class="fas fa-arrow-down"></i></button><button class="icon-btn" data-act="st-del" data-si="${si}" title="Delete step"><i class="fas fa-trash"></i></button></div></div>
    <ul class="bfields">${st.fields.map((f, fi) => `<li class="bf"><span class="bf-ic"><i class="fas ${ICON[f.type] || "fa-font"}"></i></span><div class="bf-main"><b>${esc(f.label)}</b><small>${esc(FIELD_TYPES[f.type])} · ${f.required ? "Required" : "Optional"}</small></div>${f.system ? '<span class="badge">Needed</span>' : ""}
      <div class="bctl"><button class="icon-btn" data-act="f-up" data-si="${si}" data-fi="${fi}" title="Move up"><i class="fas fa-arrow-up"></i></button><button class="icon-btn" data-act="f-down" data-si="${si}" data-fi="${fi}" title="Move down"><i class="fas fa-arrow-down"></i></button><button class="icon-btn" data-act="f-edit" data-si="${si}" data-fi="${fi}" title="Edit"><i class="fas fa-pen"></i></button>${f.system ? "" : `<button class="icon-btn danger" data-act="f-del" data-si="${si}" data-fi="${fi}" title="Remove"><i class="fas fa-trash"></i></button>`}</div></li>`).join("") || '<li class="empty-f">No questions in this step yet</li>'}</ul>
    <button class="btn btn-soft btn-sm" data-act="f-add" data-si="${si}"><i class="fas fa-plus"></i> Add question</button></div>`).join("");
}
$("#builder").addEventListener("input", (e) => { const t = e.target.closest("[data-title]"); if (t) cfg.steps[+t.dataset.title].title = t.value; });
$("#builder").addEventListener("change", (e) => { if (e.target.closest("[data-title]")) saveSteps(); });
$("#builder").addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]"); if (!b) return; const si = +b.dataset.si, fi = +b.dataset.fi, S = cfg.steps, act = b.dataset.act;
  if (act === "st-up" && si > 0) [S[si - 1], S[si]] = [S[si], S[si - 1]];
  else if (act === "st-down" && si < S.length - 1) [S[si + 1], S[si]] = [S[si], S[si + 1]];
  else if (act === "st-del") { if (S[si].fields.some((f) => f.system)) return toast("This step has questions needed for the student record. Move them first.", "error"); if (!confirm("Delete this step and its questions?")) return; S.splice(si, 1); }
  else if (act === "f-up") { const [f] = S[si].fields.splice(fi, 1); if (fi > 0) S[si].fields.splice(fi - 1, 0, f); else if (si > 0) S[si - 1].fields.push(f); else S[si].fields.unshift(f); }
  else if (act === "f-down") { const [f] = S[si].fields.splice(fi, 1); if (fi < S[si].fields.length) S[si].fields.splice(fi + 1, 0, f); else if (si < S.length - 1) S[si + 1].fields.unshift(f); else S[si].fields.push(f); }
  else if (act === "f-del") { if (!confirm("Remove this question from the form?")) return; S[si].fields.splice(fi, 1); }
  else if (act === "f-edit") return openEditor(si, fi);
  else if (act === "f-add") return openEditor(si, -1);
  builder(); saveSteps();
});
$("#add-step").onclick = () => { cfg.steps.push({ id: "s" + Date.now().toString(36), title: "New step", fields: [] }); builder(); saveSteps("Step added. Parents see it once it has a question."); };

function openEditor(si, fi) {
  editing = { si, fi }; const f = fi >= 0 ? cfg.steps[si].fields[fi] : { label: "", type: "text", required: false, options: [] };
  $("#fe-title").textContent = fi >= 0 ? "Edit question" : "Add a question";
  $("#fe-type").innerHTML = Object.entries(FIELD_TYPES).filter(([k]) => k !== "class" || f.type === "class").map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");
  $("#fe-label").value = f.label; $("#fe-type").value = f.type; $("#fe-type").disabled = !!f.system; $("#fe-ph").value = f.placeholder || ""; $("#fe-opts").value = (f.options || []).join("\n"); $("#fe-req").checked = !!f.required; $("#fe-req").disabled = !!f.system && f.required;
  optsVis(); $("#fe-modal").classList.add("active");
}
const optsVis = () => $("#fe-opts-w").classList.toggle("hide", $("#fe-type").value !== "select");
$("#fe-type").onchange = optsVis;
$("#fe-form").addEventListener("submit", (e) => {
  e.preventDefault(); const { si, fi } = editing, type = $("#fe-type").value, label = $("#fe-label").value.trim(); if (!label) return;
  const opts = $("#fe-opts").value.split("\n").map((x) => x.trim()).filter(Boolean);
  if (type === "select" && opts.length < 2) return toast("Add at least two choices", "error");
  const base = fi >= 0 ? cfg.steps[si].fields[fi] : { id: "f_" + Math.random().toString(36).slice(2, 8), key: "" };
  const f = { ...base, label, type, required: $("#fe-req").checked || !!(base.system && base.required), placeholder: $("#fe-ph").value.trim(), options: type === "select" ? opts : [] };
  if (fi >= 0) cfg.steps[si].fields[fi] = f; else cfg.steps[si].fields.push(f);
  $("#fe-modal").classList.remove("active"); builder(); saveSteps();
});

/* ---------- Save everything ---------- */
$("#save-all").onclick = async () => {
  const btn = $("#save-all"); btn.disabled = true;
  cfg.title = $("#cf-title").value.trim(); cfg.intro = $("#cf-intro").value.trim(); cfg.closedMessage = $("#cf-closed").value.trim();
  cfg.classOptions = $$("#cf-classes input:checked").map((c) => c.value);
  if (!cfg.classOptions.length) { btn.disabled = false; return toast("Open at least one class for applications", "error"); }
  cfg.letter = { session: $("#ls-session").value.trim(), resumption: $("#ls-resume").value.trim(), feeNote: $("#ls-fee").value.trim(), notes: $("#ls-notes").value.trim(), requirements: $("#ls-reqs").value.split("\n").map((x) => x.trim()).filter(Boolean) };
  cfg.updatedAt = new Date().toISOString();
  try { await setDoc(ref, cfg); toast("Application form saved"); } catch (e) { console.error(e); toast("Could not save", "error"); }
  btn.disabled = false;
};
