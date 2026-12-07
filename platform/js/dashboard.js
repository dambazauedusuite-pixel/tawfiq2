import { initPlatform, $, esc, money, countUp, fmtDate, FEATURES } from "./pcore.js";
import { db, collection, getDocs, doc, getDoc } from "../../js/firebase.js";

await initPlatform("dashboard", "Overview");
const [rq, feat, pay] = await Promise.all([getDocs(collection(db, "upgrade_requests")), getDoc(doc(db, "platform_config", "features")), getDoc(doc(db, "platform_config", "payment"))]);
const rows = rq.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
const f = feat.exists() ? feat.data().features || {} : {}, on = (id) => f[id]?.enabled !== false;
const approved = rows.filter((r) => r.status === "approved");
countUp($("#s-pending"), rows.filter((r) => r.status === "pending").length); countUp($("#s-approved"), approved.length);
$("#s-money").textContent = money(approved.reduce((a, r) => a + (Number(r.amount) || 0), 0)); $("#s-active").textContent = `${FEATURES.filter((x) => on(x.id)).length}/${FEATURES.length}`;
if (!pay.exists() || !pay.data().accountNumber) $("#acct-alert").classList.remove("hide");
$("#recent").innerHTML = rows.length ? rows.slice(0, 6).map((r) => `<a class="rq" href="requests.html" style="color:inherit"><div class="rq-img" style="background-image:url('${r.receipt || ""}')"></div><div><b>${esc(r.email)}</b><small>${fmtDate(r.createdAt)} · ${esc((r.featureNames || []).join(", "))}</small></div><span class="rq-amt">${money(r.amount)}</span><span class="st ${esc(r.status)}">${esc(r.status)}</span></a>`).join("") : '<div class="empty"><i class="fas fa-file-invoice-dollar"></i>No receipts yet</div>';
$("#fn-state").innerHTML = FEATURES.map((x) => `<li><span><i class="fas ${x.icon}" style="color:var(--blue);width:22px"></i> ${esc(x.name)}</span><span class="badge ${on(x.id) ? "ok" : "red"}">${on(x.id) ? "Active" : "Locked"}</span></li>`).join("");
