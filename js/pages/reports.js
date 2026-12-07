import { initPage, state, $, esc, toast, fillClassSelect, fillSessionTerm, tierOf, qrDataURL, printHTML, mountPreview, loadScript, vid, registerVerification } from "../core.js";
import { db, collection, getDocs, query, where } from "../firebase.js";
import { reportCardHTML } from "../templates.js";

await initPage("reports", "Report Cards");
fillClassSelect($("#report-class"));
fillSessionTerm($("#report-session"), $("#report-term"));

let data = [], ctx = {};

async function pageFor(d) {
  const url = await registerVerification(vid("RC", `${d.student.id}|${ctx.session}|${ctx.term}`), { type: "Termly Report Card", studentName: d.student.name, class: d.student.class, session: ctx.session, term: ctx.term, average: d.average, position: d.position, classSize: ctx.classSize });
  const qr = await qrDataURL(url);
  return reportCardHTML(d, { ...ctx, qr });
}

$("#generate").onclick = async () => {
  const cls = $("#report-class").value, session = $("#report-session").value, term = $("#report-term").value, nextTerm = $("#next-term-date").value;
  if (!nextTerm) return toast("Please set the Next Term date", "error");
  const btn = $("#generate"); btn.disabled = true;
  $("#list-card").classList.remove("hide");
  $("#report-body").innerHTML = '<tr><td colspan="5"><div class="loader" style="margin:1.5rem auto"></div></td></tr>';
  try {
    const [stds, mk] = await Promise.all([
      getDocs(query(collection(db, "students"), where("class", "==", cls))),
      getDocs(query(collection(db, "marks"), where("class", "==", cls), where("session", "==", session), where("term", "==", term))),
    ]);
    const marks = mk.docs.map((d) => d.data());
    data = stds.docs.map((d) => ({ id: d.id, ...d.data() })).map((student) => {
      const m = marks.filter((x) => x.studentId === student.id).sort((a, b) => a.subject.localeCompare(b.subject));
      const totalScore = m.reduce((a, x) => a + (x.total || 0), 0);
      const average = m.length ? Math.round((totalScore / m.length) * 10) / 10 : 0;
      return { student, marks: m, totalScore, average, tier: tierOf(average) };
    }).sort((a, b) => b.average - a.average || a.student.name.localeCompare(b.student.name));
    data.forEach((d, i) => { d.position = i && d.average === data[i - 1].average ? data[i - 1].position : i + 1; });
    ctx = { session, term, nextTerm: new Date(nextTerm + "T00:00").toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }), classSize: data.length };
    $("#list-title").textContent = `${cls} · ${session} · ${term}`;
    $("#report-body").innerHTML = data.length ? data.map((d) => `
      <tr><td data-label="Pos"><b>${d.position}</b></td><td data-label="Student"><b>${esc(d.student.name)}</b></td>
      <td data-label="Average"><span class="mono">${d.average}</span></td><td data-label="Result"><span class="badge ${d.average >= 50 ? "ok" : "red"}">${esc(d.tier)}</span></td>
      <td class="end" data-label=""><button class="btn btn-soft btn-sm" data-prev="${d.student.id}"><i class="fas fa-eye"></i> Preview</button> <button class="btn btn-primary btn-sm" data-print="${d.student.id}"><i class="fas fa-print"></i> Print</button></td></tr>`).join("")
      : '<tr><td colspan="5"><div class="empty"><i class="fas fa-user-graduate"></i>No students in this class</div></td></tr>';
  } catch (err) { console.error(err); toast("Could not generate list", "error"); }
  btn.disabled = false;
};

let current = null;
$("#report-body").addEventListener("click", async (e) => {
  const p = e.target.closest("[data-prev]"), pr = e.target.closest("[data-print]");
  const id = (p || pr)?.dataset.prev || pr?.dataset.print; const d = data.find((x) => x.student.id === id); if (!d) return;
  if (pr) return printHTML(await pageFor(d));
  current = d; $("#prev-name").textContent = d.student.name;
  $("#preview-modal").classList.add("active");
  mountPreview($("#preview-stage"), await pageFor(d));
});
$("#prev-print").onclick = async () => current && printHTML(await pageFor(current));

$("#print-all").onclick = async () => {
  if (!data.length) return toast("Generate the list first", "error");
  const btn = $("#print-all"); btn.disabled = true; toast(`Preparing ${data.length} report cards…`);
  try { printHTML((await Promise.all(data.map(pageFor))).join("")); } finally { btn.disabled = false; }
};

$("#export-xlsx").onclick = async () => {
  if (!data.length) return toast("Generate the list first", "error");
  await loadScript("https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js");
  const ws = XLSX.utils.json_to_sheet(data.map((d) => ({ Position: d.position, Name: d.student.name, Class: d.student.class, "Total Score": d.totalScore, Average: d.average, "Class of Result": d.tier })));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Report");
  XLSX.writeFile(wb, `Daruttaufiq-${$("#report-class").value}-${$("#report-term").value}.xlsx`.replace(/\s+/g, "_"));
};
