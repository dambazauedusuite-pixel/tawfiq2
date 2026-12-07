// Excel in the browser: SheetJS reads any .xlsx/.xls/.csv, ExcelJS writes the styled workbooks (logo, colours, QR).
import { loadScript, state } from "./core.js";
import { LOGO } from "./config.js";
const SHEETJS = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
const EXCELJS = "https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js";

/* ---------- Reading ---------- */
export async function readWorkbook(file) {
  await loadScript(SHEETJS);
  const wb = window.XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
  return { sheets: wb.SheetNames, rows: (name) => window.XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: "", blankrows: true, range: 0 }) };
}

/* ---------- Writing ---------- */
const C = { navy: "FF0E1A55", blue: "FF1F3C9E", red: "FFA0202A", tint: "FFF0F3FC", tint2: "FFE1E8FA", line: "FFC9D1EE", ink: "FF1A1F3C", grey: "FF555B7A", white: "FFFFFFFF", pink: "FFFDF3F4" };
const solid = (argb) => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const thin = (argb = C.line) => ({ style: "thin", color: { argb } });
const box = (argb) => ({ top: thin(argb), left: thin(argb), bottom: thin(argb), right: thin(argb) });
const letter = (n) => { let s = ""; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const dataUrl = (blob) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
let logoCache; const logo = async () => (logoCache ||= dataUrl(await (await fetch(LOGO)).blob()));

async function newWorkbook() {
  await loadScript(EXCELJS);
  const wb = new window.ExcelJS.Workbook();
  wb.creator = state.school.name; wb.created = new Date(); wb.title = state.school.name;
  return wb;
}

/* The branded top block: logo, school name (English + Arabic), contact line, banner and info strip. Returns the first free row. */
async function heading(wb, ws, ncols, { banner, info, qr }) {
  const sc = state.school, last = letter(ncols), titleTo = letter(Math.max(3, qr ? ncols - 1 : ncols));
  const rowH = [32, 22, 17, 17, 7, 28, 22, 8]; rowH.forEach((h, i) => (ws.getRow(i + 1).height = h));
  const put = (addr, v, font, align = {}) => { const c = ws.getCell(addr); c.value = v; c.font = { name: "Calibri", ...font }; c.alignment = { vertical: "middle", ...align }; return c; };
  ws.mergeCells(`C1:${titleTo}1`); put("C1", sc.name.toUpperCase(), { size: 22, bold: true, color: { argb: C.blue } }, { horizontal: "left" });
  ws.mergeCells(`C2:${titleTo}2`); put("C2", sc.arabic, { size: 16, bold: true, color: { argb: C.red }, name: "Arial" }, { horizontal: "left" });
  ws.mergeCells(`C3:${titleTo}3`); put("C3", [sc.address, sc.phone && "Tel: " + sc.phone].filter(Boolean).join("   ·   "), { size: 10, color: { argb: C.grey } }, { horizontal: "left" });
  ws.mergeCells(`C4:${titleTo}4`); put("C4", sc.motto || "", { size: 9, italic: true, color: { argb: C.grey } }, { horizontal: "left" });
  for (let i = 1; i <= ncols; i++) ws.getCell(5, i).fill = solid(C.blue);            // thick blue rule
  ws.mergeCells(`A6:${last}6`); put("A6", banner.toUpperCase(), { size: 13, bold: true, color: { argb: C.white } }, { horizontal: "center" }).fill = solid(C.red);
  ws.mergeCells(`A7:${last}7`); put("A7", info, { size: 10, color: { argb: C.ink } }, { horizontal: "center" }).fill = solid(C.tint);
  ws.addImage(wb.addImage({ base64: await logo(), extension: "png" }), { tl: { col: 0.2, row: 0.1 }, ext: { width: 92, height: 92 } });
  if (qr) ws.addImage(wb.addImage({ base64: qr, extension: "png" }), { tl: { col: ncols - 0.95, row: 0.1 }, ext: { width: 92, height: 92 } });
  return 9;
}

function styleHeaderRow(ws, r, ncols) {
  ws.getRow(r).height = 26;
  for (let i = 1; i <= ncols; i++) { const c = ws.getCell(r, i); c.font = { name: "Calibri", size: 11, bold: true, color: { argb: C.white } }; c.fill = solid(C.navy); c.alignment = { vertical: "middle", horizontal: "center", wrapText: true }; c.border = { top: thin(C.navy), left: thin(C.white), right: thin(C.white), bottom: { style: "medium", color: { argb: C.red } } }; }
}
function pageSetup(ws, titleRow, footer) {
  Object.assign(ws.pageSetup, { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.3, footer: 0.3 } });
  if (titleRow) ws.pageSetup.printTitlesRow = `${titleRow}:${titleRow}`;
  ws.headerFooter.oddFooter = `&L&8${state.school.name}&C&8Page &P of &N&R&8${footer || ""}`;
}
export function saveBuffer(buf, name) {
  const a = document.createElement("a"), url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ---------- Beautiful student list ---------- */
// columns: [{ header, width, get(row, index) → value, align? }]
export async function studentListWorkbook(rows, { title, session, columns, qr, code, url, summary }) {
  const wb = await newWorkbook(), ws = wb.addWorksheet("Student List", { properties: { tabColor: { argb: C.blue } }, views: [{ showGridLines: false }] });
  const n = columns.length; columns.forEach((c, i) => (ws.getColumn(i + 1).width = c.width));
  const boys = rows.filter((r) => r.gender === "Male").length, girls = rows.filter((r) => r.gender === "Female").length;
  let r = await heading(wb, ws, n, { banner: `Student List · ${title}${session ? " · " + session : ""}`, info: `${rows.length} student${rows.length === 1 ? "" : "s"}   ·   ${boys} boys   ·   ${girls} girls   ·   Generated ${new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}`, qr });
  const hr = r; columns.forEach((c, i) => (ws.getCell(hr, i + 1).value = c.header)); styleHeaderRow(ws, hr, n);
  rows.forEach((row, ri) => {
    const rr = hr + 1 + ri; ws.getRow(rr).height = 21;
    columns.forEach((c, i) => { const cell = ws.getCell(rr, i + 1); cell.value = c.get(row, ri); cell.font = { name: "Calibri", size: 10.5, color: { argb: C.ink }, bold: c.bold }; cell.alignment = { vertical: "middle", horizontal: c.align || "left", indent: c.align ? 0 : 1 }; cell.border = box(); if (ri % 2) cell.fill = solid(C.tint); });
  });
  const tr = hr + rows.length + 1; ws.mergeCells(`A${tr}:${letter(n - 1)}${tr}`);
  const t = ws.getCell(`A${tr}`); t.value = `TOTAL STUDENTS`; t.font = { name: "Calibri", bold: true, size: 11, color: { argb: C.red } }; t.alignment = { horizontal: "right", vertical: "middle" }; t.fill = solid(C.pink);
  const tn = ws.getCell(tr, n); tn.value = rows.length; tn.font = { bold: true, size: 12, color: { argb: C.red } }; tn.alignment = { horizontal: "center" }; tn.fill = solid(C.pink); ws.getRow(tr).height = 24;
  for (let i = 1; i <= n; i++) ws.getCell(tr, i).border = { top: { style: "medium", color: { argb: C.red } }, bottom: thin(C.red) };
  if (code) { ws.mergeCells(`A${tr + 2}:${letter(n)}${tr + 2}`); const v = ws.getCell(`A${tr + 2}`); v.value = url ? { text: `Verification no. ${code}  ·  scan the QR code above or open ${url}`, hyperlink: url } : `Verification no. ${code}`; v.font = { name: "Calibri", size: 9, italic: true, color: { argb: C.grey }, underline: !!url }; v.alignment = { horizontal: "center" }; }
  ws.views = [{ state: "frozen", ySplit: hr, showGridLines: false }]; ws.autoFilter = { from: { row: hr, column: 1 }, to: { row: hr + rows.length, column: n } };
  pageSetup(ws, hr, code && "Doc " + code);

  if (summary?.length) {   // second sheet: counts per class
    const s2 = wb.addWorksheet("Summary", { properties: { tabColor: { argb: C.red } }, views: [{ showGridLines: false }] });
    [8, 26, 12, 12, 14, 12].forEach((w, i) => (s2.getColumn(i + 1).width = w));
    const h2 = await heading(wb, s2, 6, { banner: "Summary by class", info: `${rows.length} students in total` });
    ["", "Class", "Boys", "Girls", "Not stated", "Total"].forEach((v, i) => (s2.getCell(h2, i + 1).value = v)); styleHeaderRow(s2, h2, 6);
    summary.forEach((x, i) => { const rr = h2 + 1 + i; s2.getRow(rr).height = 21;[i + 1, x.class, x.boys, x.girls, x.none, x.total].forEach((v, j) => { const c = s2.getCell(rr, j + 1); c.value = v; c.font = { name: "Calibri", size: 10.5, bold: j === 5 || j === 1, color: { argb: C.ink } }; c.alignment = { horizontal: j === 1 ? "left" : "center", vertical: "middle", indent: j === 1 ? 1 : 0 }; c.border = box(); if (i % 2) c.fill = solid(C.tint); }); });
    pageSetup(s2, h2);
  }
  return wb.xlsx.writeBuffer();
}

/* ---------- Import template ---------- */
export async function importTemplate(classes) {
  const wb = await newWorkbook(), ws = wb.addWorksheet("Students", { properties: { tabColor: { argb: C.blue } }, views: [{ showGridLines: false }] }), lists = wb.addWorksheet("Lists", { state: "hidden" });
  classes.forEach((c, i) => (lists.getCell(i + 1, 1).value = c)); ["Male", "Female"].forEach((g, i) => (lists.getCell(i + 1, 2).value = g));
  const cols = [["Full Name", 34], ["Class", 16], ["Gender", 12], ["Date of Birth", 16], ["Guardian Name", 28], ["Guardian Phone", 18], ["Home Address", 36], ["Admission No (optional)", 22]];
  cols.forEach(([, w], i) => (ws.getColumn(i + 1).width = w));
  const hr = await heading(wb, ws, cols.length, { banner: "Student import template", info: "Fill one student per row under the blue header  ·  Delete the two example rows  ·  Class and Gender have drop-down lists  ·  Date as 12/04/2019" });
  cols.forEach(([h], i) => (ws.getCell(hr, i + 1).value = h)); styleHeaderRow(ws, hr, cols.length);
  const ex = [["EXAMPLE: Bello Aisha Musa", classes[3] || classes[0], "Female", "12/04/2019", "Mal. Musa Bello", "08031234567", "12 Example Road, Kano", ""], ["EXAMPLE: Sani Yusuf Ahmad", classes[3] || classes[0], "Male", "03/09/2018", "Mrs. Ahmad Sani", "08052345678", "5 Sample Street, Kano", ""]];
  for (let r = 0; r < 250; r++) {
    const rr = hr + 1 + r; ws.getRow(rr).height = 20;
    cols.forEach((_, i) => { const c = ws.getCell(rr, i + 1); c.border = box(); if (r % 2) c.fill = solid(C.tint); c.alignment = { vertical: "middle", indent: 1 }; c.font = { name: "Calibri", size: 10.5, color: { argb: r < 2 ? C.grey : C.ink }, italic: r < 2 };
      if (r < 2) c.value = ex[r][i]; if (i === 1) c.dataValidation = { type: "list", allowBlank: true, formulae: [`Lists!$A$1:$A$${classes.length}`] }; if (i === 2) c.dataValidation = { type: "list", allowBlank: true, formulae: ["Lists!$B$1:$B$2"] }; if (i === 3) c.numFmt = "dd/mm/yyyy"; if (i === 5) c.numFmt = "@"; });
  }
  ws.views = [{ state: "frozen", ySplit: hr, showGridLines: false }]; pageSetup(ws, hr);
  return wb.xlsx.writeBuffer();
}
