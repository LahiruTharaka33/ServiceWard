# MedEquip

Inventory and maintenance tracking for biomedical equipment (MRI, CT scanners, ventilators, …) across hospitals.

**Hospital → Department → Machine.** Each machine shows when it was last serviced and when its next service is due, with colour status (green up to date, yellow due within 30 days, red overdue).

## Who can do what

| Role | Sees | Can change |
| --- | --- | --- |
| Administrator | Everything | Everything: hospitals, departments, machines, machine types, users, engineer assignments |
| Biomedical engineer | Hospitals they are assigned to | Record maintenance and change a machine's condition in those hospitals |
| Doctor / staff | Their own hospital | Nothing (view only) |

All rules live in [`src/lib/permissions.ts`](src/lib/permissions.ts) and are checked on the server in every page and action.

## How service dates work

Engineers never type "last serviced" or "next due". They **record maintenance** (type, date, result, findings, condition afterwards), and the system works out the dates ([`src/lib/maintenance.ts`](src/lib/maintenance.ts)):

- **Last serviced** = date of the most recent *scheduled service*. Repairs, calibrations and safety tests are kept in the history but don't reset the service clock.
- **Next due** = last serviced + the machine's service interval, unless the engineer set a custom next date on that service.

Every change is written to an append-only change log (Administration → Change log).

## Running it locally

Requirements: Node.js 20+.

```bash
npm install
npm run db:start      # starts a local PostgreSQL (Prisma dev server) in the background
cp .env.example .env  # then paste the TCP URL printed above into DATABASE_URL, and set SESSION_SECRET
npm run db:migrate    # creates the tables
npm run db:seed       # loads demo hospitals, machines and users
npm run dev           # http://localhost:3000
```

### Demo logins

The seed creates these users. All of them share the development password defined as `DEV_PASSWORD` in [`prisma/seed.ts`](prisma/seed.ts).

| Email | Role |
| --- | --- |
| admin@medequip.test | Administrator |
| nimal@medequip.test | Engineer – City General Hospital |
| kavindi@medequip.test | Engineer – both hospitals |
| dr.perera@medequip.test | Doctor – City General Hospital (view only) |
| nurse.silva@medequip.test | Nurse – Lakeside Teaching Hospital (view only) |

Never use the seed or its password in production.

## Tech

Next.js 16 (App Router, server actions) · TypeScript · PostgreSQL · Prisma 7 · Tailwind CSS 4 · signed-cookie sessions (`jose`) with bcrypt-hashed passwords.

| Path | What |
| --- | --- |
| `prisma/schema.prisma` | Data model |
| `src/lib/` | Auth, permissions, date logic, audit log |
| `src/app/actions/` | Server actions (all writes) |
| `src/app/(app)/` | Signed-in pages |

## Phase 1 scope (done) and what's next

Done: sign-in and roles, hospitals/departments/machines, engineer assignment, maintenance records with automatic dates, colour-coded dashboard, change log.

Next (Phase 2 in the proposal): fault reporting by staff, email reminders, document/photo attachments, QR code stickers.
