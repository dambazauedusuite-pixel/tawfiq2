// Printable document templates (styles live in css/print.css)
import { state, esc, calcGrade, ordinal, money } from "./core.js";
import { LOGO, DEV_CREDIT } from "./config.js";

const sc = () => state.school;
const contactLine = () => [sc().phone && "Tel: " + sc().phone, sc().email && "Email: " + sc().email].filter(Boolean).join(" | ");
const wm = () => `<img class="wm" src="${LOGO}" alt="">`;
const stampHTML = (inner) => `<div class="stamp"><div>${inner}</div></div>`;
const sigImg = () => (sc().signature ? `<img class="sigimg" src="${sc().signature}" alt="">` : "");
const princLabel = () => `${sc().principal ? `<b>${esc(sc().principal)}</b><br>` : ""}Principal`;

/* ---------- Automatic remarks, written from the student's actual performance ---------- */
export function autoRemarks(d, classSize = 0) {
  if (!d.marks.length) return { teacher: "No marks have been recorded for this term yet.", short: "No marks recorded yet.", principal: "—" };
  const f = (d.student.name.trim().split(/\s+/)[0] || "The student"); const first = f[0].toUpperCase() + f.slice(1).toLowerCase();
  const by = [...d.marks].sort((a, b) => b.total - a.total), best = by[0], weak = by[by.length - 1];
  const focus = weak.subject !== best.subject && weak.total < 70 ? weak.subject : "";
  const avg = d.average;
  const tiers = [
    [85, `${first} has had an outstanding term, especially in ${best.subject}. Keep up this excellent work and be a role model to classmates.`, "An outstanding result. Keep it up!", "An excellent result. The school is proud of this performance."],
    [75, `A very good result. ${first} is strong in ${best.subject}${focus ? ` and should give extra attention to ${focus} to reach the top` : ", and can still aim higher"}.`, "A very good result. Keep going!", "A very good performance. Keep working hard."],
    [65, `A good and steady performance. ${first} does well in ${best.subject}${focus ? `; more practice in ${focus} will bring even better results` : ""}.`, "A good result with room to grow.", "A good performance. There is room for improvement."],
    [55, `A fair result. ${first} can improve with regular revision${focus ? `, especially in ${focus}` : ""}. Support with homework at home is encouraged.`, "A fair result. Revise regularly.", "A fair result. More effort will bring better results."],
    [45, `An average result. ${first} needs to work harder and pay closer attention in class${focus ? `, particularly in ${focus}` : ""}.`, "Average. Please work harder.", "An average result. Greater effort is needed."],
    [40, `A weak pass. Daily reading and extra help${focus ? ` in ${focus}` : ""} are strongly advised so ${first} does not fall behind.`, "A weak pass. Extra help is advised.", "A weak pass. Parents are advised to give close support."],
    [-1, `${first} did not reach the pass mark this term. Serious effort and close support at home${focus ? `, especially in ${focus},` : ""} are needed.`, "Below the pass mark. Serious effort is needed.", "Below the pass mark. Please see the school for advice."],
  ];
  const t = tiers.find((x) => avg >= x[0]);
  const podium = d.position && d.position <= 3 && classSize >= 5 && avg >= 50 ? ` Well done on finishing ${ordinal(d.position)} in the class.` : "";
  return { teacher: t[1] + podium, short: t[2], principal: t[3] };
}

/* ---------- Report card — one full A4 portrait page ---------- */
export function reportCardHTML(d, ctx) {
  const { session, term, nextTerm, classSize, qr } = ctx;
  const n = d.marks.length || 1;
  const dense = n > 15, rh = Math.max(dense ? 3.9 : 4.6, Math.min(9.4, 74 / (n + 1))).toFixed(2);
  const rm = autoRemarks(d, classSize), compact = d.marks.length > 14;
  const rows = d.marks.length ? d.marks.map((m) => { const g = calcGrade(m.total); return `<tr><td>${esc(m.subject)}</td><td class="c">${m.ca || 0}</td><td class="c">${m.exam ?? 0}</td><td class="c b">${m.total}</td><td class="c b g-${g}">${g}</td></tr>`; }).join("")
    : `<tr><td colspan="5" class="c">No marks recorded for this term.</td></tr>`;
  const s = d.student, cnt = d.marks.length, k = cnt >= 6 ? 3 : cnt >= 4 ? 2 : 1;
  const ranked = [...d.marks].sort((a, b) => b.total - a.total), hi = ranked.slice(0, k), lo = ranked.slice(Math.max(k, cnt - k)).reverse();
  const chips = (arr) => arr.map((m) => `<span>${esc(m.subject)} <b>${m.total}</b></span>`).join("");
  const highlights = cnt >= 2 ? `<div class="rc-hl"><div class="hi"><h4>▲ Highest subject${hi.length > 1 ? "s" : ""}</h4>${chips(hi)}</div><div class="lo"><h4>▼ Lowest subject${lo.length > 1 ? "s" : ""}</h4>${chips(lo)}</div></div>` : "";
  return `
  <section class="doc a4 rc${dense ? " dense" : ""}"><div class="rc-frame"><div class="rc-inner">
    ${wm()}
    <header class="rc-head">
      <img class="rc-logo" src="${LOGO}" alt="Logo">
      <div class="rc-title">
        <div class="ar">${esc(sc().arabic)}</div>
        <h1>${esc(sc().name)}</h1>
        ${sc().address ? `<p>${esc(sc().address)}</p>` : ""}${contactLine() ? `<p>${esc(contactLine())}</p>` : ""}
        ${sc().motto ? `<span class="motto">${esc(sc().motto)}</span>` : ""}
      </div>
      <div class="rc-photo">${s.photo ? `<img src="${s.photo}" alt="">` : "Photo"}</div>
    </header>
    <div class="rc-banner">Termly Report Card</div>
    <div class="rc-info">
      <div style="grid-column:span 2"><b>Name:</b><span style="text-transform:uppercase;font-weight:700">${esc(s.name)}</span></div>
      <div><b>Class:</b>${esc(s.class)}</div>
      <div><b>Session:</b>${esc(session)}</div><div><b>Term:</b>${esc(term)}</div><div><b>No. in Class:</b>${classSize}</div>
      <div><b>Position:</b>${d.marks.length ? ordinal(d.position) : "—"}</div>
      <div style="grid-column:span 2"><b>Class of Result:</b><span class="tier">${esc(d.tier)}</span></div>
    </div>
    <table class="rc-table" style="--rh:${rh}mm">
      <thead><tr><th style="text-align:left">Subject</th><th style="width:19mm">CA (40)</th><th style="width:19mm">Exam (60)</th><th style="width:19mm">Total</th><th style="width:17mm">Grade</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="rc-summary">
      <div>Total Score<b>${d.totalScore}</b></div><div>Average<b>${d.average}</b></div>
      <div>Subjects<b>${d.marks.length}</b></div><div class="promo">Decision<b>${d.average > 40 ? "Promoted" : "Check Advice"}</b></div>
    </div>
    ${highlights}
    <div class="rc-remarks">
      <div class="rc-box"><h4>Class Teacher's Remark</h4><p>“${esc(compact ? rm.short : rm.teacher)}”</p></div>
      <div class="rc-box"><h4>Principal's Remark</h4><p>“${esc(rm.principal)}”</p></div>
    </div>
    <div class="rc-grade"><b>Grading:</b><span>70–100 A</span><span>60–69 B</span><span>50–59 C</span><span>45–49 D</span><span>40–44 E</span><span>0–39 F</span></div>
    <div class="rc-gap"></div>
    <div class="rc-sign">
      <div class="col"><div class="line">${esc(nextTerm || "—")}</div>Next Term Begins</div>
      <div class="col">${stampHTML(`${esc(sc().name)}<em>Approved</em>Official`)}<div class="line">${sigImg()}</div>${princLabel()}</div>
      <div class="qr"><img src="${qr}" alt="QR">Scan to verify</div>
    </div>
    <footer class="rc-foot"><b>NOTICE TO PARENTS:</b> Keep this report card safe. It is required for next term registration.<span>${esc(DEV_CREDIT)}</span></footer>
  </div></div></section>`;
}

/* ---------- Honor roll — A4 landscape ---------- */
export function honorRollHTML(list, session, term, qr) {
  const cards = list.map((c) => `<div class="hr-card"><h3>${esc(c.className)}</h3><table>${c.top.map((s, i) => `<tr><td class="n">${["🥇", "🥈", "🥉"][i]}</td><td>${esc(s.name)}</td><td class="n">${s.average}</td></tr>`).join("")}</table></div>`).join("");
  return `<section class="doc a4l hr-doc">${wm()}
    <div class="hr-head"><img class="l" src="${LOGO}" alt=""><div><h1>${esc(sc().name)}</h1><p>Honor Roll — Top Students</p><small>${esc(session)} | ${esc(term)}</small></div><img class="q" src="${qr}" alt=""></div>
    <div class="hr-grid">${cards}</div><div class="hr-foot">Generated on ${new Date().toLocaleDateString()}</div></section>`;
}

/* ---------- Certificate — A4 landscape ---------- */
export function certificateHTML({ name, className, average, session, term, qr }) {
  return `<section class="doc a4l cert"><div class="cert-frame"><div class="cert-inner">${wm()}
    <div class="cert-top"><img src="${LOGO}" alt=""><div><div class="ar">${esc(sc().arabic)}</div><h1>${esc(sc().name)}</h1></div><img src="${LOGO}" alt=""></div>
    <div><h2 class="script">Certificate</h2><div class="script sub">of Appreciation</div></div>
    <div class="pres">presented to</div>
    <div class="script who">${esc(name)}</div>
    <div class="why">for outstanding academic performance</div>
    <div class="meta">Class: <b>${esc(className)}</b> &nbsp;|&nbsp; Average: <b>${average}%</b> &nbsp;|&nbsp; ${esc(session)} · ${esc(term)}</div>
    <div class="cert-bottom">
      <div class="sig"><div>${sigImg()}</div>${princLabel()}</div>
      ${stampHTML(`<em>Approved</em>`)}
      <div class="qr"><img src="${qr}" alt="">Scan to verify</div>
    </div>
    <div class="cert-foot">${esc(sc().name)}${sc().motto ? " — " + esc(sc().motto) : ""}</div>
  </div></div></section>`;
}

/* ---------- Receipt ---------- */
export function receiptHTML(r) {
  const row = (k, v, cls = "") => `<div class="rcpt-row ${cls}"><span>${k}</span><b>${v}</b></div>`;
  return `<div class="rcpt-wrap"><div class="rcpt">${wm()}
    <div class="rcpt-head"><img src="${LOGO}" alt=""><div><h2>${esc(sc().name)}</h2>${sc().address ? `<p>${esc(sc().address)}</p>` : ""}${sc().phone ? `<p>Tel: ${esc(sc().phone)}</p>` : ""}</div></div>
    <div class="rcpt-meta"><div><small>Receipt No</small><b>${esc(r.receiptNo)}</b></div><div style="text-align:right"><small>Date</small><b style="font-family:inherit;color:inherit;font-size:11pt">${esc(r.date)}</b></div></div>
    ${row("Received From", `<span style="text-transform:uppercase;color:inherit">${esc(r.student)}</span>`)}${row("Class", esc(r.class))}${row("Payment For", esc(r.purpose))}${row("Session", esc(r.session))}${row("Amount", money(r.amount), "amt")}
    <div class="rcpt-foot"><div>Issued by Admin<br>${new Date().toLocaleString()}</div>${stampHTML("Paid")}</div>
    <div class="rcpt-dev">${esc(DEV_CREDIT)}</div></div></div>`;
}

/* ---------- Timetable — A4 landscape ---------- */
export function timetableHTML(t, { className, session, term }) {
  const head = t.headers.map((h) => `<th>${esc(h)}</th>`).join("");
  const body = t.rows.map((r, ri) => `<tr><td class="day">${esc(r)}</td>${t.headers.map((_, ci) => `<td>${esc(t.values[`${ri}-${ci}`] || "")}</td>`).join("")}</tr>`).join("");
  return `<section class="doc a4l tt-doc">${wm()}
    <div class="hr-head"><img class="l" src="${LOGO}" alt=""><div><h1>${esc(sc().name)}</h1><p>Class Timetable — ${esc(className)}</p><small>${esc(session)} | ${esc(term)}</small></div><img class="l" src="${LOGO}" alt=""></div>
    <table><thead><tr><th>Day / Time</th>${head}</tr></thead><tbody>${body}</tbody></table></section>`;
}

/* ---------- Student transcript — A4 portrait, paginates automatically ---------- */
const longDate = (d) => new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

function termBlock(t) {
  const half = Math.ceil(t.marks.length / 2), cols = [t.marks.slice(0, half), t.marks.slice(half)];
  const tbl = (rows) => `<table class="tr-tbl"><thead><tr><th>Subject</th><th>CA</th><th>Exam</th><th>Total</th><th>Gr</th></tr></thead><tbody>${rows.map((m) => { const g = calcGrade(m.total); return `<tr><td>${esc(m.subject)}</td><td>${m.ca || 0}</td><td>${m.exam || 0}</td><td><b>${m.total}</b></td><td class="g-${g}"><b>${g}</b></td></tr>`; }).join("")}</tbody></table>`;
  return { h: 19 + half * 5, html: `<div class="tr-term">
    <div class="tr-term-h"><b>${esc(t.session)} · ${esc(t.term)}</b><span>${esc(t.className)}</span><span>Average <b>${t.average}</b></span><span>Position <b>${t.position ? ordinal(t.position) : "—"}</b> of ${t.classSize}</span><em>${esc(t.tier)}</em></div>
    <div class="tr-cols">${tbl(cols[0])}${cols[1].length ? tbl(cols[1]) : "<div></div>"}</div></div>` };
}

function payBlocks(pay, total) {
  if (!pay.length) return [{ h: 22, html: `<div class="tr-pay"><div class="tr-term-h"><b>Payment record</b></div><p class="tr-none">No payments recorded.</p></div>` }];
  const out = [], per = 15;
  for (let i = 0; i < pay.length; i += per) {
    const rows = pay.slice(i, i + per), last = i + per >= pay.length;
    out.push({ h: 20 + rows.length * 5 + (last ? 7 : 0), html: `<div class="tr-pay"><div class="tr-term-h"><b>Payment record${i ? " (continued)" : ""}</b></div>
      <table class="tr-tbl wide"><thead><tr><th>Date</th><th>Receipt No.</th><th>Purpose</th><th>Session</th><th class="r">Amount</th></tr></thead>
      <tbody>${rows.map((p) => `<tr><td>${esc(p.date)}</td><td>${esc(p.receiptNo)}</td><td>${esc(p.purpose)}</td><td>${esc(p.session)}</td><td class="r"><b>${money(p.amount)}</b></td></tr>`).join("")}</tbody>
      ${last ? `<tfoot><tr><td colspan="4">Total paid</td><td class="r">${money(total)}</td></tr></tfoot>` : ""}</table></div>` });
  }
  return out;
}

export function transcriptHTML(rec, { code, qr }) {
  const s = rec.student, now = new Date();
  const facts = [["Date of birth", s.dob && longDate(s.dob)], ["Gender", s.gender], ["Guardian", s.guardian], ["Guardian phone", s.phone], ["Date enrolled", s.enrolled], ["Address", s.address, "wide"]].filter((f) => f[1]);
  const best = rec.terms.length ? [...rec.terms].sort((a, b) => b.average - a.average)[0] : null;
  const sign = { h: 52, html: `<div class="tr-cert"><p>This is to certify that the information above is a true and accurate record of <b>${esc(s.name)}</b> as kept by ${esc(sc().name)}. This document is valid only with the principal's signature and school stamp, and can be confirmed by scanning the QR code.</p>
    <div class="tr-sign"><div class="sg">${sigImg()}<i></i>${princLabel()}</div>${stampHTML(`${esc(sc().name)}<em>Certified</em>Official`)}<div class="qr"><img src="${qr}" alt="QR"><span>Scan to verify<br>Doc No. ${esc(code)}</span></div></div></div>` };
  const items = [...(rec.terms.length ? rec.terms.map(termBlock) : [{ h: 16, html: '<p class="tr-none">No academic records have been entered yet.</p>' }]), ...payBlocks(rec.payments, rec.totalPaid), sign];
  const pages = [[]]; let used = 0, cap = 148;
  items.forEach((it) => { if (used + it.h > cap && pages[pages.length - 1].length) { pages.push([]); used = 0; cap = 236; } pages[pages.length - 1].push(it.html); used += it.h; });

  const head1 = `
    <header class="tr-head"><img src="${LOGO}" alt="">
      <div><div class="ar">${esc(sc().arabic)}</div><h1>${esc(sc().name)}</h1>${sc().address ? `<p>${esc(sc().address)}</p>` : ""}${contactLine() ? `<p>${esc(contactLine())}</p>` : ""}</div>
      <div class="tr-tag"><b>Official</b><span>Academic Transcript</span></div></header>
    <div class="tr-meta"><span>Document No. <b>${esc(code)}</b></span><span>Issued <b>${longDate(now)}</b></span></div>
    <section class="tr-student"><div class="tr-photo">${s.photo ? `<img src="${s.photo}" alt="">` : "Photo"}</div>
      <dl class="tr-dl"><div class="wide"><dt>Student name</dt><dd class="nm">${esc(s.name)}</dd></div><div><dt>Student ID</dt><dd>${esc(s.idCode)}</dd></div><div><dt>Current class</dt><dd>${esc(s.class)}</dd></div>
      ${facts.map(([k, v, c]) => `<div class="${c || ""}"><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl></section>
    <section class="tr-sum"><div><b>${rec.terms.length}</b>Terms recorded</div><div><b>${rec.overall.average || "—"}</b>Overall average</div><div><b>${best ? best.average : "—"}</b>Best term${best ? `<small>${esc(best.session)} · ${esc(best.term)}</small>` : ""}</div><div><b>${money(rec.totalPaid)}</b>Fees paid</div></section>
    <h2 class="tr-h">Academic &amp; payment record</h2>`;
  const headN = `<header class="tr-mini"><img src="${LOGO}" alt=""><b>${esc(sc().name)}</b><span>Transcript · ${esc(s.name)}</span></header>`;

  return pages.map((blocks, i) => `<section class="doc a4 tr">
    <div class="tr-band"><span>${esc(sc().name)} · Official Transcript</span></div>
    <div class="tr-body">${i === 0 ? head1 : headN}${blocks.join("")}</div>
    <footer class="tr-foot"><span>Doc No. <b>${esc(code)}</b> · Issued ${longDate(now)}</span><span>Page ${i + 1} of ${pages.length}</span><img src="${qr}" alt=""></footer></section>`).join("");
}

/* =====================================================================
   ADMISSIONS DOCUMENTS
   ===================================================================== */
const fmtVal = (e) => (e.type === "date" && e.value ? longDate(e.value) : e.value || "—");
const byStep = (entries = []) => { const g = {}; entries.forEach((e) => (g[e.step || "Details"] ||= []).push(e)); return g; };
const photoBox = (src, cls) => `<div class="${cls}">${src ? `<img src="${src}" alt="">` : "Photo"}</div>`;

/* ---------- Acknowledgement slip — A4 portrait with a tear-off school copy ---------- */
export function ackSlipHTML(a, { qr, link, requirements = [] }) {
  const info = Object.entries(byStep(a.entries)).map(([st, items]) => `<div class="ak-grp"><h4>${esc(st)}</h4><dl>${items.map((e) => `<div><dt>${esc(e.label)}</dt><dd>${esc(fmtVal(e))}</dd></div>`).join("")}</dl></div>`).join("");
  const reqs = requirements.length ? requirements.map(esc).join("; ") : "the documents the school asks for";
  const steps = [
    `Keep this slip safe. Your application number is <b>${esc(a.appNo)}</b>. You need it to check your result.`,
    `Check your status at any time at <b>${esc(link)}</b>, or scan the QR code on this slip.`,
    `If your child is offered admission, you can print the admission letter from the same status page.`,
    `When you come to the school, please bring: ${reqs}.`,
    `Questions? Call <b>${esc(sc().phone || "the school office")}</b>.`,
  ];
  return `<section class="doc a4 ak">${wm()}
    <header class="ak-head"><img src="${LOGO}" alt=""><div><div class="ar">${esc(sc().arabic)}</div><h1>${esc(sc().name)}</h1>${sc().address ? `<p>${esc(sc().address)}</p>` : ""}${sc().phone ? `<p>Tel: ${esc(sc().phone)}</p>` : ""}</div><div class="ak-tag"><b>Application</b><span>Acknowledgement Slip</span></div></header>
    <div class="ak-main">${photoBox(a.photo, "ak-photo")}
      <div class="ak-id"><small>Applicant</small><h2>${esc(a.studentName)}</h2><small>Application number</small><b class="no">${esc(a.appNo)}</b>
        <div class="ak-meta"><span>Applying for <b>${esc(a.className)}</b></span><span>Submitted <b>${longDate(a.submittedAt)}</b></span></div><div class="ak-status"><i></i> Received · Pending review</div></div>
      <div class="ak-qr"><img src="${qr}" alt="QR"><small>Scan to check<br>your status</small></div></div>
    <div class="ak-info">${info}</div>
    <div class="ak-next"><h3>What to do next</h3><ol>${steps.map((s) => `<li>${s}</li>`).join("")}</ol></div>
    <div class="ak-gap"></div>
    <div class="ak-cut"><span>✂ School copy — detach here</span></div>
    <div class="ak-stub"><div><small>Application no.</small><b class="no">${esc(a.appNo)}</b></div><div><small>Applicant</small><b>${esc(a.studentName)}</b></div><div><small>Class</small><b>${esc(a.className)}</b></div><div><small>Date</small><b>${longDate(a.submittedAt)}</b></div><div class="rcv"><i></i><small>Received by</small></div></div>
  </section>`;
}

/* ---------- Admission letter — A4 portrait ---------- */
export function admissionLetterHTML(a, { qr }) {
  const ad = a.admission || {}, sig = ad.signature || sc().signature, pn = ad.principalName ?? sc().principal;
  const reqs = (ad.requirements || []).filter(Boolean);
  return `<section class="doc a4 al"><div class="al-frame"><div class="al-inner">${wm()}
    <header class="al-head"><img src="${LOGO}" alt=""><div><div class="ar">${esc(sc().arabic)}</div><h1>${esc(sc().name)}</h1>${sc().address ? `<p>${esc(sc().address)}</p>` : ""}${contactLine() ? `<p>${esc(contactLine())}</p>` : ""}${sc().motto ? `<span class="motto">${esc(sc().motto)}</span>` : ""}</div>${photoBox(a.photo, "al-photo")}</header>
    <div class="al-title"><span>Offer of Admission</span></div>
    <div class="al-ref"><span>Admission No: <b>${esc(ad.admissionNo || "—")}</b></span><span>Application No: <b>${esc(a.appNo)}</b></span><span>Date: <b>${longDate(ad.admittedAt || new Date())}</b></span></div>
    <p class="al-to">The Parent / Guardian of<br><b>${esc(a.studentName)}</b></p>
    <p class="al-sal">Dear Parent / Guardian,</p>
    <p class="al-body">We are delighted to inform you that, following a review of your application, <b>${esc(a.studentName)}</b> has been <b>offered admission</b> into <b>${esc(a.className)}</b> at ${esc(sc().name)} for the <b>${esc(ad.session || "coming")}</b> academic session. Congratulations!</p>
    <div class="al-box"><div><small>Student</small><b>${esc(a.studentName)}</b></div><div><small>Class admitted into</small><b>${esc(a.className)}</b></div><div><small>Session</small><b>${esc(ad.session || "—")}</b></div><div><small>Resumption date</small><b>${esc(ad.resumption || "To be announced")}</b></div></div>
    ${reqs.length ? `<h4 class="al-h">Please bring the following on resumption</h4><ul class="al-list">${reqs.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>` : ""}
    ${ad.feeNote ? `<h4 class="al-h">Fees</h4><p class="al-note">${esc(ad.feeNote)}</p>` : ""}
    ${ad.notes ? `<p class="al-note">${esc(ad.notes)}</p>` : ""}
    <p class="al-body">We look forward to welcoming <b>${esc(a.studentName)}</b> into the ${esc(sc().name)} family. May Allah grant success and guidance.</p>
    <div class="al-gap"></div>
    <div class="al-sign"><div class="sg">${sig ? `<img class="sigimg" src="${sig}" alt="">` : ""}<i></i>${pn ? `<b>${esc(pn)}</b><br>` : ""}Principal</div>${stampHTML(`${esc(sc().name)}<em>Admitted</em>Official`)}<div class="qr"><img src="${qr}" alt="QR"><span>Scan to verify<br>this letter</span></div></div>
  </div></div></section>`;
}

/* ---------- Student record sheet — A4 landscape ---------- */
export function recordSheetHTML(rec, { code, qr, extra = [], admissionNo = "" }) {
  const s = rec.student, terms = rec.terms.slice(-8), pays = rec.payments.slice(0, 7);
  const info = [["Date of birth", s.dob && longDate(s.dob)], ["Gender", s.gender], ["Parent / guardian", s.guardian], ["Guardian phone", s.phone], ["Date enrolled", s.enrolled], ["Admission No.", admissionNo], ["Home address", s.address, "wide"], ...extra.map((e) => [e.label, fmtVal(e), e.type === "textarea" ? "wide" : ""])].filter((x) => x[1]).slice(0, 12);
  return `<section class="doc a4l rs">${wm()}
    <header class="rs-head"><img src="${LOGO}" alt=""><div><div class="ar">${esc(sc().arabic)}</div><h1>${esc(sc().name)}</h1>${sc().address ? `<p>${esc(sc().address)}${sc().phone ? " · Tel: " + esc(sc().phone) : ""}</p>` : ""}</div><div class="rs-tag"><b>Official</b><span>Student Record Sheet</span></div></header>
    <div class="rs-top">${photoBox(s.photo, "rs-photo")}
      <div class="rs-who"><small>Student</small><h2>${esc(s.name)}</h2><div class="rs-chips"><span>ID <b>${esc(s.idCode)}</b></span><span>Class <b>${esc(s.class)}</b></span><span>Overall average <b>${rec.overall.average || "—"}</b></span><span>Terms on record <b>${rec.terms.length}</b></span></div></div>
      <dl class="rs-info">${info.map(([k, v, c]) => `<div class="${c || ""}"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl></div>
    <div class="rs-tables">
      <div><h3>Academic record</h3><table class="rs-tbl"><thead><tr><th>Session</th><th>Term</th><th>Class</th><th>Average</th><th>Position</th><th>Result</th></tr></thead><tbody>${terms.length ? terms.map((t) => `<tr><td>${esc(t.session)}</td><td>${esc(t.term)}</td><td>${esc(t.className)}</td><td><b>${t.average}</b></td><td>${t.position ? ordinal(t.position) : "—"} of ${t.classSize}</td><td>${esc(t.tier)}</td></tr>`).join("") : '<tr><td colspan="6" class="none">No academic records yet</td></tr>'}</tbody></table>${rec.terms.length > 8 ? `<p class="rs-more">Showing the latest 8 of ${rec.terms.length} terms.</p>` : ""}</div>
      <div><h3>Fees paid</h3><table class="rs-tbl"><thead><tr><th>Date</th><th>Receipt</th><th>Purpose</th><th class="r">Amount</th></tr></thead><tbody>${pays.length ? pays.map((p) => `<tr><td>${esc(p.date)}</td><td>${esc(p.receiptNo)}</td><td>${esc(p.purpose)}</td><td class="r"><b>${money(p.amount)}</b></td></tr>`).join("") : '<tr><td colspan="4" class="none">No payments recorded</td></tr>'}</tbody><tfoot><tr><td colspan="3">Total paid${rec.payments.length > 7 ? ` (all ${rec.payments.length} payments)` : ""}</td><td class="r">${money(rec.totalPaid)}</td></tr></tfoot></table></div></div>
    <div class="rs-gap"></div>
    <div class="rs-foot"><div class="sg"><i></i>Registrar</div><div class="sg">${sigImg()}<i></i>${princLabel()}</div>${stampHTML(`${esc(sc().name)}<em>Certified</em>Official`)}<div class="qr"><img src="${qr}" alt="QR"><span>Doc No. ${esc(code)}<br>Printed ${longDate(new Date())}</span></div></div>
  </section>`;
}


/* =====================================================================
   STUDENT LIST — A4 landscape, paginated, QR verified
   ===================================================================== */
const SL_COLS = { photo: ["Photo", 5], id: ["Student ID", 9], name: ["Full name", 21], class: ["Class", 9], gender: ["Gender", 6.5], dob: ["Date of birth", 10], guardian: ["Parent / guardian", 16], phone: ["Phone", 11], address: ["Address", 19], adm: ["Adm. no.", 9] };
const shortDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "");

export function studentListHTML(rows, { title, session, code, qr, cols, grouped, classOrder = [] }) {
  const keys = ["photo", "id", "name", "class", "gender", "dob", "guardian", "phone", "address", "adm"].filter((k) => cols.includes(k));
  const total = keys.reduce((a, k) => a + SL_COLS[k][1], 4), pct = (w) => ((w / total) * 100).toFixed(2) + "%";
  const rowH = cols.includes("photo") ? 9.6 : 6.1, boys = rows.filter((r) => r.gender === "Male").length, girls = rows.filter((r) => r.gender === "Female").length;
  const groups = grouped ? classOrder.map((c) => ({ title: c, rows: rows.filter((r) => r.class === c) })).filter((g) => g.rows.length) : [{ title: "", rows }];
  const cell = { photo: (r) => `<td class="ph">${r.photo ? `<img src="${r.photo}" alt="">` : ""}</td>`, id: (r) => `<td class="mono">${esc(r.idCode)}</td>`, name: (r) => `<td class="nm">${esc(r.name)}</td>`, class: (r) => `<td>${esc(r.class)}</td>`, gender: (r) => `<td>${esc(r.gender || "")}</td>`, dob: (r) => `<td>${shortDate(r.dob)}</td>`, guardian: (r) => `<td class="tx">${esc(r.guardian || "")}</td>`, phone: (r) => `<td>${esc(r.phone || "")}</td>`, address: (r) => `<td class="tx">${esc(r.address || "")}</td>`, adm: (r) => `<td class="mono">${esc(r.admissionNo || "")}</td>` };
  const table = (list, start) => `<table class="sl-tbl"><colgroup><col style="width:${pct(4)}">${keys.map((k) => `<col style="width:${pct(SL_COLS[k][1])}">`).join("")}</colgroup><thead><tr><th>S/N</th>${keys.map((k) => `<th>${SL_COLS[k][0]}</th>`).join("")}</tr></thead><tbody>${list.map((r, i) => `<tr style="height:${rowH}mm"><td class="sn">${start + i + 1}</td>${keys.map((k) => cell[k](r)).join("")}</tr>`).join("")}</tbody></table>`;

  const pages = []; let page = null, first = true;
  const open = (g, cont) => { const cap = 178 - (first ? 46 : 13) - 8 - (g.title ? 9 : 0); page = { cap, g, cont, list: [], start: 0 }; pages.push(page); };
  groups.forEach((g) => {
    let done = 0; first && !page ? open(g, false) : open(g, false);
    while (done < g.rows.length) {
      const per = Math.max(1, Math.floor(pages[pages.length - 1].cap / rowH));
      const slice = g.rows.slice(done, done + per); pages[pages.length - 1].list = slice; pages[pages.length - 1].start = done; done += slice.length; first = false;
      if (done < g.rows.length) open(g, true);
    }
  });
  if (!pages.length) pages.push({ cap: 100, g: { title: "", rows: [] }, list: [], start: 0 });
  const full = `<header class="sl-head"><img src="${LOGO}" alt=""><div><div class="ar">${esc(sc().arabic)}</div><h1>${esc(sc().name)}</h1>${sc().address ? `<p>${esc(sc().address)}${sc().phone ? " · Tel: " + esc(sc().phone) : ""}</p>` : ""}</div><div class="sl-tag"><b>Official</b><span>Student List</span></div><div class="sl-qr"><img src="${qr}" alt="QR"><small>Scan to verify</small></div></header>
    <div class="sl-sum"><div><small>List</small><b>${esc(title)}</b></div><div><small>Session</small><b>${esc(session || "—")}</b></div><div><small>Students</small><b>${rows.length}</b></div><div><small>Boys</small><b>${boys}</b></div><div><small>Girls</small><b>${girls}</b></div><div><small>Date</small><b>${longDate(new Date())}</b></div></div>`;
  const mini = `<header class="sl-mini"><img src="${LOGO}" alt=""><b>${esc(sc().name)}</b><span>Student List · ${esc(title)}</span></header>`;
  return pages.map((p, i) => `<section class="doc a4l sl">${wm()}
    <div class="sl-body">${i === 0 ? full : mini}${p.g.title ? `<div class="sl-grp"><b>${esc(p.g.title)}</b><span>${p.g.rows.length} student${p.g.rows.length === 1 ? "" : "s"} · ${p.g.rows.filter((r) => r.gender === "Male").length} boys · ${p.g.rows.filter((r) => r.gender === "Female").length} girls${p.cont ? " · continued" : ""}</span></div>` : ""}${table(p.list, p.start)}</div>
    <footer class="sl-foot"><span>Doc No. <b>${esc(code)}</b> · ${esc(sc().name)}</span><span>Page ${i + 1} of ${pages.length}</span><span class="v"><img src="${qr}" alt="">Scan to verify this list</span></footer></section>`).join("");
}
