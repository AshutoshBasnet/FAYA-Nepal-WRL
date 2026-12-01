# FAYA Nepal Web Platform Redesign

Official monorepo for the redesign of the **FAYA Nepal (Forum for Awareness and Youth Activity)** web platform.

---

## Repository Structure

```text
.
├── apps/
│   ├── api/                 # Node.js + Express + TypeScript + Prisma + PostgreSQL REST API
│   └── web/                 # Next.js (App Router) + TypeScript + Tailwind CSS frontend (planned)
├── docs/
│   ├── legacy-audit.md                     # Pre-redesign audit of https://fayanepal.org/
│   └── FAYA_Week1.postman_collection.json  # Postman v2.1 collection for Week 1 API checks
└── .gitignore
```

### Workspaces
- **`apps/api`**: Backend REST API built with Express.js, TypeScript, Prisma ORM (PostgreSQL), and Zod validation. Exposes standardized JSON envelopes (`{ success, data, error }`).
- **`apps/web`**: Frontend web application directory reserved for the Next.js App Router, Tailwind CSS, React Hook Form, Zod, and TanStack Query client.
- **`docs`**: Project documentation, legacy site audit, and Postman API collections.

---

## Local Setup & Run Instructions

### Prerequisites
- **Node.js** `>= 18` (tested on Node `v24.x`)
- **npm** `>= 10`
- **PostgreSQL** running locally or via a managed instance

### 1. Backend API (`apps/api`)

1. Navigate to the API directory and install dependencies:
   ```bash
   cd apps/api
   npm install
   ```

2. Create your environment file from the example template:
   ```bash
   cp .env.example .env
   ```
   Update `DATABASE_URL` in `apps/api/.env` with your PostgreSQL credentials if needed:
   ```env
   PORT=5000
   CLIENT_URL=http://localhost:3000
   DATABASE_URL=postgresql://postgres:password@localhost:5432/faya_nepal?schema=public
   ```

3. Generate the Prisma Client:
   ```bash
   npx prisma generate
   ```

4. Start the development server:
   ```bash
   npm run dev
   ```
   The API will listen on `http://localhost:5000`.

5. Useful scripts in `apps/api`:
   - `npm run dev` — Start hot-reloading dev server (`tsx watch src/server.ts`)
   - `npm run typecheck` — Run TypeScript type checks (`tsc --noEmit`)
   - `npm run build` — Compile TypeScript to `dist/`
   - `npm start` — Run the compiled production build (`node dist/server.js`)

### 2. Verifying the API with Postman

Import [docs/FAYA_Week1.postman_collection.json](./docs/FAYA_Week1.postman_collection.json) into Postman and run the **FAYA Nepal API - Week 1** collection against `http://localhost:5000`:
- `GET /api/v1/health` — Returns `200 OK` with `{ "success": true, "data": { "status": "UP", "database": "CONNECTED" }, "error": null }`.
- `GET /api/v1/unknown` — Returns `404 Not Found` with `{ "success": false, "data": null, "error": { "code": "NOT_FOUND", "message": "..." } }`.
