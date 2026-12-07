// Helpers for the bulk student import: column matching, cleaning and validation.
export const FIELDS = [
  { key: "fullName", label: "Full name", hint: "One column with the whole name", syn: ["full name", "fullname", "name", "student name", "student", "pupil name", "pupil", "names", "name of student"] },
  { key: "surname", label: "Surname", hint: "Use these 3 if the name is split", syn: ["surname", "last name", "lastname", "family name", "sur name"] },
  { key: "firstName", label: "First name", syn: ["first name", "firstname", "given name", "forename", "first"] },
  { key: "otherName", label: "Other names", syn: ["other name", "other names", "middle name", "middlename", "othername", "middle"] },
  { key: "class", label: "Class", required: true, hint: "Matched to your Classes", syn: ["class", "grade", "level", "current class", "class admitted", "form", "class name"] },
  { key: "gender", label: "Gender", syn: ["gender", "sex"] },
  { key: "dob", label: "Date of birth", syn: ["dob", "date of birth", "birth date", "birthday", "d o b", "born", "date born"] },
  { key: "guardian", label: "Parent / guardian", syn: ["guardian", "parent", "parent name", "guardian name", "parent guardian", "father", "mother", "next of kin", "parents name"] },
  { key: "phone", label: "Guardian phone", syn: ["phone", "phone number", "tel", "telephone", "mobile", "guardian phone", "parent phone", "contact", "gsm", "phone no", "mobile number"] },
  { key: "address", label: "Home address", syn: ["address", "home address", "residence", "location"] },
  { key: "admissionNo", label: "Admission / reg. no.", syn: ["admission no", "admission number", "reg no", "registration number", "reg number", "adm no", "student id", "roll no", "id", "admission"] },
];
export const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const cellText = (v) => (v instanceof Date ? "" : String(v ?? "").trim());

/* Which column holds what: exact header match first, then "contains" */
export function autoMap(headers) {
  const map = {}, used = new Set(), H = headers.map(norm);
  for (const pass of [0, 1]) for (const f of FIELDS) {
    if (map[f.key] !== undefined) continue;
    const i = H.findIndex((h, idx) => !used.has(idx) && h && (pass === 0 ? f.syn.includes(h) : f.syn.some((s) => s.length > 3 && (h.includes(s) || s.includes(h)))));
    if (i >= 0) { map[f.key] = i; used.add(i); }
  }
  return map;
}
/* Finds the header row (templates have a title block above it) */
export function detectHeaderRow(rows) {
  let best = 0, score = -1;
  rows.slice(0, 20).forEach((r, i) => { const m = Object.keys(autoMap(r.map(cellText))).length; if (m > score) { score = m; best = i; } });
  return score >= 2 ? best : 0;
}

/* Class names: "P1", "Pri 1", "primary one", "Nur 2", "Pre nursery" … */
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6 };
export function matchClass(raw, classes) {
  const t = norm(raw); if (!t) return "";
  const flat = (x) => norm(x).replace(/\s/g, ""), byFlat = new Map(classes.map((c) => [flat(c), c]));
  if (byFlat.has(t.replace(/\s/g, ""))) return byFlat.get(t.replace(/\s/g, ""));
  const num = (str) => { const m = str.match(/(\d+)|\b(one|two|three|four|five|six|i{1,3}|iv|vi?)\b/); return m ? (m[1] ? +m[1] : WORDS[m[2]]) : 0; };
  const find = (label) => classes.find((c) => flat(c) === flat(label));
  if (/pre\s*-?\s*nur|pre\s*-?\s*school|kg\s*0|playgroup|creche/.test(t)) return find("Pre-Nursery") || "";
  if (/^(n|nur|nurs|nursery|kg|kindergarten)\b/.test(t) || /^nur/.test(t.replace(/\s/g, ""))) return find(`Nursery ${num(t)}`) || "";
  if (/^(p|pri|primary|basic|class|grade)\s*\d|^(p|pri|primary|basic)\s*(one|two|three|four|five|six)|^p\d/.test(t) || /^primary/.test(t)) return find(`Primary ${num(t)}`) || "";
  if (/islam|arabic|madrasa|quran/.test(t)) return find("Islamiyya") || classes.find((c) => /islam/i.test(c)) || "";
  return "";
}
export function parseGender(v) { const t = norm(v); return /^(m|male|boy|b)$/.test(t) ? "Male" : /^(f|female|girl|g)$/.test(t) ? "Female" : ""; }

const pad = (n) => String(n).padStart(2, "0");
/* Date of birth → yyyy-mm-dd (handles Excel dates, serial numbers, dd/mm/yyyy, 12 April 2019 …) */
export function parseDOB(v) {
  if (v === "" || v == null) return { iso: "" };
  let d = null;
  if (v instanceof Date) d = new Date(v.getTime() + 12 * 3600e3), d = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  else if (typeof v === "number" && v > 1000 && v < 80000) { const u = new Date(Math.round((v - 25569) * 86400e3)); d = new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate()); }
  else {
    const s = String(v).trim(); let m;
    if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) d = new Date(+m[1], +m[2] - 1, +m[3]);
    else if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/))) { const y = +m[3] < 100 ? (+m[3] > 30 ? 1900 : 2000) + +m[3] : +m[3]; d = new Date(y, +m[2] - 1, +m[1]); }   // day first
    else { const t = Date.parse(s); if (!isNaN(t)) d = new Date(t); }
  }
  if (!d || isNaN(d)) return { iso: "", bad: true };
  const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, age = (Date.now() - d) / 31557600000;
  return { iso, odd: age < 1 || age > 30 };
}
/* Excel often drops the leading 0 of phone numbers */
export function cleanPhone(v) {
  if (v === "" || v == null) return "";
  let s = typeof v === "number" ? String(Math.round(v)) : String(v).trim(); const digits = s.replace(/[^\d+]/g, "");
  if (/^[789]\d{9}$/.test(digits)) return "0" + digits;
  return digits || s;
}
export const tidy = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
export const cap = (s) => s.replace(/\b[A-Z]{2,}\b/g, (w) => w[0] + w.slice(1).toLowerCase());   // BELLO AISHA Musa → Bello Aisha Musa

/* One spreadsheet row → a student candidate with notes about problems */
export function buildStudent(row, map, { classes, defaultClass, classFix = {} }) {
  const g = (k) => (map[k] === undefined || map[k] === "" ? "" : row[map[k]]);
  const issues = [];
  let name = tidy(g("fullName")); if (!name) name = tidy([g("surname"), g("firstName"), g("otherName")].map(tidy).filter(Boolean).join(" "));
  const classRaw = tidy(g("class")), key = norm(classRaw);
  let cls = classFix[key] ?? matchClass(classRaw, classes); if (!cls && !classRaw && defaultClass) cls = defaultClass;
  const dob = parseDOB(g("dob")), gender = parseGender(g("gender"));
  if (!name) issues.push(["error", "No name"]); else if (/^example\b/i.test(name)) issues.push(["error", "Example row"]);
  if (!cls) issues.push(["error", classRaw ? `Unknown class “${classRaw}”` : "No class"]);
  if (dob.bad) issues.push(["warn", "Date of birth not understood"]); else if (dob.odd) issues.push(["warn", "Unusual age, please check"]);
  if (g("gender") && !gender) issues.push(["warn", "Gender not understood"]);
  return { name: cap(name), class: cls, classRaw, gender, dob: dob.iso, guardian: cap(tidy(g("guardian"))), phone: cleanPhone(g("phone")), address: tidy(g("address")), admissionNo: tidy(g("admissionNo")), issues };
}
