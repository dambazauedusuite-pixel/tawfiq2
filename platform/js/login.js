import { auth, db, signInWithEmailAndPassword, signOut, onAuthStateChanged, sendPasswordResetEmail, doc, getDoc } from "../../js/firebase.js";
const $ = (s) => document.querySelector(s), msg = $("#msg"), btn = $("#submit");
const ERR = { "auth/invalid-credential": "Incorrect email or password.", "auth/wrong-password": "Incorrect email or password.", "auth/user-not-found": "Incorrect email or password.", "auth/invalid-email": "Enter a valid email address.", "auth/too-many-requests": "Too many attempts. Please wait and try again.", "auth/network-request-failed": "Network problem. Check your connection.", "auth/operation-not-allowed": "Email/Password sign-in is not enabled in Firebase.", "auth/user-disabled": "This account is disabled." };
const show = (t, ok) => { msg.className = "msg" + (ok ? " ok" : ""); msg.innerHTML = `<i class="fas ${ok ? "fa-circle-check" : "fa-circle-exclamation"}"></i><span>${t}</span>`; };
const isAdmin = async (u) => { try { return (await getDoc(doc(db, "platform_admins", u.uid))).exists(); } catch { return false; } };

if (new URLSearchParams(location.search).get("denied")) show("That account does not have access to this console.");
onAuthStateChanged(auth, async (u) => { if (u && await isAdmin(u)) location.replace("dashboard.html"); });
$("#toggle-pw").onclick = () => { const p = $("#password"), on = p.type === "password"; p.type = on ? "text" : "password"; $("#toggle-pw i").className = "fas " + (on ? "fa-eye-slash" : "fa-eye"); };

$("#form").addEventListener("submit", async (e) => {
  e.preventDefault(); msg.className = "msg hide";
  const email = $("#email").value.trim(), pass = $("#password").value;
  if (!email || !pass) return show("Enter your email and password.");
  btn.disabled = true; btn.innerHTML = '<span class="loader" style="width:18px;height:18px;border-width:2px"></span> Signing in…';
  try {
    const cred = await Promise.race([signInWithEmailAndPassword(auth, email, pass), new Promise((_, r) => setTimeout(() => r({ code: "timeout" }), 15000))]);
    if (!(await isAdmin(cred.user))) { await signOut(auth); show("That account does not have access to this console."); }
    else location.replace("dashboard.html");
  } catch (err) { console.error(err); show(ERR[err.code] || (err.code === "timeout" ? "Sign-in is taking too long. Check your connection and that this page is opened from its hosted address." : `Couldn't sign in (${err.code || err.message}).`)); }
  btn.disabled = false; btn.innerHTML = 'Sign in <i class="fas fa-arrow-right"></i>';
});
$("#forgot").onclick = async () => {
  const email = $("#email").value.trim(); if (!email) return show("Type your email above first, then press “Forgot password”.");
  try { await sendPasswordResetEmail(auth, email); } catch (e) { /* never reveal whether the account exists */ }
  show("If that account exists, a reset link has been sent.", true);
};
