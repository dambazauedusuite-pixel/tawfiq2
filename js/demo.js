// DEMO MODE: lets staff try a locked function on sample records.
// While it is on, every database call is answered by a private sandbox kept in this browser.
// Real school records are never read or changed.
import { DEFAULT_TERMS, APP_FORM_DEFAULT } from "./config.js";

const VERSION = 1;
export const demo = { on: false };
let store = {}, KEY = "", seedArgs = null, seq = 0;

/* ---------- Sandbox database (same shape as the Firestore calls the pages use) ---------- */
// Dates are kept like Firestore timestamps ({seconds}), which is what the pages read.
const copy = (v) => JSON.parse(JSON.stringify(v, function (k, x) { return this[k] instanceof Date ? { seconds: Math.floor(this[k].getTime() / 1000) } : x; }));
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ v: VERSION, store })); } catch (e) { /* storage full or blocked: the demo still works until the page is closed */ } };
const table = (c) => (store[c] ||= {});
const emit = (name) => document.dispatchEvent(new CustomEvent("demo-event", { detail: name }));
const newId = () => "demo" + Date.now().toString(36) + (++seq) + Math.random().toString(36).slice(2, 6);
const snapOf = (c, id) => { const v = store[c]?.[id]; return { id, ref: { col: c, id }, exists: () => v !== undefined, data: () => (v === undefined ? undefined : copy(v)) }; };

export const sandbox = {
  collection: (_db, col) => ({ col, filters: [] }),
  doc: (_db, col, id) => ({ col, id }),
  where: (field, _op, value) => ({ field, value }),
  query: (ref, ...filters) => ({ col: ref.col, filters: [...ref.filters, ...filters] }),
  async getDocs(ref) {
    const docs = Object.keys(table(ref.col)).filter((id) => ref.filters.every((f) => table(ref.col)[id][f.field] === f.value)).map((id) => snapOf(ref.col, id));
    return { docs, size: docs.length, empty: !docs.length, forEach: (fn) => docs.forEach(fn) };
  },
  async getDoc(ref) { return snapOf(ref.col, ref.id); },
  async addDoc(ref, data) { const id = newId(); table(ref.col)[id] = copy(data); save(); emit("add:" + ref.col); return { id, col: ref.col }; },
  async setDoc(ref, data, opts) { table(ref.col)[ref.id] = opts?.merge ? { ...table(ref.col)[ref.id], ...copy(data) } : copy(data); save(); emit("set:" + ref.col); },
  async updateDoc(ref, data) { if (!table(ref.col)[ref.id]) throw new Error("Record not found"); Object.assign(table(ref.col)[ref.id], copy(data)); save(); emit("update:" + ref.col); },
  async deleteDoc(ref) { delete table(ref.col)[ref.id]; save(); emit("delete:" + ref.col); },
};

export function startDemo({ uid, school }) {
  KEY = "da_demo_" + uid; seedArgs = { school }; demo.on = true;
  try { const old = JSON.parse(localStorage.getItem(KEY) || "null"); if (old?.v === VERSION) store = old.store; else throw 0; }
  catch (e) { store = copy(seed(seedArgs)); save(); }
}
export function resetDemo() { store = copy(seed(seedArgs)); save(); }

/* ---------- Sample school ---------- */
function seed({ school }) {
  const now = new Date(), y = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
  const session = `${y}/${y + 1}`, last = `${y - 1}/${y}`;
  const day = (ago) => { const d = new Date(now - ago * 864e5); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const at = (ago) => new Date(now - ago * 864e5);
  const classes = ["Nursery 2", "Primary 1", "Primary 2", "Primary 3"];
  const subjects = ["Arabic", "Basic Science", "English Language", "Mathematics", "Qur'an"];
  const names = [
    ["Aisha Sani", "Female"], ["Ibrahim Musa", "Male"], ["Maryam Yusuf", "Female"], ["Abdullahi Bello", "Male"], ["Zainab Umar", "Female"],
    ["Usman Garba", "Male"], ["Fatima Abubakar", "Female"], ["Yusuf Lawal", "Male"], ["Hauwa Idris", "Female"], ["Sadiq Aliyu", "Male"],
    ["Khadija Isah", "Female"], ["Muhammad Kabir", "Male"], ["Amina Shehu", "Female"], ["Bashir Danjuma", "Male"], ["Rukayya Haruna", "Female"],
    ["Aliyu Nasiru", "Male"], ["Safiya Adamu", "Female"], ["Hamza Tukur", "Male"], ["Halima Bala", "Female"], ["Nura Salisu", "Male"],
  ];
  const s = { students: {}, subjects: {}, marks: {}, receipts: {}, fee_structures: {}, fee_payments: {}, fee_discounts: {}, timetable: {}, recycle_bin: {}, applications: {}, verifications: {} };
  s.classes = Object.fromEntries(classes.map((name, i) => ["c" + i, { name, order: i }]));
  s.sessions = { s1: { name: session, terms: DEFAULT_TERMS }, s0: { name: last, terms: DEFAULT_TERMS } };
  s.settings = {
    global: { activeSession: session, activeTerm: DEFAULT_TERMS[0] },
    school: { ...school, name: `${school.name} (DEMO)`, principal: "", signature: "" },
    principal: { name: school.principal || "Demo Principal", signature: "" },
  };
  const pupils = names.map(([name, gender], i) => {
    const p = { id: `demo-pupil-${String(i + 1).padStart(2, "0")}`, name, class: classes[i % 4], gender };
    s.students[p.id] = { name, gender, class: p.class, dob: `${y - 6 - (i % 4)}-0${1 + (i % 9)}-1${i % 9}`, guardian: "Alhaji " + name.split(" ")[1], phone: "0800000" + String(1000 + i), address: "Sample address, Kano", photo: null, createdAt: at(200 - i), feeStartSession: session };
    return p;
  });
  classes.forEach((c) => subjects.forEach((name, k) => (s.subjects[`sub_${c}_${k}`.replace(/\W+/g, "_")] = { className: c, name })));
  pupils.forEach((p, i) => subjects.forEach((subject, k) => {
    if (i >= 16 && k >= 3) return;   // a few scores are left empty so the progress tracker has something to show
    const ca = 22 + ((i * 7 + k * 5) % 18), exam = 28 + ((i * 11 + k * 3) % 31);
    s.marks[`m${i}_${k}`] = { studentId: p.id, class: p.class, subject, ca, exam, total: ca + exam, session, term: DEFAULT_TERMS[0] };
  }));
  classes.forEach((c, i) => {
    const term = 25000 + i * 2500;
    s.fee_structures[`demo_fs_${i}`] = { session, class: c, terms: Object.fromEntries(DEFAULT_TERMS.map((t) => [t, term])), sessionFee: term * 3 - 5000 };
  });
  pupils.slice(0, 14).forEach((p, i) => {
    const fee = 25000 + (i % 4) * 2500, amount = i % 3 === 2 ? 10000 : fee, receiptNo = `DEMO-${1001 + i}`, date = day(40 - i * 2), method = ["Cash", "Bank transfer", "POS"][i % 3];
    const base = { receiptNo, student: p.name, studentId: p.id, class: p.class, amount, date, session, method, balanceAfter: fee - amount, timestamp: at(40 - i * 2) };
    s.fee_payments[`pay${i}`] = { ...base, scope: "term", term: DEFAULT_TERMS[0], note: "" };
    s.receipts[`rc${i}`] = { ...base, purpose: `School fees · ${DEFAULT_TERMS[0]}, ${session}${fee > amount ? " (part payment)" : ""}`, feePaymentId: `pay${i}` };
  });
  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], headers = ["8:00-8:40", "8:40-9:20", "9:20-10:00", "Break", "10:30-11:10", "11:10-11:50"];
  classes.forEach((c, n) => {
    const values = {};
    days.forEach((_, r) => headers.forEach((h, col) => (values[`${r}-${col}`] = h === "Break" ? "Break" : subjects[(r + col + n) % 5])));
    s.timetable["tt" + n] = { class: c, session, term: DEFAULT_TERMS[0], json: JSON.stringify({ headers, rows: days, values }) };
  });
  s.recycle_bin.bin1 = { originalCollection: "students", originalId: "demo-pupil-removed", data: { name: "Umar Faruk", class: "Primary 1", gender: "Male" }, deletedAt: at(3) };
  s.recycle_bin.bin2 = { originalCollection: "subjects", originalId: "sub_removed", data: { name: "Handwriting", className: "Primary 2" }, deletedAt: at(9) };

  const form = APP_FORM_DEFAULT();
  s.application_config = { main: { ...form, classOptions: classes, letter: { ...form.letter, session, resumption: "To be announced" } } };
  [["Hafsat Ibrahim", "Primary 1", "pending", "Female"], ["Ahmad Suleiman", "Primary 2", "pending", "Male"], ["Nana Asma'u Bello", "Nursery 2", "admitted", "Female"], ["Kabiru Sani", "Primary 3", "not_admitted", "Male"]].forEach(([studentName, className, status, gender], i) => {
    const appNo = `APP-DEMO-${i + 1}`;
    const e = (step, key, label, type, value) => ({ step, key, label, type, value });
    s.applications[appNo] = { appNo, studentName, className, status, photo: "", submittedAt: at(12 - i * 2).toISOString(),
      entries: [e("Student information", "dob", "Date of birth", "date", `${y - 6}-04-12`), e("Student information", "gender", "Gender", "select", gender), e("Parent / guardian", "guardianName", "Parent / guardian's full name", "text", "Sample Guardian"), e("Parent / guardian", "guardianPhone", "Phone number", "tel", "08000002000"), e("Parent / guardian", "address", "Home address", "textarea", "Sample address, Kano")],
      ...(status === "admitted" ? { admission: { admissionNo: `DA/${y}/001`, session, resumption: "To be announced", requirements: form.letter.requirements, feeNote: "", notes: "", principalName: "Demo Principal", signature: "", admittedAt: at(4).toISOString(), verifyUrl: "" } } : {}) };
  });
  return s;
}

/* ---------- Guided tour shown at the top of a demo page ---------- */
// [what to try, the actions that tick it off]
const GUIDE = {
  students: [["Add a new pupil", "add:students"], ["Edit one pupil, or tick several", "click:[data-edit],#bulk-open"], ["Promote pupils to the next class", "update:students"], ["Move a pupil to the recycle bin", "delete:students"]],
  "verify-student": [["Type “Aisha” and open her record", "click:.vs-item"], ["Preview the A4 transcript", "click:#btn-prev"], ["Print the transcript", "print"]],
  subjects: [["Add a subject to a class", "set:subjects"], ["Remove a subject", "delete:subjects"]],
  marks: [["Open a score sheet", "click:#load-sheet,[data-sub]"], ["Enter scores and save", "add:marks update:marks"]],
  reports: [["Set the next term date and generate", "click:#generate"], ["Preview a report card", "click:[data-prev]"], ["Print a report card", "print"]],
  "honor-roll": [["See the top pupils of each class", "click:#load-honor,[data-cert]"], ["Print a certificate or the honor roll", "print"]],
  timetable: [["Edit a period and save", "add:timetable update:timetable"], ["Print the timetable", "print"]],
  receipts: [["Issue a receipt", "add:receipts"], ["Check a number, e.g. DEMO-1001", "click:#validate-btn"], ["Reprint any receipt", "click:[data-print]"]],
  fees: [["Search “Maryam” and open her fees", "click:.res,[data-pay]"], ["Record a full or part payment", "add:fee_payments"], ["Open the revenue report", "click:[data-tab=revenue]"]],
  "student-fees": [["Print this pupil's statement", "print"], ["Reprint a receipt", "click:[data-rc]"]],
  "recycle-bin": [["Restore a deleted record", "click:[data-restore]"]],
  applications: [["Open an applicant", "click:.apr"], ["Save an admission decision", "update:applications"], ["Print a slip or letter", "print"]],
  "application-settings": [["Add a question to the form", "click:[data-act=f-add]"], ["Save the form", "set:application_config"]],
  "bulk-students": [["Download the Excel template", "click:#dl-template"], ["Import a filled-in list", "add:students"]],
  "id-cards": [["Tick pupils and preview the sheets", "click:#b-prev"], ["Print the cards", "print"]],
  "exam-cards": [["Set the exam dates and save", "set:exams"], ["Preview exam cards for a class", "click:#b-prev"], ["Print the cards", "print"]],
  "student-list": [["Preview a class list", "click:#b-prev"], ["Print the list", "print"]],
};

export function demoBar({ page, name, price, upgradeHref, exitHref }) {
  const steps = GUIDE[page] || [], dkey = KEY + "_done_" + page;
  let done = new Set(); try { done = new Set(JSON.parse(localStorage.getItem(dkey) || "[]")); } catch (e) { /* ignore */ }
  const el = document.createElement("section");
  el.className = "demo-bar";
  const draw = () => {
    el.innerHTML = `
      <div class="db-top"><span class="db-flag"><i class="fas fa-flask"></i> Demo</span>
        <div class="db-text"><b>You are trying ${name}</b><small>Sample pupils only. Nothing here touches your school's records, and printouts are stamped DEMO.</small></div>
        <div class="db-actions"><button type="button" class="db-btn" data-demo-reset><i class="fas fa-rotate-left"></i> Reset</button><a class="db-btn" href="${exitHref}">Exit demo</a><a class="db-btn db-buy" href="${upgradeHref}"><i class="fas fa-crown"></i> Unlock · ${price}</a></div></div>
      <div class="db-tour"><span class="db-count">${done.size} of ${steps.length} tried</span><ol>${steps.map(([label], i) => `<li class="${done.has(i) ? "ok" : ""}"><i class="fas ${done.has(i) ? "fa-circle-check" : "fa-circle"}"></i>${label}</li>`).join("")}</ol></div>`;
    el.querySelector("[data-demo-reset]").onclick = () => { resetDemo(); try { Object.keys(localStorage).filter((k) => k.startsWith(KEY + "_done_")).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* ignore */ } location.reload(); };
  };
  const tick = (match) => {
    let changed = false;
    steps.forEach(([, on], i) => { if (!done.has(i) && match(on)) { done.add(i); changed = true; } });
    if (changed) { try { localStorage.setItem(dkey, JSON.stringify([...done])); } catch (e) { /* ignore */ } draw(); }
  };
  document.addEventListener("demo-event", (e) => tick((on) => on.split(" ").includes(e.detail)));
  document.addEventListener("click", (e) => tick((on) => on.startsWith("click:") && e.target.closest?.(on.slice(6))), true);
  draw();
  return el;
}
