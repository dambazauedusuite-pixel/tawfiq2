import { initPage, state, $, $$, esc, toast, optionsHTML, qrDataURL, printHTML, mountPreview, registerVerification } from "../core.js";
import { db, collection, getDocs, getDoc, setDoc, doc } from "../firebase.js";
import { VERIFY_BASE } from "../config.js";
import { cardFront, cardBack, sheetsHTML, idCodeOf, cardCode } from "../idcard.js";
import { demo } from "../demo.js";

await initPage("id-cards", "ID Cards");
$("#ic-class").innerHTML = '<option value="All">All classes</option>' + optionsHTML(state.classes);
const students = (await getDocs(collection(db, "students"))).docs.map((d) => ({ id: d.id, idCode: idCodeOf(d.id), ...d.data() }));
const ci = (c) => { const i = state.classes.indexOf(c); return i < 0 ? 99 : i; };
const sel = new Set();
let cfg = { enabled: true, validUntil: "" };
try { const s = await getDoc(doc(db, "settings", "idcard")); if (s.exists()) cfg = { ...cfg, ...s.data() }; else if (!demo.on) await setDoc(doc(db, "settings", "idcard"), cfg); } catch (e) { console.warn(e); }
$("#cs-valid").value = cfg.validUntil || ""; $("#cs-stu").checked = cfg.enabled !== false;
const ctx = () => ({ school: state.school, session: state.activeSession, validUntil: $("#cs-valid").value });

function rows() {
  const c = $("#ic-class").value, q = $("#ic-q").value.trim().toLowerCase();
  return students.filter((s) => (c === "All" || s.class === c) && (!q || `${s.name} ${s.idCode}`.toLowerCase().includes(q))).sort((a, b) => ci(a.class) - ci(b.class) || (a.name || "").localeCompare(b.name || ""));
}
function show() {
  const r = rows();
  $("#ic-count").textContent = `${sel.size} selected · ${r.length} shown`;
  $("#ic-body").innerHTML = r.length ? r.slice(0, 300).map((s) => `<tr><td data-label=""><input type="checkbox" data-sel="${s.id}" ${sel.has(s.id) ? "checked" : ""} aria-label="Select ${esc(s.name)}"></td><td data-label=""><div class="ic-ph">${s.photo ? `<img src="${s.photo}" alt="">` : esc((s.name || "?")[0])}</div></td><td data-label="Name"><b>${esc(s.name)}</b></td><td data-label="Class"><span class="badge">${esc(s.class || "")}</span></td><td data-label="ID No." class="ic-id">${esc(s.idCode)}</td><td data-label=""><button class="btn btn-ghost btn-sm" data-one="${s.id}"><i class="fas fa-id-card"></i> View card</button></td></tr>`).join("") + (r.length > 300 ? '<tr><td colspan="6" class="hint" style="text-align:center">Showing the first 300. Choose a class to see the rest.</td></tr>' : "")
    : '<tr><td colspan="6"><div class="empty"><i class="fas fa-id-card"></i>No students found</div></td></tr>';
  $("#b-prev").disabled = $("#b-print").disabled = !sel.size;
  $("#ic-all").checked = r.length > 0 && r.slice(0, 300).every((s) => sel.has(s.id));
}
["ic-class"].forEach((i) => $("#" + i).addEventListener("change", show)); $("#ic-q").addEventListener("input", show);
$("#ic-all").onchange = (e) => { rows().slice(0, 300).forEach((s) => (e.target.checked ? sel.add(s.id) : sel.delete(s.id))); show(); };
$("#ic-body").addEventListener("change", (e) => { const c = e.target.closest("[data-sel]"); if (c) { c.checked ? sel.add(c.dataset.sel) : sel.delete(c.dataset.sel); show(); } });

/* Demo card on the page */
const sample = students[0] || { id: "SAMPLE000", name: "Aminu Sani Yusuf", class: "Primary 3", gender: "Male", photo: "" };
const paint = (s, f, b, qr) => { $(f).innerHTML = cardFront(s, ctx()); $(b).innerHTML = cardBack(s, { ...ctx(), qr }); };
paint(sample, "#demo-f", "#demo-b", "");
const turn = (id) => $(id).classList.toggle("flipped");
$("#demo-flip").onclick = () => turn("#demo-flip"); $("#demo-turn").onclick = () => turn("#demo-flip"); $("#one-flip").onclick = () => turn("#one-flip");
$("#cs-valid").onchange = () => paint(sample, "#demo-f", "#demo-b", "");

$("#cs-save").onclick = async () => {
  cfg = { enabled: $("#cs-stu").checked, validUntil: $("#cs-valid").value };
  try { if (!demo.on) await setDoc(doc(db, "settings", "idcard"), cfg); toast("Card settings saved"); } catch (e) { console.error(e); toast("Couldn't save", "error"); }
};

/* QR codes: register each card in the public verification list, then draw the code */
async function withQR(list, btn) {
  const out = [], label = btn.innerHTML; btn.disabled = true;
  for (let i = 0; i < list.length; i += 8) {
    btn.innerHTML = `<span class="loader" style="width:16px;height:16px;border-width:2px"></span> Preparing ${Math.min(i + 8, list.length)} of ${list.length}`;
    out.push(...await Promise.all(list.slice(i, i + 8).map(async (s) => {
      try {
        const code = cardCode(s.id), url = await registerVerification(code, { type: "Student ID Card", status: "Valid", studentName: s.name, idCode: s.idCode, class: s.class || "", session: state.activeSession, validUntil: $("#cs-valid").value || "" });
        return { ...s, qr: await qrDataURL(url, 200) };
      } catch (e) { console.warn(e); return { ...s, qr: "" }; }
    })));
  }
  btn.innerHTML = label; btn.disabled = false; return out;
}
const chosen = () => students.filter((s) => sel.has(s.id)).sort((a, b) => ci(a.class) - ci(b.class) || (a.name || "").localeCompare(b.name || ""));
let html = "";
async function build(btn) { html = sheetsHTML(await withQR(chosen(), btn), ctx(), { duplex: $("#ic-duplex").checked }); return html; }
$("#b-prev").onclick = async () => { await build($("#b-prev")); $("#ic-title").textContent = `ID cards · ${sel.size} pupil${sel.size === 1 ? "" : "s"} · A4 sheets (fronts, then backs)`; $("#ic-modal").classList.add("active"); mountPreview($("#ic-stage"), html); };
$("#b-print").onclick = async () => { await build($("#b-print")); printHTML(html); };
$("#ic-print2").onclick = () => printHTML(html);

let one = null;
$("#ic-body").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-one]"); if (!b) return;
  const s = students.find((x) => x.id === b.dataset.one); b.disabled = true;
  [one] = await withQR([s], b); b.disabled = false;
  $("#one-title").textContent = s.name; $("#one-flip").classList.remove("flipped"); paint(one, "#one-f", "#one-b", one.qr); $("#one-modal").classList.add("active");
});
$("#one-print").onclick = () => printHTML(sheetsHTML([one], ctx(), { duplex: false }));
show();
