import { runTour, seen } from "./tour.js";
import { state } from "./core.js";

const KEY = (uid) => `da_tour_staff_v1_${uid}`;
const phone = () => matchMedia("(max-width:960px)").matches;
const drawer = (open) => async () => { if (!phone()) return; const was = document.body.classList.contains("nav-open"); document.body.classList.toggle("nav-open", open); if (was !== open) await new Promise((r) => setTimeout(r, 420)); };
const nav = (page) => `.side-nav a[href="${page}.html"]`;
const has = (page) => () => !!document.querySelector(nav(page));
const inMenu = (page, icon, title, body) => ({ target: nav(page), icon, title, body, before: drawer(true), when: has(page) });

export function steps() {
  const school = state.school?.name || "your school";
  return [
    { hero: true, icon: "fa-hand-sparkles", title: `Welcome to ${school}`, before: drawer(false), body: `<p>In about a minute we'll show you where everything lives, from enrolling a pupil to printing exam cards.</p><ul><li>Pupils, marks, fees and receipts in one place</li><li>Every printout is A4 and carries a QR code that proves it is genuine</li><li>Pupils sign in to their own portal with a Student ID</li></ul><div class="tip"><i class="fas fa-lightbulb"></i><span>Use the arrow keys, or tap Next. You can replay this from the <b>Tour</b> button at the top.</span></div>` },
    { target: ".side-nav", icon: "fa-compass", title: "Your menu", before: drawer(true), body: `<p>Everything is in this menu, grouped by job: <b>Overview</b>, <b>Admissions</b>, <b>Academics</b> and <b>Administration</b>.</p><p>Items marked <b>Demo</b> are locked functions you can try on sample records before you order them.</p>` },
    inMenu("students", "fa-user-graduate", "Students", `<p>Add pupils one by one, or import a whole class from Excel in <b>Bulk Import</b>.</p><ul><li>Each pupil gets a <b>Student ID</b> (like DA-AB12CD) to sign in with</li><li>Edit one pupil, or tick many and change them together</li><li>Promote a class at term end</li><li>Use the key button to reset a forgotten login</li></ul>`),
    inMenu("marks", "fa-pen-to-square", "Manage Marks", `<p>Pick a class, subject and term, then type each pupil's <b>CA</b> and <b>exam</b> scores.</p><p>Totals, grades and remarks are worked out for you, so nothing is added by hand.</p>`),
    inMenu("reports", "fa-file-lines", "Report cards", `<p>Generate report cards for a whole class with positions and remarks. Preview them, then print on A4.</p><div class="tip"><i class="fas fa-lightbulb"></i><span>Pupils can also view and print their own report card in the student portal.</span></div>`),
    inMenu("exam-cards", "fa-ticket", "Exam cards", `<p>Set the exam dates and a time for each subject, announce them, then print QR-verified cards for a class.</p><ul><li>Pupils see an exam notice on their home page</li><li>A card unlocks only after that term's fee is paid</li></ul>`),
    inMenu("id-cards", "fa-id-card", "ID cards", `<p>Print double-sided ID cards (3.4 × 2.2 inch) for a class or the whole school, nine to an A4 sheet.</p><p>Each pupil can also print their own card from the student portal.</p>`),
    inMenu("fees", "fa-wallet", "Fees & Payments", `<p>Set the fee for each class, then record payments by <b>term</b> or for the <b>whole session</b>.</p><ul><li>The portal stops double payments and over-payments</li><li>Discounts are supported</li><li>Every payment makes an A4 receipt with a QR code</li></ul>`),
    inMenu("payment-proofs", "fa-file-circle-check", "Payment proofs", `<p>When a pupil pays by bank transfer from their portal, the photo of the bank receipt waits here.</p><p><b>Check your bank first.</b> Then approve (this records the payment and makes the receipt) or reject with a reason the pupil can read.</p>`),
    inMenu("receipts", "fa-receipt", "Receipts", `<p>Every payment has a numbered receipt. Reprint any receipt, or type a number to check that it is genuine.</p>`),
    inMenu("settings", "fa-gear", "Settings", `<p>This is the best place to start.</p><ul><li>School name, address, phone and logo details</li><li>Principal's name and signature for printouts</li><li>The <b>school bank account</b> pupils pay into</li><li>The current session and term</li></ul>`),
    inMenu("upgrade", "fa-crown", "Upgrade", `<p>Need a locked function? Choose it, check the total, and <b>place an order</b>.</p><ul><li>Print the A4 invoice and pay</li><li>Send us your bank receipt</li><li>Once we verify it, the function switches on and you get a receipt</li></ul>`),
    { target: "#term-pill", icon: "fa-calendar-check", title: "Current term", before: drawer(false), when: () => !!document.querySelector("#term-pill"), body: `<p>Marks, fees and reports all use this session and term, so check it is right at the start of every term.</p>` },
    { target: "#tour-btn", icon: "fa-route", title: "Replay any time", before: drawer(false), when: () => !!document.querySelector("#tour-btn"), body: `<p>Forgotten something? Press <b>Tour</b> and we'll walk through it again.</p>` },
    { hero: true, icon: "fa-flag-checkered", title: "You're ready", before: drawer(false), body: `<p>Three good first steps:</p><div class="go"><a href="settings.html"><i class="fas fa-gear"></i> Check your school details and bank account <i class="fas fa-arrow-right"></i></a><a href="students.html"><i class="fas fa-user-graduate"></i> Add or import your pupils <i class="fas fa-arrow-right"></i></a><a href="fees.html"><i class="fas fa-wallet"></i> Set the fee for each class <i class="fas fa-arrow-right"></i></a></div>` },
  ];
}
export function startStaffTour() { return runTour({ steps: steps(), key: state.user ? KEY(state.user.uid) : "", onEnd: async () => { document.body.classList.remove("nav-open"); } }); }
export function maybeAutoStart() { if (state.user && !seen(KEY(state.user.uid))) setTimeout(startStaffTour, 900); }
