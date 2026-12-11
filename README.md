# Daruttaufiq Academy — School Management Website

A multi-page static site (no build step) using Firebase Authentication + Cloud Firestore.

## Structure
```
index.html              STAFF SIGN-IN (the main entry)   css/pages/index.css   js/pages/index.js
home.html               Public school website            css/pages/home.css    js/pages/home.js
apply.html              Public applications + status     css/pages/apply.css   js/pages/apply.js
forgot-password.html    Password reset            css/pages/forgot-password.css   js/pages/forgot-password.js
dashboard.html · students.html · subjects.html · marks.html · reports.html
honor-roll.html · receipts.html · timetable.html · recycle-bin.html · settings.html
                        (each has css/pages/<name>.css and js/pages/<name>.js)

css/base.css            Design tokens + shared components
css/app.css             Admin shell (sidebar, topbar, tables, cards)
css/print.css           A4 report card, honor roll, certificate, receipt, timetable
js/config.js            Firebase config, school defaults, navigation
js/firebase.js          Firebase init (Auth + Firestore)
js/core.js              Auth guard, shell, helpers, printing
js/templates.js         Printable document templates
assets/                 logo.png, favicon.png
```

## One-time Firebase setup (project: al-tawfiq-academy)
1. **Authentication → Sign-in method →** enable **Email/Password**.
2. **Authentication → Users → Add user** — create the admin email + password (no passwords live in the code).
3. **Authentication → Settings → Authorized domains** — add the domain where you host the site.
4. **Firestore Database →** create the database, then open **Rules**, paste the contents of **`firestore.rules`** (included in this folder) and **Publish**.
5. Sign in, open **Settings → School profile**, and add the address, phone, email, motto and principal. These appear on the home page, report cards, receipts and certificates.

## Platform console (for you, the software owner) — folder `platform/`
This is a separate admin area, **not linked anywhere on the public site or the school portal**. Open it only by typing its address, e.g. `https://your-site/platform/`. For extra privacy you may rename the folder to anything (all paths inside are relative).
**Create your administrator (one time):**
1. Firebase → Authentication → Users → **Add user** (your email + password). Copy that user's **UID**.
2. Firestore → **Start collection** `platform_admins` → Document ID = **the UID** → add a field `role` = `owner` → Save.
3. Open `/platform/`, sign in. Only accounts with a document in `platform_admins` can enter. School staff are signed out automatically.

**What you can do there:** set the payment **account number** schools see; **switch functions on/off** and set each function's price; review **payment receipts** (view the image, then Approve to unlock the paid functions, or mark Not approved with a note).
**What the school sees:** a locked function shows a friendly "Upgrade required" screen → **Upgrade** page with your bank-card style account number, a function picker and a receipt upload. Approved payments unlock instantly.
**Security notes:** Admin rights live only in Firestore (`platform_admins`), and the rules stop school accounts from changing functions, prices or the account number. The console pages carry `noindex`. Do not add a robots.txt entry for the folder (it would reveal the path). Locks are enforced in the app interface; they are not a substitute for keeping your own Firebase console private.

## Run / deploy
ES modules need a web server (not `file://`). Locally: `python3 -m http.server` then open http://localhost:8000.
Deploy with Firebase Hosting (`firebase deploy`) or any static host.

## Student verification & transcripts
- **Verify Student** (sidebar) — search by name, see a full profile (details, results by term, payments) and print an official **A4 transcript** with the principal's signature, stamp and a QR code. Each student also has a "view record" shortcut on the Students page.
- QR codes on report cards, certificates, the honor roll and transcripts open the public **verify.html** page, which shows only a short summary (name, class, term, average). Marks and payments are never exposed. This needs the `verifications` rule above.
- **Settings → School profile**: add the principal's name and upload the signature (background is removed automatically). They appear on report cards, certificates and transcripts.
- Class-teacher and principal remarks on report cards are written automatically from each student's average, strongest and weakest subjects and class position.

## Notes
- Report cards are exactly **A4 portrait** (210 × 297 mm), one page per student, with live preview. In the print dialog set margins to *None* and enable *Background graphics*.
- Honor roll, certificates and timetables print on **A4 landscape**.
- QR codes point to `verify.html` (documents) and `apply` (application status) on whatever address the site is hosted at (see `VERIFY_BASE` in `js/config.js`), so they only work once the site is online.
- Brand colours (from the logo): blue `#1F3C9E`, crimson `#A0202A`, white. Change them in `css/base.css` (`:root`).

## Online applications (new)
- **Staff:** *Admissions → Application Form* — create the application link (one click), turn applications **open/closed**, edit the step-by-step form (rename steps, add/edit/reorder/remove questions; student name and class are required for the record), choose which classes are open (taken from your Classes), and set admission-letter details (session, resumption date, what to bring).
- **Public link:** `https://your-domain/apply` (the clean address works on Firebase Hosting; `firebase.json` turns on `cleanUrls`). Also works as `apply.html`. The public home page (`home.html`) has **Apply now** and **Check status**, and shows no staff-login link. Staff sign in at the site root (`/`).
- **Parents:** fill the form step by step, get a success message with an application number, and print an A4 **acknowledgement slip** (all details, QR code, instructions, tear-off school copy). They can check status any time with the number or the QR code.
- **Staff review:** *Admissions → Applications* — see every applicant with all answers and photo; mark **Admitted / Not admitted / Pending** with a comment the applicant sees; print the slip and the A4 **admission letter** (photo, QR, principal signature); **move an admitted applicant to Students**; print an A4 landscape **record sheet** (also on Verify Student for any student).
- Publish `firestore.rules` again: it adds `application_config` and `applications` (the application number is the key for public status checks; staff-only for everything else).
- The platform admin can lock **Online Applications**, which also closes the public form.

## Bulk import & student lists (new function: "Bulk Import & Student Lists")
- **Academics → Bulk Import:** a 4-step wizard. (1) Upload an Excel file (`.xlsx`, `.xls` or `.csv`); the heading row is found automatically. (2) **Match columns** to student details (Full name or Surname/First/Other names, Class, Gender, Date of birth, Guardian, Phone, Address, Admission no.). Common headings are matched for you. (3) **Review**: class names such as “P1”, “Pri 2”, “Nur 1” are matched to your classes; unknown ones can be fixed in one click; dates, genders and phone numbers (missing leading 0) are repaired; duplicates and bad rows are flagged and can be skipped. (4) Import with a progress bar. Use **Download Excel template** (branded, with class and gender drop-downs) for the easiest start.
- **Academics → Student List:** choose a class (or all), columns and order. **Print / Save as PDF** gives an A4 landscape list with a verification QR code (new page per class if you like); **Download Excel** gives a styled workbook with your logo, school name, a QR code and a summary sheet. The QR opens the public verify page.
- Excel features load SheetJS and ExcelJS from cdnjs, so they need an internet connection. The platform admin can lock this function like any other.

## Troubleshooting sign-in
| Message / symptom | Fix |
|---|---|
| "That email or password isn't right" | The user must exist in **Authentication → Users**. Use *Add user*, or reset the password. |
| "Email/Password sign-in is not enabled" | **Authentication → Sign-in method → Email/Password → Enable**. |
| "Authentication isn't set up yet" | **Authentication → Get started** once for the project. |
| "This page was opened as a file" / button does nothing | Serve the folder over http (`python3 -m http.server`) or use Firebase Hosting. |
| Signed in but "school data couldn't load" | Create the **Firestore database** and publish the rules above. |

## School fee receipt
Receipts print on one A4 page with a school copy to tear off and a QR code that opens `verify.html`. A receipt that is deleted or cancelled shows as **Cancelled** when scanned. Layout: `js/receipt.js` and the last part of `css/print.css`.

## Demo mode for locked functions
A locked function offers **Try the demo**. The demo runs on sample pupils kept in the browser (`js/demo.js`); it never reads or writes school records, and every printout is stamped DEMO. Approving a payment (or switching the function on) in the platform console unlocks the real function. The console also has a per-function **Allow staff to try a demo** tick box.


## Student portal (student-login.html, student.html)
- Students open **student-login.html** (linked from the school website), type their Student ID (shown on receipts and under each name on the Students page, e.g. DA-AB12CD), then create a password the first time.
- Students can only read their own report cards, payments, receipts and statement. They can never open staff pages.
- Staff: on the **Students** page the key button resets a student's password.
- **Firebase set-up:** publish `firestore.rules`, keep Email/Password sign-in ON, and keep Authentication -> Settings -> User actions -> "Enable create (sign-up)" ON (students create their own account). Because sign-up is on, anyone could register an ordinary email address and be treated as staff. To prevent that, publish `firestore.rules.strict-staff` instead and add one document `staff_users/{UID}` in the console for each staff member (UIDs are in Authentication -> Users).

## Paying school fees online (students)
- **Settings -> School bank account:** enter the bank name, account number and account name. Students see it on their Fees page under "Pay school fees".
- A student sends the amount, date and a photo of the bank receipt. It stays **pending** and does not change the fee balance.
- **Payment Proofs** (Administration menu): open the receipt picture, then **Approve** (this records the payment and creates the normal receipt) or **Reject** with a reason the student can read. The dashboard shows a notice when payments are waiting.
- Publish the new `firestore.rules` (it adds `payment_proofs`).

## Ordering functions (invoice and receipt)
A school picks locked functions on **Upgrade**, reviews the total, and places an order. It then prints an A4 invoice from Abu-Abdurrahman CodeVerge Technology (with a QR code), pays into the platform account, and sends its bank receipt. The platform administrator reviews the order under **Payment receipts** and approves it. That enables the functions, issues receipt number CVR-..., and shows a "Payment successful and verified" notice on the school dashboard with a printable A4 receipt. Publish the updated `firestore.rules` (the `upgrade_requests` rules changed).

## Student ID cards
**ID Cards** (staff) prints double-sided cards, 3.4 in tall by 2.2 in wide, nine to an A4 sheet (fronts, then backs lined up for two-sided printing). Each card has a QR code that opens the verification page. **Settings on that page** set the "valid until" date and whether pupils can see and print their own card. Pupils then get an **ID Card** tab in the student portal. The function is the platform function "Student ID Cards": check its price in the platform console under Functions.

## Exam cards
**Exam Cards** (staff) sets the exam dates, time, venue, rules and a date and time for every subject of each class. Saving with "Announce to pupils" ticked shows an exam notice on each pupil's home page and registers a QR code for every pupil. A pupil's card unlocks only when the exam term's fee is paid (a whole-session payment covers every term; a term with no fee set needs nothing). Staff print or preview cards for a class, two A5 cards per A4 sheet. Pupils who haven't paid are skipped unless "Include pupils who have not paid" is ticked. Publish the updated `firestore.rules` (new `exams` collection).

## Guided tour (v9)
- Staff: 15-step tour, starts once on the first dashboard visit; replay with the **Tour** button in the top bar.
- Students: 9–10 step tour on the student portal; replay with **Take the tour** (sidebar) or the route icon (phone top bar).
- Files: `js/tour.js` (engine), `js/tour-staff.js`, `js/tour-student.js`, `css/tour.css`.
- Progress is stored per user in localStorage (`da_tour_staff_v1_<uid>`, `da_tour_stu_v1_<studentId>`). Set `localStorage.da_tour_off="1"` to disable auto-start.
