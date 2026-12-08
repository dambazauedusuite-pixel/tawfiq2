// Full-screen "Login successful" welcome, shown while the portal opens.
const DURATION = 3200;
const STEPS = ["Identity confirmed", "Preparing your school desk", "Opening the portal"];

export function welcome(user, email, next) {
  const raw = (user?.displayName || (email || "").split("@")[0]).replace(/[0-9._+-]+/g, " ").trim();
  const name = raw.split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ") || "Colleague";
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const el = document.createElement("div");
  el.className = "wl";
  el.setAttribute("role", "status");
  el.style.setProperty("--wl-time", DURATION + "ms");
  el.innerHTML = `
    <span class="wl-orbit a"></span><span class="wl-orbit b"></span>
    <div class="wl-card">
      <div class="wl-seal">
        <svg viewBox="0 0 120 120" aria-hidden="true"><circle class="track" cx="60" cy="60" r="54"/><circle class="fill" cx="60" cy="60" r="54"/></svg>
        <img src="assets/logo.png" alt="">
        <span class="wl-tick"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
      </div>
      <p class="wl-ok">Login successful</p>
      <h2><span>${greet},</span><b></b></h2>
      <p class="wl-sub">Welcome to Daruttaufiq Academy</p>
      <p class="wl-ar" lang="ar" dir="rtl">أهلاً وسهلاً</p>
      <ul>${STEPS.map((s, i) => `<li style="--at:${Math.round((DURATION * i) / STEPS.length)}ms"><i></i>${s}</li>`).join("")}</ul>
      <div class="wl-bar"><span></span></div>
    </div>`;
  el.querySelector("h2 b").textContent = name;   // textContent: a name can never inject markup
  document.body.appendChild(el);
  document.body.style.overflow = "hidden";

  const hint = document.createElement("link");   // fetch the next page while the welcome plays
  hint.rel = "prefetch"; hint.href = next;
  document.head.appendChild(hint);
  setTimeout(() => location.replace(next), DURATION);
}
