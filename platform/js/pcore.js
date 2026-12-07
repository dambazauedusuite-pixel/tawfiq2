// Shared engine for the platform console: admin-only guard + shell.
import { auth, db, onAuthStateChanged, signOut, doc, getDoc, collection, getDocs, query, where } from "../../js/firebase.js";
import { $, $$, esc, money, spaced, toast, openModal, closeModal, countUp } from "../../js/core.js";
import { FEATURES } from "../../js/config.js";
export { $, $$, esc, money, spaced, toast, openModal, closeModal, countUp, FEATURES };

export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—");
export const state = { user: null, pending: 0 };
const NAV = [["dashboard", "Overview", "fa-gauge-high"], ["requests", "Payment receipts", "fa-file-invoice-dollar"], ["features", "Functions", "fa-toggle-on"], ["account", "Payment account", "fa-building-columns"]];
const LOGO = new URL("../../assets/logo.png", import.meta.url).href;
const hang = () => new Promise(() => {});

export async function initPlatform(page, title) {
  const user = await new Promise((res) => { const off = onAuthStateChanged(auth, (u) => { off(); res(u); }); });
  if (!user) { location.replace("index.html"); return hang(); }
  let ok = false;
  try { ok = (await getDoc(doc(db, "platform_admins", user.uid))).exists(); } catch (e) { console.warn(e); }
  if (!ok) { await signOut(auth); location.replace("index.html?denied=1"); return hang(); }   // school staff can never enter
  state.user = user;
  try { state.pending = (await getDocs(query(collection(db, "upgrade_requests"), where("status", "==", "pending")))).size; } catch (e) { /* ignore */ }

  const content = $("#page-content"), shell = document.createElement("div");
  shell.className = "app";
  shell.innerHTML = `
    <aside class="sidebar"><a class="brand" href="dashboard.html"><img src="${LOGO}" alt=""><div><strong>Platform</strong><small>Console</small></div></a>
      <nav class="side-nav"><div class="nav-group">Manage</div>${NAV.map(([id, l, ic]) => `<a class="nav-link${id === page ? " active" : ""}" href="${id}.html"><i class="fas ${ic}"></i>${l}${id === "requests" && state.pending ? `<span class="nav-count">${state.pending}</span>` : ""}</a>`).join("")}</nav>
      <div class="side-foot"><div class="user"><span class="avatar"><i class="fas fa-shield-halved"></i></span><div><b>${esc(user.email)}</b><small>Platform administrator</small></div></div><button class="btn-logout" id="logout"><i class="fas fa-right-from-bracket"></i> Log out</button></div></aside>
    <div class="scrim" id="scrim"></div>
    <div class="main"><header class="topbar"><button class="burger" id="burger" aria-label="Menu"><i class="fas fa-bars"></i></button><h1>${esc(title)}</h1><span class="plat-tag"><i class="fas fa-lock"></i> Admin console</span></header><main class="page" id="page"></main></div>`;
  $("#page", shell).appendChild(content);
  document.body.prepend(shell); document.body.classList.add("plat", "ready");
  const toggle = (o) => document.body.classList.toggle("nav-open", o);
  $("#burger").onclick = () => toggle(true); $("#scrim").onclick = () => toggle(false);
  $("#logout").onclick = async () => { await signOut(auth); location.href = "index.html"; };
  return user;
}
