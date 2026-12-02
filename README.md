# FAYA Nepal Web Platform & CMS Redesign

Official decoupled monorepo for the redesign of the **FAYA Nepal (Forum for Awareness and Youth Activity)** web platform and content management system, replacing the legacy WordPress installation (`https://fayanepal.org/`).

---

## Architecture & Decoupled Tech Stack

| Layer | Technology Stack | Purpose |
| :--- | :--- | :--- |
| **Backend API (`backend/`)** | Node.js, Express.js, TypeScript (`ES2022` / `CommonJS`), Prisma ORM | Modular REST API, RBAC authentication, domain services, standardized JSON envelopes (`ApiResponse<T>`) |
| **Database** | PostgreSQL (`>= 14`) | Normalized relational schema (`User`, `Program`, `Project`, `ImpactMetric`, `Publication`, `Vacancy`, `Application`, `Post`, `ContactInquiry`) |
| **Frontend (`apps/web/` - planned)** | Next.js (App Router), TypeScript, Tailwind CSS | Public NGO portal, transparency hub, careers portal, and administrative CMS dashboard |
| **API & Legacy Prototypes (`apps/api/`)** | Express.js, TypeScript, Zod, Morgan, Prisma | Initial Week 1 API skeleton and Postman test collection baseline |
| **Documentation (`docs/`)** | Markdown, Postman v2.1 JSON | Legacy site UX/content audit, WordPress MySQL audit & migration map, API collections |

---

## Project Folder Tree

```text
.
├── backend/                                   # Modular backend API & PostgreSQL data layer
│   ├── prisma/
│   │   └── schema.prisma                      # Normalized PostgreSQL schema & enums
│   ├── src/
│   │   ├── config/
│   │   │   └── db.ts                          # PrismaClient singleton (query logging in dev)
│   │   ├── middlewares/                       # Auth, RBAC, and validation middleware (Week 2+)
│   │   ├── modules/
│   │   │   ├── auth/                          # Authentication & RBAC module
│   │   │   ├── contacts/                      # Public contact inquiries module
│   │   │   ├── programs/                      # Thematic programs module
│   │   │   ├── projects/                      # Donor projects & impact metrics module
│   │   │   ├── publications/                  # Transparency reports & PDFs module
│   │   │   └── vacancies/                     # Careers & applicant tracking module
│   │   ├── types/
│   │   │   └── api.types.ts                   # ApiResponse<T> envelope & JwtUserPayload types
│   │   ├── app.ts                             # Express middleware, CORS, and /api/v1/health
│   │   └── server.ts                          # HTTP server entry point & graceful shutdown
│   ├── .env.example                           # Environment variable template
│   ├── package.json                           # Dependencies, TypeScript & Prisma scripts
│   └── tsconfig.json                          # Strict TypeScript config (ES2022 / CommonJS)
├── apps/
│   └── api/                                   # Initial Week 1 Express + Zod API baseline
├── docs/
│   ├── legacy-audit.md                        # Pre-redesign UX & content audit
│   ├── week1-wordpress-database-audit.md      # Legacy WordPress MySQL audit & Postgres map
│   └── FAYA_Week1.postman_collection.json     # Postman v2.1 collection for Week 1 checks
├── .gitignore
└── README.md
```

---

## Team Role Distribution

| Team Member | Role | Primary Responsibilities |
| :--- | :--- | :--- |
| **Anmol Poudel** | Backend & Database Architect | Legacy WordPress MySQL database audit, PostgreSQL relational schema modeling (`schema.prisma`), modular `backend/` architecture, auth/RBAC & core API modules |
| **Ashutosh Basnet** | Full-Stack / API & Audit Lead | Pre-redesign functional & content audit (`docs/legacy-audit.md`), API response standards, Zod validation baseline (`apps/api/`), Postman API test collection |
| **Parjun** | Frontend Engineer | Next.js App Router frontend architecture (`apps/web/`), Tailwind CSS design system, public institutional pages, and CMS admin interface |

---

## Local Setup Prerequisites

Ensure the following tools are installed locally before running the backend:

- **Node.js** `>= 18.x` (tested on Node `v24.x`)
- **npm** `>= 10.x`
- **PostgreSQL** `>= 14.x` running locally (default port `5432`) or via Docker/managed Postgres
- **Git** `>= 2.x`

---

## Backend Setup & Database Migration

1. **Navigate to `backend/` and install dependencies:**
   ```bash
   cd backend
   npm install
   ```

2. **Configure environment variables:**
   Copy `backend/.env.example` to `backend/.env` and verify credentials:
   ```bash
   cp .env.example .env
   ```
   ```env
   PORT=5000
   NODE_ENV=development
   CLIENT_ORIGIN="http://localhost:3000"
   DATABASE_URL="postgresql://postgres:postgres@localhost:5432/faya_nepal_db?schema=public"
   ```

3. **Validate & format the Prisma schema:**
   ```bash
   npx prisma format
   npx prisma validate
   ```

4. **Generate Prisma Client & run database migrations:**
   ```bash
   npm run prisma:generate
   npm run prisma:migrate -- --name init_faya_schema
   ```
   *(If you need to inspect records visually, run `npm run prisma:studio`.)*

5. **Run the TypeScript compiler & start the server:**
   ```bash
   npm run build
   npm run dev
   ```
   The API listens on `http://localhost:5000`. Verify health status at:
   - `GET http://localhost:5000/api/v1/health`

### Available Backend Scripts (`backend/package.json`)
- `npm run dev` — Run development server with hot-reload (`ts-node-dev`)
- `npm run build` — Compile strict TypeScript (`src/` -> `dist/`)
- `npm start` — Run compiled production server (`node dist/server.js`)
- `npm run typecheck` — Run TypeScript type check without emitting files
- `npm run prisma:generate` — Generate Prisma Client from `prisma/schema.prisma`
- `npm run prisma:migrate` — Apply pending Prisma migrations (`prisma migrate dev`)
- `npm run prisma:studio` — Open Prisma Studio database explorer

---

## Git Branching Workflow

1. **Individual Feature / Developer Branches:**
   - Each contributor works on a dedicated branch (`anmol`, `ashutoshbranch`, `ParjunBranch`) or scoped feature branch (`feat/<module>`, `fix/<issue>`).
2. **Sync Before Branching or Opening PRs:**
   ```bash
   git fetch origin
   git checkout anmol
   ```
3. **Conventional Commits:**
   Use descriptive conventional commit messages (`feat(...)`, `fix(...)`, `docs(...)`, `chore(...)`, `refactor(...)`).
4. **Never Commit Secrets or Build Artifacts:**
   `.env`, `.env.local`, `node_modules/`, `dist/`, and `.next/` are excluded via `.gitignore`.
5. **Code Review & Integration:**
   Push branch changes to `origin <branch>` and open a Pull Request for peer review before merging into the integration branch.
