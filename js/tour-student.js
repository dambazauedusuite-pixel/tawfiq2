import { runTour, seen } from "./tour.js";

const go = (hash) => async () => { if (location.hash !== hash) { location.hash = hash; await new Promise((r) => setTimeout(r, 300)); } };
const tab = (t) => `.sp-nav [data-tab="${t}"]`;

/* ctx = { key, name, hasId, hasExam } */
export function startStudentTour(ctx) {
  const first = String(ctx.name || "").trim().split(/\s+/)[0] || "there";
  const steps = [
    { hero: true, icon: "fa-graduation-cap", title: `Welcome, ${first}`, before: go("#home"), body: `<p>This is your own school portal. Here is a quick look at what you can do.</p><ul><li>See your results and print your report card</li><li>Check your school fees and pay online</li><li>Print your receipts, ID card and exam card</li></ul><div class="tip"><i class="fas fa-lightbulb"></i><span>Only you can see your records, so keep your password private.</span></div>` },
    { target: tab("home"), icon: "fa-house", title: "Home", before: go("#home"), body: `<p>Your summary at a glance: your <b>latest average</b>, the subjects you take, what you have <b>paid</b> and what you still <b>owe</b>, and your progress each term.</p>` },
    { target: ".xm-ban", icon: "fa-ticket", title: "Exam notice", before: go("#home"), when: () => ctx.hasExam, body: `<p>When exams are announced, the dates appear here.</p><p>Your <b>exam card</b> unlocks as soon as the term's school fee is paid. Then tap <b>Exam card</b> to see it and print it.</p>` },
    { target: tab("results"), icon: "fa-file-lines", title: "Results", before: go("#results"), body: `<p>Choose a term to see every subject with its <b>CA</b>, <b>exam</b>, total and grade.</p><p>You can open your A4 <b>report card</b> and print it.</p>` },
    { target: tab("fees"), icon: "fa-wallet", title: "Fees", before: go("#fees"), body: `<p>See the fee for every term, what has been paid, and what is left. Every payment has a <b>receipt</b> you can print, and you can print a full <b>statement</b>.</p>` },
    { target: "#pay-open", icon: "fa-building-columns", title: "Pay school fees", before: go("#fees"), body: `<ul><li>Tap this button to see the school's bank account</li><li>Make the transfer in your bank app</li><li>Upload a photo of the bank receipt</li></ul><div class="tip"><i class="fas fa-hourglass-half"></i><span>Your payment stays <b>pending</b> until the school confirms it. Then your receipt appears.</span></div>` },
    { target: tab("idcard"), icon: "fa-id-card", title: "Your ID card", before: go("#idcard"), when: () => ctx.hasId, body: `<p>Tap the card to turn it over. You can print it on A4 paper and cut it out.</p>` },
    { target: tab("me"), icon: "fa-user", title: "Profile", before: go("#me"), body: `<p>Your details are here. This is also where you <b>change your password</b>. Choose one that is easy for you to remember and hard for others to guess.</p>` },
    { target: "#tour-btn, #tour-btn2", icon: "fa-route", title: "Replay any time", before: go("#home"), body: `<p>Tap this button whenever you want to see the tour again.</p>` },
    { hero: true, icon: "fa-flag-checkered", title: "You're all set", before: go("#home"), body: `<p>Good luck with your studies, ${first}!</p><div class="go"><a href="#results"><i class="fas fa-file-lines"></i> See my results <i class="fas fa-arrow-right"></i></a><a href="#fees"><i class="fas fa-wallet"></i> Check my fees <i class="fas fa-arrow-right"></i></a></div>` },
  ];
  return runTour({ steps, key: ctx.key, onEnd: async () => { location.hash = "#home"; } });
}
export const maybeAutoStartStudent = (ctx) => { if (!seen(ctx.key)) setTimeout(() => startStudentTour(ctx), 1100); };
