import { initPage, state, $, esc, toast, fillSessionTerm, qrDataURL, printHTML, vid, registerVerification } from "../core.js";
import { db, collection, getDocs, query, where } from "../firebase.js";
import { honorRollHTML, certificateHTML } from "../templates.js";

await initPage("honor-roll", "Honor Roll");
fillSessionTerm($("#honor-session"), $("#honor-term"));

let honor = [];
const sel = () => ({ session: $("#honor-session").value, term: $("#honor-term").value });
const MEDAL = ["🥇", "🥈", "🥉"];

async function load() {
  const { session, term } = sel(); if (!session || !term) return toast("Select a session and term", "error");
  const box = $("#honor-grid"); box.innerHTML = '<div class="loader" style="grid-column:1/-1"></div>';
  const [ss, ms] = await Promise.all([getDocs(collection(db, "students")), getDocs(query(collection(db, "marks"), where("session", "==", session), where("term", "==", term)))]);
  const totals = {}; ms.docs.forEach((d) => { const m = d.data(); (totals[m.studentId] ||= []).push(m.total || 0); });
  const by = {}; ss.docs.forEach((d) => { const s = { id: d.id, ...d.data() }; const t = totals[s.id]; if (!t) return; (by[s.class] ||= []).push({ ...s, average: Math.round((t.reduce((a, b) => a + b, 0) / t.length) * 10) / 10 }); });
  honor = state.classes.filter((c) => by[c]?.length).map((className) => ({ className, top: by[className].sort((a, b) => b.average - a.average).slice(0, 3) }));
  box.innerHTML = honor.length ? honor.map((c) => `
    <article class="hcard reveal-in"><header><h3>${esc(c.className)}</h3><span class="badge warn">Top ${c.top.length}</span></header>
      <ul>${c.top.map((s, i) => `<li><span class="medal">${MEDAL[i]}</span><div class="who"><b>${esc(s.name)}</b><small>Average ${s.average}</small></div>
        <button class="btn btn-soft btn-sm" data-cert="${s.id}" data-cls="${esc(c.className)}"><i class="fas fa-certificate"></i> Certificate</button></li>`).join("")}</ul></article>`).join("")
    : '<div class="card empty" style="grid-column:1/-1"><i class="fas fa-trophy"></i>No marks recorded for this session and term yet.</div>';
}
$("#load-honor").onclick = load;

$("#print-honor").onclick = async () => {
  if (!honor.length) return toast("Load the honor roll first", "error");
  const { session, term } = sel();
  const url = await registerVerification(vid("HR", `${session}|${term}`), { type: "Honor Roll", studentName: "Top students of every class", class: "All classes", session, term });
  printHTML(honorRollHTML(honor, session, term, await qrDataURL(url)), { landscape: true });
};

$("#honor-grid").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-cert]"); if (!b) return;
  const c = honor.find((x) => x.className === b.dataset.cls), s = c?.top.find((x) => x.id === b.dataset.cert); if (!s) return;
  const { session, term } = sel();
  const url = await registerVerification(vid("CT", `${s.id}|${session}|${term}`), { type: "Certificate of Appreciation", studentName: s.name, class: c.className, session, term, average: s.average });
  printHTML(certificateHTML({ name: s.name, className: c.className, average: s.average, session, term, qr: await qrDataURL(url) }), { landscape: true });
});
