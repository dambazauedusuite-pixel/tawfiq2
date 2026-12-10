// Printable A4 landscape documents for fees: student statement of payments, and statement of revenue.
// They reuse the student-list look (css/print.css) and carry a QR code that opens the public verify page.
import { state, esc, money } from "./core.js";
import { LOGO } from "./config.js";
import { statusOf, STATUS } from "./fees-lib.js";

const sc = () => state.school;
const wm = () => `<img class="wm" src="${LOGO}" alt="">`;
const longDate = (d) => new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
const shortDate = (d) => (d ? new Date(d + (String(d).length === 10 ? "T00:00:00" : "")).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "");
const ROW = 6.4, TITLE = 10, HEAD = 6.2, BODY = 178;

/* Splits tables across A4 landscape pages. Each block: { title, cols:[{h,w,cls}], rows:[{cells:[...], cls}], total:{cells} } */
function paginate(blocks, usedOnFirst) {
  const pages = [[]]; let left = BODY - usedOnFirst - 4;
  const next = () => { pages.push([]); left = BODY - 13 - 4; };
  blocks.forEach((b) => {
    const rows = b.rows.length ? b.rows : [{ cells: ["No records", ...Array(b.cols.length - 1).fill("")], cls: "none" }];
    let i = 0, cont = false;
    while (i < rows.length || (i === 0 && !rows.length)) {
      if (left < TITLE + HEAD + ROW * 2 && pages[pages.length - 1].length) next();
      const fit = Math.max(1, Math.floor((left - TITLE - HEAD - 3) / ROW)), n = Math.min(rows.length - i, fit), last = i + n >= rows.length;
      const slice = rows.slice(i, i + n), extra = last && b.total ? [b.total] : [];
      const total = b.cols.reduce((a, c) => a + c.w, 0);
      pages[pages.length - 1].push(`<div class="fs-title"><b>${esc(b.title)}</b>${cont ? "<span>continued</span>" : b.sub ? `<span>${esc(b.sub)}</span>` : ""}</div>
        <table class="sl-tbl fs-tbl"><colgroup>${b.cols.map((c) => `<col style="width:${((c.w / total) * 100).toFixed(2)}%">`).join("")}</colgroup>
        <thead><tr>${b.cols.map((c) => `<th class="${c.cls || ""}">${esc(c.h)}</th>`).join("")}</tr></thead>
        <tbody>${[...slice, ...extra].map((r) => `<tr class="${r.cls || ""}" style="height:${ROW}mm">${r.cells.map((c, k) => `<td class="${b.cols[k].cls || ""}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
      left -= TITLE + HEAD + 3 + (n + extra.length) * ROW; i += n; cont = true;
      if (!last) next(); else break;
    }
  });
  return pages;
}

function frame({ tag, label, summary, pages, code, qr }) {
  const cell = ([k, v]) => `<div><small>${esc(k)}</small><b>${v}</b></div>`;
  const head = `<header class="sl-head"><img src="${LOGO}" alt=""><div><div class="ar">${esc(sc().arabic || "")}</div><h1>${esc(sc().name)}</h1>${sc().address ? `<p>${esc(sc().address)}${sc().phone ? " · Tel: " + esc(sc().phone) : ""}</p>` : ""}</div><div class="sl-tag"><b>Official</b><span>${esc(tag)}</span></div><div class="sl-qr"><img src="${qr}" alt="QR"><small>Scan to verify</small></div></header>
    <div class="sl-sum">${summary.map(cell).join("")}</div>`;
  const mini = `<header class="sl-mini"><img src="${LOGO}" alt=""><b>${esc(sc().name)}</b><span>${esc(label)}</span></header>`;
  return pages.map((p, i) => `<section class="doc a4l sl">${wm()}<div class="sl-body">${i === 0 ? head : mini}${p.join("")}</div>
    <footer class="sl-foot"><span>Doc No. <b>${esc(code)}</b> · ${esc(sc().name)}</span><span>Page ${i + 1} of ${pages.length}</span><span class="v">${qr ? `<img src="${qr}" alt="">Scan to verify this statement` : "Student copy"}</span></footer></section>`).join("");
}
export const FIRST_PAGE_USED = 46;

const tag = (it) => { const k = statusOf(it), [t, c] = STATUS[k]; return `<span class="fs-tag ${c}">${t}</span>`; };
const num = (n) => money(n);

/* ---------- Student statement of payments ---------- */
export function statementHTML(led, { code, qr }) {
  const s = led.student;
  const rows = [];
  led.sessions.forEach((sl) => {
    if (!sl.hasStructure && !sl.payments.length) { rows.push({ cells: [esc(sl.session), "No fee set for this class", "", "", "", "", "", ""], cls: "none" }); return; }
    sl.terms.filter((t) => t.fee > 0 || t.paid > 0).forEach((t) => rows.push({ cells: [esc(sl.session), esc(t.label) + (t.covered ? " <small>(in session fee)</small>" : ""), num(t.fee), t.discount ? "-" + num(t.discount) : "-", num(t.due), num(t.paid), num(t.balance), tag(t)] }));
    if (sl.sessionItem.fee > 0) { const x = sl.sessionItem; rows.push({ cells: [esc(sl.session), "Whole session fee", num(x.fee), x.discount ? "-" + num(x.discount) : "-", num(x.due), num(x.paid), x.blocked ? "-" : num(x.balance), x.blocked ? '<span class="fs-tag">Paying by term</span>' : tag(x)] }); }
    rows.push({ cls: "sub", cells: [esc(sl.session), "<b>Session total</b>", num(sl.billed), sl.discount ? "-" + num(sl.discount) : "-", num(sl.due), num(sl.paid), num(sl.outstanding), sl.outstanding > 0 ? '<span class="fs-tag red">Owing</span>' : '<span class="fs-tag ok">Cleared</span>'] });
  });
  const pays = led.sessions.flatMap((x) => x.payments).sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  const blocks = [
    { title: "Fees and balances", sub: "by session and term", cols: [{ h: "Session", w: 9 }, { h: "Term / item", w: 19 }, { h: "Fee", w: 10, cls: "r" }, { h: "Discount", w: 10, cls: "r" }, { h: "Amount due", w: 11, cls: "r" }, { h: "Paid", w: 11, cls: "r" }, { h: "Balance", w: 11, cls: "r" }, { h: "Status", w: 11 }], rows,
      total: { cls: "grand", cells: ["", "<b>GRAND TOTAL</b>", num(led.billed), led.discount ? "-" + num(led.discount) : "-", num(led.due), num(led.paid), num(led.outstanding), led.outstanding > 0 ? '<span class="fs-tag red">Owing</span>' : '<span class="fs-tag ok">Cleared</span>'] } },
    { title: "Payment history", sub: `${pays.length} payment${pays.length === 1 ? "" : "s"}`, cols: [{ h: "Date", w: 10 }, { h: "Receipt no.", w: 12 }, { h: "Session", w: 10 }, { h: "Paid for", w: 21 }, { h: "Method", w: 9 }, { h: "Amount", w: 11, cls: "r" }, { h: "Balance after", w: 11, cls: "r" }],
      rows: pays.map((p) => ({ cells: [shortDate(p.date), `<span class="mono">${esc(p.receiptNo)}</span>`, esc(p.session), esc(p.scope === "session" ? "Whole session fee" : p.term + " fee"), esc(p.method || ""), num(p.amount), num(p.balanceAfter ?? 0)] })),
      total: { cls: "grand", cells: ["", "", "", "<b>TOTAL PAID</b>", "", num(led.paid), ""] } },
  ];
  const summary = [["Student", esc(s.name)], ["Class", esc(s.class || "")], ["Amount due", num(led.due)], ["Total paid", num(led.paid)], ["Outstanding", `<span style="color:${led.outstanding > 0 ? "var(--red)" : "var(--ok)"}">${num(led.outstanding)}</span>`], ["Date", longDate(new Date())]];
  return frame({ tag: "Statement of Payments", label: `Statement of Payments · ${s.name}`, summary, pages: paginate(blocks, FIRST_PAGE_USED), code, qr });
}

/* ---------- Statement of revenue ---------- */
export function revenueHTML(r, { code, qr }) {
  // r = { title, session, scopeLabel, rows:[payments], byClass:[{class,students,expected,discount,collected,outstanding,count}], showExpected, byMethod:[{method,count,amount}], total, outstanding, period }
  const cols = r.showExpected
    ? [{ h: "Class", w: 15 }, { h: "Students", w: 8, cls: "r" }, { h: "Payments", w: 8, cls: "r" }, { h: "Fees billed", w: 12, cls: "r" }, { h: "Discounts", w: 11, cls: "r" }, { h: "Collected", w: 12, cls: "r" }, { h: "Outstanding", w: 12, cls: "r" }, { h: "% collected", w: 9, cls: "r" }]
    : [{ h: "Class", w: 20 }, { h: "Payments", w: 10, cls: "r" }, { h: "Collected", w: 14, cls: "r" }];
  const cr = r.byClass.map((c) => ({ cells: r.showExpected ? [esc(c.class), c.students, c.count, num(c.expected + c.discount), c.discount ? "-" + num(c.discount) : "-", num(c.collected), num(c.outstanding), (c.expected ? Math.round((c.collected / c.expected) * 100) : 0) + "%"] : [esc(c.class), c.count, num(c.collected)] }));
  const sum = (k) => r.byClass.reduce((a, c) => a + c[k], 0);
  const classTotal = { cls: "grand", cells: r.showExpected ? ["<b>TOTAL</b>", sum("students"), sum("count"), num(sum("expected") + sum("discount")), sum("discount") ? "-" + num(sum("discount")) : "-", num(sum("collected")), num(sum("outstanding")), (sum("expected") ? Math.round((sum("collected") / sum("expected")) * 100) : 0) + "%"] : ["<b>TOTAL</b>", sum("count"), num(sum("collected"))] };
  const blocks = [
    { title: "Revenue by class", sub: r.scopeLabel, cols, rows: cr, total: classTotal },
    { title: "Revenue by payment method", cols: [{ h: "Method", w: 20 }, { h: "Payments", w: 10, cls: "r" }, { h: "Amount", w: 14, cls: "r" }], rows: r.byMethod.map((m) => ({ cells: [esc(m.method), m.count, num(m.amount)] })), total: { cls: "grand", cells: ["<b>TOTAL</b>", r.rows.length, num(r.total)] } },
    { title: "All payments received", sub: `${r.rows.length} transaction${r.rows.length === 1 ? "" : "s"}`, cols: [{ h: "S/N", w: 4, cls: "sn" }, { h: "Date", w: 9 }, { h: "Receipt no.", w: 11 }, { h: "Student", w: 21 }, { h: "Class", w: 9 }, { h: "Paid for", w: 19 }, { h: "Method", w: 8 }, { h: "Amount", w: 11, cls: "r" }],
      rows: r.rows.map((p, i) => ({ cells: [i + 1, shortDate(p.date), `<span class="mono">${esc(p.receiptNo)}</span>`, `<b>${esc(p.student)}</b>`, esc(p.class || ""), esc((p.scope === "session" ? "Whole session" : p.term) + " · " + p.session), esc(p.method || ""), num(p.amount)] })),
      total: { cls: "grand", cells: ["", "", "", "<b>TOTAL COLLECTED</b>", "", "", "", num(r.total)] } },
  ];
  const summary = [["Statement", esc(r.title)], ["Session", esc(r.session)], ["Transactions", r.rows.length], ["Total collected", num(r.total)], [r.showExpected ? "Outstanding" : "Period", r.showExpected ? `<span style="color:var(--red)">${num(r.outstanding)}</span>` : esc(r.period)], ["Date", longDate(new Date())]];
  return frame({ tag: "Statement of Revenue", label: `Statement of Revenue · ${r.title}`, summary, pages: paginate(blocks, FIRST_PAGE_USED), code, qr });
}

/* ---------- Builders: register the verification record, make the QR, return printable HTML ---------- */
import { qrDataURL, randomId, registerVerification } from "./core.js";
import { studentLedger } from "./fees-lib.js";

export async function buildStatement(student, data) {
  const led = studentLedger(student, data), code = randomId("FS");
  const url = await registerVerification(code, { type: "Statement of Payments", studentName: student.name, class: student.class || "", session: led.sessions.length ? `${led.sessions[0].session} to ${led.sessions[led.sessions.length - 1].session}` : state.activeSession, paid: money(led.paid), outstanding: money(led.outstanding) });
  return { html: statementHTML(led, { code, qr: await qrDataURL(url, 150) }), led };
}
export async function buildRevenue(r) {
  const code = randomId("RV");
  const url = await registerVerification(code, { type: "Statement of Revenue", studentName: r.title, class: r.className, session: r.session, term: r.scopeLabel, collected: money(r.total), outstanding: r.showExpected ? money(r.outstanding) : "", transactions: r.rows.length });
  return revenueHTML(r, { code, qr: await qrDataURL(url, 150) });
}
