import { FIREBASE_CONFIG } from "../config.js";
import { welcome } from "../welcome.js";
import { auth, signInWithEmailAndPassword, onAuthStateChanged, setPersistence, browserLocalPersistence, browserSessionPersistence } from "../firebase.js";

const $ = (s) => document.querySelector(s);
const form = $("#login-form"), msg = $("#msg"), btn = $("#submit");
const next = (() => { const n = new URLSearchParams(location.search).get("next"); return /^[a-z-]+\.html$/.test(n || "") ? n : "dashboard.html"; })();

const ERRORS = {
  "auth/invalid-credential": "That email or password isn't right. Please try again.",
  "auth/wrong-password": "That email or password isn't right. Please try again.",
  "auth/user-not-found": "That email or password isn't right. Please try again.",
  "auth/invalid-email": "Please enter a valid email address.",
  "auth/user-disabled": "This account has been disabled. Contact the administrator.",
  "auth/too-many-requests": "Too many attempts. Wait a few minutes or reset your password.",
  "auth/network-request-failed": "Network problem. Check your connection and try again.",
  "auth/operation-not-allowed": "Email/Password sign-in is not enabled. In Firebase Console → Authentication → Sign-in method, turn on Email/Password.",
  "auth/configuration-not-found": "Authentication isn't set up yet. In Firebase Console → Build → Authentication, press Get started, then enable Email/Password.",
  "auth/api-key-not-valid.-please-pass-a-valid-api-key.": "The Firebase API key is not valid. Check js/config.js.",
  "auth/invalid-api-key": "The Firebase API key is not valid. Check js/config.js.",
  "auth/unauthorized-domain": "This website address isn't authorised. Add it in Firebase → Authentication → Settings → Authorized domains.",
  "auth/internal-error": "Firebase reported an internal error. Check that Email/Password is enabled, then try again.",
};
window.__loginReady = true;
const show = (t) => { msg.innerHTML = `<i class="fas fa-circle-exclamation"></i><span>${t}</span>`; msg.classList.remove("hide"); };

const withTimeout = (p, ms, tag) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error("timeout"), { code: tag })), ms))]);

// Asks Google's sign-in service directly, so we can tell the user exactly what is wrong.
async function diagnose(email, pass) {
  try {
    const r = await withTimeout(fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${FIREBASE_CONFIG.apiKey}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: pass, returnSecureToken: true }) }), 8000, "diag-timeout");
    const j = await r.json(), m = j.error?.message || "";
    if (r.ok) return "Your email and password are correct and Firebase is reachable, but this browser view is blocking the sign-in from finishing. Open the site from its real address (Firebase Hosting, or http://localhost:8000), not an online viewer or preview, and allow site data/cookies.";
    if (/INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND/.test(m)) return "Firebase says this email or password is wrong. In Firebase → Authentication → Users, check that this exact email exists, or use “Forgot password?” to set a new password.";
    if (/OPERATION_NOT_ALLOWED|PASSWORD_LOGIN_DISABLED/.test(m)) return "Email/Password sign-in is switched off. Firebase → Authentication → Sign-in method → Email/Password → Enable.";
    if (/CONFIGURATION_NOT_FOUND/.test(m)) return "Authentication hasn’t been started. Firebase → Build → Authentication → Get started, then enable Email/Password.";
    if (/API_KEY|API key not valid/i.test(m)) return "The Firebase API key is rejected. Check apiKey in js/config.js.";
    if (/referer|blocked|PERMISSION_DENIED/i.test(j.error?.message + JSON.stringify(j.error || {}))) return "Your API key is restricted. In Google Cloud Console → APIs & Services → Credentials, open the Browser key and allow this website’s domain (or remove the restriction), and make sure “Identity Toolkit API” is enabled.";
    if (/USER_DISABLED/.test(m)) return "This account is disabled in Firebase → Authentication → Users.";
    if (/TOO_MANY_ATTEMPTS/.test(m)) return "Too many attempts. Wait a few minutes and try again.";
    return "Firebase replied: " + (m || r.status);
  } catch (e) { return "Could not reach Google’s sign-in servers (identitytoolkit.googleapis.com). Check your internet, VPN or firewall."; }
}
const inFrame = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
const odd = !/^https?:$/.test(location.protocol) || inFrame;

// Someone already signed in goes straight through. After pressing "Sign in", the welcome screen handles the move.
let signingIn = false;
onAuthStateChanged(auth, (u) => { if (u && !signingIn) location.replace(u.email?.toLowerCase().endsWith("@students.daruttaufiq.app") ? "student.html" : next); });

$("#toggle-pw").onclick = () => {
  const p = $("#password"), on = p.type === "password";
  p.type = on ? "text" : "password";
  $("#toggle-pw i").className = "fas " + (on ? "fa-eye-slash" : "fa-eye");
};

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  msg.classList.add("hide");
  const email = $("#email").value.trim(), pass = $("#password").value;
  if (!email || !pass) return show("Enter your email and password.");
  signingIn = true;
  btn.disabled = true; btn.innerHTML = '<span class="loader" style="width:18px;height:18px;border-width:2px"></span> Signing in…';
  try {
    try { await withTimeout(setPersistence(auth, $("#remember").checked ? browserLocalPersistence : browserSessionPersistence), 3000, "persist-timeout"); } catch (e) { console.warn("Persistence skipped:", e.code || e.message); }
    const cred = await withTimeout(signInWithEmailAndPassword(auth, email, pass), 15000, "signin-timeout");
    welcome(cred?.user, email, next);
  } catch (err) {
    signingIn = false;
    if (err.code === "signin-timeout" || err.code === "auth/network-request-failed" || err.code === "auth/internal-error" || !ERRORS[err.code]) {
      show("Checking your connection…");
      show(await diagnose(email, pass) + (odd ? " (Tip: this page is running inside a preview/viewer, which often blocks Firebase sign-in.)" : ""));
      btn.disabled = false; btn.innerHTML = 'Sign in <i class="fas fa-arrow-right"></i>';
      return;
    }
    console.error(err); show((ERRORS[err.code] || "Couldn't sign you in. Please try again.") + (ERRORS[err.code] ? "" : ` (${err.code || err.message})`));
    btn.disabled = false; btn.innerHTML = 'Sign in <i class="fas fa-arrow-right"></i>';
  }
});
