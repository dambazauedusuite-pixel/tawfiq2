import { auth, sendPasswordResetEmail } from "../firebase.js";

const $ = (s) => document.querySelector(s);
const msg = $("#msg"), btn = $("#submit");
const ERRORS = {
  "auth/invalid-email": "Please enter a valid email address.",
  "auth/too-many-requests": "Too many requests. Please wait a few minutes and try again.",
  "auth/network-request-failed": "Network problem. Check your connection and try again.",
};

$("#forgot-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  msg.classList.add("hide");
  const email = $("#email").value.trim();
  if (!email) { msg.innerHTML = "<span>Enter your email address.</span>"; msg.classList.remove("hide"); return; }
  btn.disabled = true; btn.innerHTML = '<span class="loader" style="width:18px;height:18px;border-width:2px"></span> Sending…';
  try {
    await sendPasswordResetEmail(auth, email, { url: new URL("index.html", location.href).href });
  } catch (err) {
    // Don't reveal whether an account exists; only surface problems the user can act on.
    if (ERRORS[err.code]) { msg.innerHTML = `<span>${ERRORS[err.code]}</span>`; msg.classList.remove("hide"); btn.disabled = false; btn.innerHTML = '<i class="fas fa-paper-plane"></i> Send reset link'; return; }
  }
  $("#sent-to").textContent = email;
  $("#ask").style.display = "none"; $("#sent").style.display = "block";
});

$("#again").onclick = () => {
  $("#sent").style.display = "none"; $("#ask").style.display = "block";
  btn.disabled = false; btn.innerHTML = '<i class="fas fa-paper-plane"></i> Send reset link';
};
