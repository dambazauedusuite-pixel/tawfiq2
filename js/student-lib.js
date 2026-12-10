// Student sign-in helpers: the Student ID, the private sign-in address, and the staff-side login cards.
import { db, collection, getDocs, getDoc, doc, setDoc, deleteDoc } from "./firebase.js";
import { STUDENT_DOMAIN } from "./config.js";

export const idCodeOf = (docId) => "DA-" + String(docId).slice(0, 6).toUpperCase();
/* Accepts "da-ab12cd", "DA AB12CD", "ab12cd" ... and returns "DA-AB12CD", or "" when it cannot be a Student ID. */
export function normId(v) {
  const t = String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^DA(?=[A-Z0-9]{6}$)/, "");
  return /^[A-Z0-9]{6}$/.test(t) ? "DA-" + t : "";
}
export const emailFor = (idCode, gen = 1) => `${idCode.toLowerCase()}.g${gen}@${STUDENT_DOMAIN}`;
export const isStudentUser = (u) => !!u?.email && u.email.toLowerCase().endsWith("@" + STUDENT_DOMAIN);

/* ---------- staff side ---------- */
/* Makes sure every student has a public sign-in card. Returns a map idCode -> card. */
export async function ensureStudentLogins(students) {
  const snap = await getDocs(collection(db, "student_index"));
  const cards = new Map(snap.docs.map((d) => [d.id, d.data()]));
  const missing = students.filter((s) => !cards.has(idCodeOf(s.id)));
  for (let i = 0; i < missing.length; i += 25) {
    await Promise.all(missing.slice(i, i + 25).map(async (s) => {
      const code = idCodeOf(s.id), card = { sid: s.id, gen: 1, claimed: false, createdAt: new Date().toISOString() };
      await setDoc(doc(db, "student_index", code), card); cards.set(code, card);
    }));
  }
  return cards;
}
/* Forget a student's password: the old account loses all access and the student sets a new password with their ID. */
export async function resetStudentLogin(studentId) {
  const code = idCodeOf(studentId), ref = doc(db, "student_index", code), snap = await getDoc(ref);
  if (!snap.exists()) return;
  const c = snap.data();
  if (c.uid) await deleteDoc(doc(db, "student_accounts", c.uid));
  await setDoc(ref, { sid: c.sid, gen: (c.gen || 1) + 1, claimed: false, createdAt: c.createdAt || new Date().toISOString(), resetAt: new Date().toISOString() });
}
