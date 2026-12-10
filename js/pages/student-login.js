import { auth, db, signInWithEmailAndPassword, createUserWithEmailAndPassword, onAuthStateChanged, setPersistence, browserLocalPersistence, browserSessionPersistence, writeBatch, rawDb, signOut } from "../firebase.js";
import { normId, emailFor, isStudentUser } from "../student-lib.js";
import { welcome } from "../welcome.js";

const $ = (s) => document.querySelector(s);
const { doc, getDoc } = rawDb;
const show = (id, t) => { const m = $(id); m.innerHTML = `<i class="fas fa-circle-exclamation"></i><span>${t}</span>`; m.classList.remove("hide"); };
const hideAll = () => ["#msg1", "#msg2", "#msg3"].forEach((i) => $(i).classList.add("hide"));
const busy = (btn, on, label) => { btn.disabled = on; btn.innerHTML = on ? '<span class="loader" style="width:18px;height:18px;border-width:2px"></span> Please wait…' : label; };
const ERR = {
  "auth/invalid-credential": "That password isn't right. Please try again.", "auth/wrong-password": "That password isn't right. Please try again.", "auth/user-not-found": "That password isn't right. Please try again.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.", "auth/network-request-failed": "Network problem. Check your connection and try again.",
  "auth/operation-not-allowed": "Student sign-in is not switched on yet. Ask the school office to enable Email/Password sign-in in Firebase.",
  "auth/email-already-in-use": "A password was just set for this ID. Go back and sign in with it.", "auth/weak-password": "Choose a longer password (at least 6 characters).",
  "permission-denied": "The school database is not ready for student sign-in. Ask the office to publish the latest firestore.rules.",
};
let card = null, sid = "", signingIn = false;
const step = (n) => {
  ["#step-id", "#step-new", "#step-pw"].forEach((s, i) => $(s).classList.toggle("hide", i !== n));
  $("#st1").className = n ? "done" : "on"; $("#st2").className = n ? "on" : ""; hideAll();
  if (n === 1) $("#pw1").focus(); if (n === 2) $("#pw3").focus(); if (n === 0) $("#sid").focus();
};
const who = (el) => { $(el).innerHTML = `<span class="av"><i class="fas fa-user-graduate"></i></span><div><b>${sid}</b><small>Student ID</small></div>`; };
onAuthStateChanged(auth, (u) => { if (u && !signingIn) location.replace(isStudentUser(u) ? "student.html" : "dashboard.html"); });

$("#sid").addEventListener("input", (e) => { const v = e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""); e.target.value = v; });
$("#id-form").addEventListener("submit", async (e) => {
  e.preventDefault(); hideAll();
  const id = normId($("#sid").value); if (!id) return show("#msg1", "That does not look like a Student ID. It looks like DA-AB12CD.");
  const btn = $("#go-id"); busy(btn, true);
  try {
    const snap = await getDoc(doc(db, "student_index", id));
    if (!snap.exists()) { show("#msg1", "We could not find that Student ID. Check it and try again, or ask the school office."); return; }
    card = snap.data(); sid = id; who("#who-new"); who("#who-pw");
    step(card.claimed ? 2 : 1);
  } catch (err) { console.error(err); show("#msg1", ERR[err.code] || "Could not check the ID. Check your internet and try again."); }
  finally { busy(btn, false, 'Continue <i class="fas fa-arrow-right"></i>'); }
});
document.querySelectorAll("[data-back]").forEach((b) => (b.onclick = () => step(0)));
document.querySelectorAll(".tpw").forEach((b) => (b.onclick = () => { const i = b.parentElement.querySelector("input"), on = i.type === "password"; i.type = on ? "text" : "password"; b.firstElementChild.className = "fas " + (on ? "fa-eye-slash" : "fa-eye"); }));
$("#pw1").addEventListener("input", (e) => { const v = e.target.value; let s = 0; if (v.length >= 6) s++; if (v.length >= 9) s++; if (/[A-Z]/.test(v) && /[a-z]/.test(v)) s++; if (/\d/.test(v) && /[^A-Za-z0-9]/.test(v) || v.length >= 12) s++; $("#meter").dataset.s = v ? Math.max(1, s) : 0; });

async function finish(user, remember) {
  signingIn = true;
  let name = "Student";
  try { const a = await getDoc(doc(db, "student_accounts", user.uid)); const s = await getDoc(doc(db, "students", a.data().studentId)); name = (s.data().name || "Student").trim().split(/\s+/).slice(0, 2).join(" ").toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()); } catch (e) { console.warn(e); }
  welcome({ displayName: name }, "", "student.html");
}
const persist = async (remember) => { try { await Promise.race([setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence), new Promise((r) => setTimeout(r, 3000))]); } catch (e) { /* default storage */ } };

$("#new-form").addEventListener("submit", async (e) => {
  e.preventDefault(); hideAll();
  const p1 = $("#pw1").value, p2 = $("#pw2").value;
  if (p1.length < 6) return show("#msg2", "Your password must have at least 6 characters.");
  if (p1 !== p2) return show("#msg2", "The two passwords are not the same. Please type them again.");
  const btn = $("#go-new"), label = btn.innerHTML; busy(btn, true); signingIn = true;
  let user = null;
  try {
    await persist(true);
    user = (await createUserWithEmailAndPassword(auth, emailFor(sid, card.gen || 1), p1)).user;
    const b = writeBatch(db);
    b.set(doc(db, "student_accounts", user.uid), { studentId: card.sid, idCode: sid, createdAt: new Date().toISOString() });
    b.update(doc(db, "student_index", sid), { claimed: true, uid: user.uid, claimedAt: new Date().toISOString() });
    await b.commit();
    await finish(user, true);
  } catch (err) {
    signingIn = false; console.error(err);
    if (user && err.code !== "auth/email-already-in-use") { try { await user.delete(); } catch (x) { await signOut(auth).catch(() => {}); } }   // leave nothing half-made, so they can simply try again
    show("#msg2", ERR[err.code] || `Could not save the password (${err.code || err.message}). Please try again.`);
    busy(btn, false, label);
  }
});

$("#pw-form").addEventListener("submit", async (e) => {
  e.preventDefault(); hideAll();
  const pw = $("#pw3").value; if (!pw) return show("#msg3", "Enter your password.");
  const btn = $("#go-pw"), label = btn.innerHTML; busy(btn, true); signingIn = true;
  try {
    await persist($("#remember").checked);
    const cred = await signInWithEmailAndPassword(auth, emailFor(sid, card.gen || 1), pw);
    await finish(cred.user, $("#remember").checked);
  } catch (err) { signingIn = false; console.error(err); show("#msg3", ERR[err.code] || `Couldn't sign you in (${err.code || err.message}).`); busy(btn, false, label); }
});
$("#sid").focus();
window.__loginReady = true;
