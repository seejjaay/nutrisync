# NutriSync

**Connecting Patient Care Through Nutrition and Technology.**

NutriSync is a dietary and nutrition tracker for hospital patients, and for the families who carry the plan on at home. It gets each patient's meal plan, allergies and feeding instructions to everyone who handles the food: dietitians, nurses, doctors, the kitchen, the patient and caregivers.

**Live app:** https://nutrisync-ph.vercel.app (choose **Try demo mode**, no account needed)

> A hackathon prototype with made-up people. It is not a medical device and gives no medical advice.

## The problem

- Patients pay for separate consultations to ask about their diet.
- Hospitals may serve one standard meal to patients who have different allergies and restrictions.
- Travelling for routine consultations costs money and time.
- Patients have questions when no healthcare professional is free to answer.
- Nutritional needs change with a patient's condition, lab findings and vital signs.
- In a busy ward, it is easy to lose track of meals, medicines and feeding schedules.

## The solution

| Feature | What it does |
|---|---|
| **Meal tracker per patient** | Ward, room, allergies, restrictions, prescribed diet and scheduled meals. A food that clashes with a recorded allergy can't be added to the plan. |
| **Meal notices** | A meal appears on its ward's nurse station one hour before it is due, and only on that ward's. The kitchen sees trays further ahead, grouped by mealtime with a count of each diet. |
| **Nurse check and coordination** | Nurses check a meal before it is served, or hold it with a reason. The kitchen replies, and the hold stays until clinical staff release it. |
| **Admission and transfer** | A nurse confirms the patient has arrived, and notices then follow the patient to that ward. |
| **Online consultation and messages** | Patients and caregivers ask a dietitian without travelling. Care group and private messages continue after discharge, and nurses can pass a question to a doctor or dietitian. |
| **Meals, medicines and feeding** | Meal and medicine schedules, fluid intake and output, tube (enteral) and IV (parenteral) feeds, with the feeding method shown clearly. What is due just after midnight shows up beforehand and is recorded on the right day. |
| **Vital signs and lab results** | Readings with charts, alerts against limits the care team sets, and lab results kept exactly as written. |

Also in the app: daily view and progress at home, a suggested swap when a food isn't available, the clinic's own foods, a printable routine, a chime for new station notices, filters on the station and alerts, a patient list grouped by ward that puts whoever needs attention first, and a simple referral to another doctor.

## Who can do what

| Role | Access |
|---|---|
| Doctor | Full access to the tracker for their patients; adds staff, patients and caregivers. |
| Nurse | Full access to the tracker; runs a ward station; adds patients and caregivers. |
| Dietitian | Meal plans and consultations for admitted patients. |
| Kitchen | Meal trays only. No patient records. |
| Patient | Views their plan and can't edit it. At home, marks items done and reports what isn't available. |
| Caregiver | The same, for the patient they look after. |

## Demo mode

Press **Try demo mode** on the sign-in page and pick a person. Each visitor gets a private copy of a sample clinic, so you can change anything. **Switch account** moves between people and keeps your changes. **Reset demo** starts again, with meals due within the hour.

**A two-minute story to try:** as Joy Santos, hold Teresa's snack because a sore mouth makes the apple hard to chew. As Dante Ramos, see that the tray is blocked and reply that the kitchen can stew it soft. As Maria Lim, release the hold under **Alerts**. Back as Joy, mark the snack checked and eaten.

| Account | Role | What to try |
|---|---|---|
| Joy Santos, RN | Nurse, Ward 3A | The station: filter it, confirm an arrival, hold a meal, check and record it, see a vital sign alert. |
| Ben Cruz, RN | Nurse, Ward 3B | A second station that sees only its own ward. |
| Dante Ramos | Kitchen | Trays to prepare; reply to a held meal. |
| Maria Lim, RND | Dietitian | Alerts: release a held meal, answer consultation requests. |
| Dr. Anna Sy | Ward doctor | Edit a meal plan, add a food, admit or move a patient, add a ward. |
| Teresa Navarro | Inpatient | Shrimp allergy, low salt; an apple and yogurt snack is due soon. View only while admitted. |
| Andres Bautista | Inpatient | Fed by tube, so no meal tray. |
| Grace Tolentino | Inpatient, Ward 3B | Diabetic diet. |
| Noel Garcia | Arriving patient | Expected on Ward 3A, with no meal plan yet. |
| Rosa Dela Cruz | Patient at home | Today, progress, messages. |
| Liza Dela Cruz | Caregiver (Rosa's daughter) | Consultations and messages; a referral waiting for a time. |
| Miko Aquino | Patient, 9 years old | A child's view; messages are handled by the parent. |
| Ramon Aquino | Caregiver (Miko's father) | Follow a child's routine. |
| Dr. Elena Reyes | Doctor | Routines for patients at home; answer passed-on questions; refer a patient. |
| Carla Mendoza, RN | Home care nurse | Patients at home. |
| Dr. Marco Villanueva | Second doctor | Receives the referral. |

## Privacy and security

- Accounts are invite only, through single-use links. Passwords are hashed with scrypt, and repeated failed sign-ins are slowed down.
- Every table has row level security with no public policies. Only the server holds the database key.
- Which clinic you see always comes from your signed-in account.
- Published routines are kept as versions, and mistakes in fluid and lab records are struck out, not erased.
- Demo data and real data are kept apart, and each has its own session.

## Built with

- [Next.js](https://nextjs.org) 16, React 19, TypeScript and Tailwind CSS 4
- [Supabase](https://supabase.com) (Postgres)
- [Vercel](https://vercel.com)
- [Vitest](https://vitest.dev) and [Playwright](https://playwright.dev)
- Food values from [USDA FoodData Central](https://fdc.nal.usda.gov), SR Legacy (public domain). They are approximate.
- Nunito typeface
- [Claude Code](https://claude.com/claude-code), an AI coding assistant

## Setup

You need Node.js 22.12 or 24 and a free Supabase project.

1. Clone this repository, then install:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and fill in your project's URL and secret key. Never commit this file.

3. Create the database tables:

   ```bash
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push --remote
   ```

4. Start the app and open http://localhost:3000:

   ```bash
   npm run dev
   ```

### Real mode

Make the first clinic and doctor. The command prints a one-time link where the doctor sets a password.

```bash
node --env-file=.env.local scripts/create-doctor.mjs "Dr. Name" name@example.com "Clinic name"
```

### Demo mode switch

Set `DEMO_ENABLED=false` to remove demo mode.

### Tests

```bash
npm test
npm run typecheck
npm run lint
```

`npm test` runs against the Supabase project in `.env.local`, and removes the test clinics it makes. Use a project without real records.

Browser tests need Microsoft Edge:

```bash
npm run build
npm run test:e2e
```

### Deploy

Import the repository into Vercel and set `SUPABASE_URL`, `SUPABASE_SECRET_KEY` and `DEMO_ENABLED`.

## Limits of this prototype

- Station notices appear on screens that are open. There are no phone notifications.
- The app has no vital sign limits of its own and never interprets a lab result.
- All sample patients, staff and records are fictional.

## Team

NutriSync is owned by:

- CJ Nicko B. Rosales
- Ma. Samantha Grace I. Orense

## License

[MIT](LICENSE)
