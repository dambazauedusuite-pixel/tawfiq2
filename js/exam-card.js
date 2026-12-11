// Exam cards: who may have one, the A5 card design (two per A4 sheet), and the QR verification code.
import { state, esc, vid } from "./core.js";
import { LOGO, DEFAULT_TERMS } from "./config.js";
import { sessionLedger, slug } from "./fees-lib.js";

export const examId = (session, term) => `ex_${slug(session)}__${slug(term)}`;
export const examCardCode = (sid, ex) => vid("XC", `${sid}|${ex.session}|${ex.term}`);
export const idCodeOf = (id) => "DA-" + String(id).slice(0, 6).toUpperCase();
const day = (d, long = true) => { if (!d) return ""; const x = new Date(String(d).length === 10 ? d + "T00:00:00" : d); return isNaN(x) ? String(d) : x.toLocaleDateString("en-GB", long ? { weekday: "short", day: "numeric", month: "short", year: "numeric" } : { day: "numeric", month: "short", year: "numeric" }); };
export const period = (ex) => (ex.startDate && ex.endDate && ex.startDate !== ex.endDate ? `${day(ex.startDate, false)} to ${day(ex.endDate, false)}` : day(ex.startDate || ex.endDate, false));
export const timeText = (t) => { if (!t) return ""; const [h, m] = String(t).split(":").map(Number); if (isNaN(h)) return String(t); return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

/* Has this pupil paid the exam term's fee? (A whole-session payment covers every term. A term with no fee set needs nothing.) */
export function termCleared(student, ex, data) {
  const last = data.payments.filter((p) => p.studentId === student.id && p.session === ex.session).pop();
  const sl = sessionLedger(student.id, last?.class || student.class, ex.session, data);
  const t = sl.terms.find((x) => x.term === ex.term);
  if (!t) return { ok: true, owing: 0 };
  return { ok: t.balance <= 0, owing: t.balance, fee: t.fee };
}
export const forClass = (ex, cls) => !ex.classes?.length || ex.classes.includes(cls);

/* The newest published exam notice that applies to this class */
export function pickExam(exams, cls) {
  return exams.filter((e) => e.published && forClass(e, cls)).sort((a, b) => (b.startDate || "").localeCompare(a.startDate || ""))[0] || null;
}

export function cardHTML(s, ex, ctx) {
  const sc = state.school, papers = (ex.papers?.[s.class] || []).filter((p) => p.subject), dense = papers.length > 9;
  const rows = papers.length ? papers.map((p, i) => `<tr><td class="n">${i + 1}</td><td><b>${esc(p.subject)}</b></td><td>${p.date ? esc(day(p.date)) : "To be announced"}</td><td>${esc(timeText(p.time) || "")}</td></tr>`).join("") : '<tr><td colspan="4" class="none">The subject timetable has not been published yet.</td></tr>';
  const rules = String(ex.instructions || "").split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 5);
  return `<div class="xc${dense ? " dense" : ""}">
    <div class="xc-head"><span class="xc-r r1"></span><span class="xc-r r2"></span>
      <img src="${LOGO}" alt=""><div class="xc-sch"><b>${esc(sc.name || "")}</b>${sc.arabic ? `<span lang="ar">${esc(sc.arabic)}</span>` : ""}</div>
      <div class="xc-kind"><strong>Examination Card</strong><span>${esc(ex.term)} · ${esc(ex.session)}</span></div></div>
    <div class="xc-body">
      <aside class="xc-me"><div class="xc-photo">${s.photo ? `<img src="${s.photo}" alt="">` : `<span>${esc((s.name || "?")[0])}</span>`}</div>
        <h3>${esc(s.name)}</h3><span class="xc-cls">${esc(s.class || "")}</span>
        <dl><div><dt>Exam No.</dt><dd class="mono">${esc(s.idCode || idCodeOf(s.id))}</dd></div><div><dt>Exam period</dt><dd>${esc(period(ex))}</dd></div></dl>
        <div class="xc-qr">${ctx.qr ? `<img src="${ctx.qr}" alt="QR">` : '<span class="noqr"><i class="fas fa-qrcode"></i></span>'}<small>${ctx.qr ? "Scan to verify" : "Code pending"}</small></div></aside>
      <section class="xc-main"><div class="xc-title"><h2>${esc(ex.title || "Examination")}</h2><p>${ex.time ? `<span><i class="fas fa-clock"></i> Report by ${esc(timeText(ex.time))}</span>` : ""}${ex.venue ? `<span><i class="fas fa-location-dot"></i> ${esc(ex.venue)}</span>` : ""}</p></div>
        <table class="xc-tbl"><thead><tr><th class="n">#</th><th>Subject</th><th>Date</th><th>Time</th></tr></thead><tbody>${rows}</tbody></table></section></div>
    <div class="xc-foot"><ul>${rules.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
      <div class="xc-sig"><div class="sg">${sc.signature ? `<img src="${sc.signature}" alt="">` : ""}</div><small>${esc(sc.principal || "Principal")}</small></div></div>
    <div class="xc-bar"><i></i><i></i><i></i></div></div>`;
}

/* Two A5 cards on each A4 sheet */
export function sheetsHTML(items, ex) {
  const pages = [];
  for (let i = 0; i < items.length; i += 2) pages.push(items.slice(i, i + 2));
  return pages.map((p) => `<section class="doc a4 xcsheet">${p.map((s) => `<div class="xccell">${cardHTML(s, ex, { qr: s.qr })}</div>`).join('<div class="xccut"><i class="fas fa-scissors"></i></div>')}</section>`).join("");
}
