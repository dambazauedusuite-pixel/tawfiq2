import { initPage, state, $, esc, money, countUp } from "../core.js";
import { db, collection, getDocs } from "../firebase.js";

await initPage("dashboard", "Dashboard");

const [sSnap, rSnap, subSnap] = await Promise.all(["students", "receipts", "subjects"].map((c) => getDocs(collection(db, c))));
const students = sSnap.docs.map((d) => d.data());
const receipts = rSnap.docs.map((d) => d.data());

try { const a = await getDocs(collection(db, "applications")); countUp($("#st-apps"), a.docs.filter((d) => (d.data().status || "pending") === "pending").length); } catch (e) { /* not available */ }

// Greeting
const h = new Date().getHours(), name = (state.user.email || "").split("@")[0];
$("#greet").textContent = `${h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"}, ${name}`;
$("#today").textContent = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

// Stats
const collected = receipts.filter((r) => r.session === state.activeSession).reduce((a, r) => a + (Number(r.amount) || 0), 0);
countUp($("#st-students"), students.length);
countUp($("#st-classes"), state.classes.length);
countUp($("#st-subjects"), subSnap.size);
countUp($("#st-receipts"), receipts.length);
$("#st-money").textContent = money(collected);
$("#st-session").textContent = `Session ${state.activeSession || "—"}`;

// Students per class bars
const counts = Object.fromEntries(state.classes.map((c) => [c, 0]));
students.forEach((s) => { counts[s.class] = (counts[s.class] || 0) + 1; });
const max = Math.max(1, ...Object.values(counts));
$("#class-bars").innerHTML = Object.entries(counts).map(([c, n]) =>
  `<div class="bar-row"><span>${esc(c)}</span><div class="bar"><i data-w="${(n / max) * 100}"></i></div><b>${n}</b></div>`).join("") || '<div class="empty"><i class="fas fa-chart-simple"></i>No classes yet</div>';
requestAnimationFrame(() => setTimeout(() => document.querySelectorAll(".bar i").forEach((b) => (b.style.width = b.dataset.w + "%")), 80));

// Recent receipts
const recent = receipts.sort((a, b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0)).slice(0, 5);
$("#recent").innerHTML = recent.length ? recent.map((r) =>
  `<li><div><b>${esc(r.student)}</b><br><small class="hint">${esc(r.receiptNo)} · ${esc(r.purpose)}</small></div><b style="color:var(--blue)">${money(r.amount)}</b></li>`).join("")
  : '<li style="justify-content:center;color:var(--muted)">No receipts yet</li>';
