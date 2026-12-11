// Central place for brand + site settings. Edit freely.
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCcbw6ih3eo7NyJ6-DNpX08SCu6aTMwMAo",
  authDomain: "al-tawfiq-academy.firebaseapp.com",
  projectId: "al-tawfiq-academy",
  storageBucket: "al-tawfiq-academy.firebasestorage.app",
  messagingSenderId: "775546079070",
  appId: "1:775546079070:web:c70eb09bdca6bf1e3c71cf",
  measurementId: "G-0PXGZHKE19"
};

// Defaults used until the school profile is saved in Settings (stored in Firestore: settings/school)
export const SCHOOL_DEFAULTS = {
  name: "Daruttaufiq Academy",
  arabic: "دار التوفيق الأكاديمية",
  motto: "Knowledge is the Root of Success",
  address: "RING ROAD BY PASS DANBARE (B), KUMBOTSO L.G.A, KANO STATE",
  phone: "08135387326",
  email: "",
  principal: "",
  signature: ""
};

// Public pages (the clean "/apply" address works on Firebase Hosting with cleanUrls, see firebase.json)
export const APPLY_URL = new URL("../apply.html", import.meta.url).href;
export const APPLY_LINK = new URL("../apply", import.meta.url).href;
export const LOGO = new URL("../assets/logo.png", import.meta.url).href;
// Public page that confirms a printed document is genuine (works wherever the site is hosted)
export const VERIFY_BASE = new URL("../verify.html", import.meta.url).href;
// Student sign-in uses a private address built from the Student ID, e.g. da-ab12cd.g1@students.daruttaufiq.app (never shown to students)
export const STUDENT_DOMAIN = "students.daruttaufiq.app";
export const DEV_CREDIT = "Developed by Abu-Abdurrahman CodeVerge Technology | +2348107907647";

export const DEFAULT_CLASSES = ["Pre-Nursery","Nursery 1","Nursery 2","Primary 1","Primary 2","Primary 3","Primary 4","Primary 5","Primary 6","Islamiyya"];
export const DEFAULT_TERMS = ["1st Term","2nd Term","3rd Term"];

// Functions the platform administrator can switch on/off for the school (and price). Prices here are only defaults.
export const FEATURES = [
  { id: "students", name: "Student Management", icon: "fa-user-graduate", price: 5000, desc: "Register students, keep their details and photos, and promote whole classes at once.", perks: ["Add and manage every student", "One-click class promotion", "Photos and guardian details"] },
  { id: "verify", name: "Student Verification & Transcripts", icon: "fa-user-check", price: 7500, desc: "Find any student by name and print an official A4 transcript with QR verification.", perks: ["Search any student by name", "Full academic and payment history", "Official transcript with QR code"] },
  { id: "subjects", name: "Subjects", icon: "fa-book", price: 2500, desc: "Choose which subjects each class takes.", perks: ["Subjects per class", "Easy add and remove", "Feeds marks and report cards"] },
  { id: "marks", name: "Marks Entry", icon: "fa-pen-to-square", price: 5000, desc: "Enter CA and exam scores for every subject, with grades worked out for you.", perks: ["CA 40 + Exam 60 scoring", "Automatic totals and grades", "Per-term, per-subject sheets"] },
  { id: "reports", name: "Report Cards", icon: "fa-file-lines", price: 10000, desc: "Print full-page A4 report cards with automatic remarks and QR verification.", perks: ["Automatic teacher & principal remarks", "Highest and lowest subjects", "Print one or the whole class"] },
  { id: "honor", name: "Honor Roll & Certificates", icon: "fa-trophy", price: 5000, desc: "Celebrate the top students of every class with printable certificates.", perks: ["Top 3 in every class", "Landscape A4 honor roll", "Certificates with QR verification"] },
  { id: "timetable", name: "Timetables", icon: "fa-calendar-days", price: 3000, desc: "Build, edit and print a timetable for every class.", perks: ["Editable days and periods", "Saved per class and term", "Print-ready A4 landscape"] },
  { id: "receipts", name: "Receipts & Payments", icon: "fa-receipt", price: 5000, desc: "Issue numbered receipts, validate them and reprint any time.", perks: ["Numbered receipts", "Instant validation", "Full payment history"] },
  { id: "fees", name: "Fees & Payment Records", icon: "fa-wallet", price: 8000, desc: "Set term and session fees, give discounts, take full or part payments by student name, and print statements with outstanding balances.", perks: ["Term and whole-session fees per class", "Part payments with outstanding kept on record", "Student statements and revenue statements (A4 landscape, QR verified)"] },
  { id: "applications", name: "Online Applications", icon: "fa-clipboard-list", price: 10000, desc: "Let parents apply online through a school link, then review, admit and enrol applicants.", perks: ["Step-by-step online application form", "Acknowledgement slip & admission letter", "Enrol admitted applicants as students"] },
  { id: "bulk", name: "Bulk Import & Student Lists", icon: "fa-file-excel", price: 8000, desc: "Register many students at once from Excel, and print or export beautiful student lists.", perks: ["Import from Excel with column mapping", "A4 landscape lists with QR verification", "Styled Excel export with your logo"] },
  { id: "idcards", name: "Student ID Cards", icon: "fa-id-card", price: 6000, desc: "Design, print and share double-sided student ID cards (3.4 x 2.2 inch) with photo and QR verification. Pupils also get their own card in their portal.", perks: ["Front and back card, 3.4 x 2.2 inch", "Print a whole class or school on A4 sheets", "Each pupil can view and print their own card"] },
  { id: "examcards", name: "Exam Cards", icon: "fa-ticket", price: 6000, desc: "Set the exam dates and subjects, announce them to pupils, and print QR-verified exam cards for a class. Pupils who have paid the term fee print their own card.", perks: ["Exam dates and a paper for every subject", "Announcement in the student portal", "Card unlocks only when the term fee is paid"] },
  { id: "recycle", name: "Recycle Bin", icon: "fa-trash-restore", price: 2000, desc: "Restore anything that was deleted by mistake.", perks: ["Restore deleted records", "Nothing lost by accident", "Permanent delete when sure"] },
];
// Which page belongs to which function (dashboard, settings and upgrade are always available)
export const PAGE_FEATURE = { students: "students", "verify-student": "verify", subjects: "subjects", marks: "marks", reports: "reports", "honor-roll": "honor", timetable: "timetable", receipts: "receipts", fees: "fees", "payment-proofs": "fees", "student-fees": "fees", "recycle-bin": "recycle", applications: "applications", "application-settings": "applications", "bulk-students": "bulk", "student-list": "bulk", "id-cards": "idcards", "exam-cards": "examcards" };

export const NAV = [
  { g: "Overview", items: [["dashboard","Dashboard","fa-chart-pie"]] },
  { g: "Admissions", items: [
    ["applications","Applications","fa-clipboard-list"],
    ["application-settings","Application Form","fa-sliders"] ] },
  { g: "Academics", items: [
    ["students","Students","fa-user-graduate"],
    ["bulk-students","Bulk Import","fa-file-import"],
    ["student-list","Student List","fa-list-ol"],
    ["id-cards","ID Cards","fa-id-card"],
    ["verify-student","Verify Student","fa-user-check"],
    ["subjects","Subjects","fa-book"],
    ["marks","Manage Marks","fa-pen-to-square"],
    ["reports","Report Cards","fa-file-lines"],
    ["honor-roll","Honor Roll","fa-trophy"],
    ["timetable","Timetable","fa-calendar-days"],
    ["exam-cards","Exam Cards","fa-ticket"] ] },
  { g: "Administration", items: [
    ["fees","Fees & Payments","fa-wallet"],
    ["payment-proofs","Payment Proofs","fa-file-circle-check"],
    ["receipts","Receipts","fa-receipt"],
    ["recycle-bin","Recycle Bin","fa-trash-restore"],
    ["upgrade","Upgrade","fa-crown"],
    ["settings","Settings","fa-gear"] ] }
];

/* The default admission form. Staff can edit, reorder, add and remove fields (except the two "system" fields). */
export const APP_FORM_DEFAULT = () => ({
  enabled: true,
  title: "Online Admission Application",
  intro: "Please complete the short steps below. It takes about five minutes. Have a passport photograph of the child ready.",
  closedMessage: "Admissions are not open right now. Please check back soon or contact the school office.",
  letter: { session: "", resumption: "", feeNote: "", notes: "", requirements: ["Birth certificate (photocopy)", "Two recent passport photographs", "Previous school result or transfer letter (if any)", "Immunisation record"] },
  steps: [
    { id: "s1", title: "Student information", fields: [
      { id: "f_name", key: "studentName", label: "Student's full name", type: "text", required: true, system: true, placeholder: "Surname first" },
      { id: "f_class", key: "className", label: "Class applying for", type: "class", required: true, system: true },
      { id: "f_dob", key: "dob", label: "Date of birth", type: "date", required: true },
      { id: "f_gender", key: "gender", label: "Gender", type: "select", required: true, options: ["Male", "Female"] } ] },
    { id: "s2", title: "Parent / guardian", fields: [
      { id: "f_gname", key: "guardianName", label: "Parent / guardian's full name", type: "text", required: true },
      { id: "f_rel", key: "relationship", label: "Relationship to the child", type: "select", required: true, options: ["Father", "Mother", "Guardian"] },
      { id: "f_gphone", key: "guardianPhone", label: "Phone number", type: "tel", required: true, placeholder: "e.g. 0803 000 0000" },
      { id: "f_gmail", key: "guardianEmail", label: "Email address", type: "email", required: false },
      { id: "f_addr", key: "address", label: "Home address", type: "textarea", required: true } ] },
    { id: "s3", title: "Previous school & health", fields: [
      { id: "f_prev", key: "previousSchool", label: "Previous school (if any)", type: "text", required: false },
      { id: "f_last", key: "lastClass", label: "Last class completed", type: "text", required: false },
      { id: "f_med", key: "medical", label: "Any health condition or allergy we should know about?", type: "textarea", required: false } ] },
    { id: "s4", title: "Passport photograph", fields: [
      { id: "f_photo", key: "photo", label: "Passport photograph of the child", type: "photo", required: true } ] },
  ],
});
export const FIELD_TYPES = { text: "Short text", textarea: "Long text", select: "Drop-down list", date: "Date", tel: "Phone number", email: "Email", number: "Number", photo: "Photo upload", class: "Class (from your classes)" };

// The platform company that sells and invoices the functions
export const CV = { name: "Abu-Abdurrahman CodeVerge Technology", short: "CodeVerge", rc: "RC 8640608", phone: "+234 810 790 7647", tagline: "Software and Digital Solutions", logo: new URL("../assets/codeverge.png", import.meta.url).href };
