# Week 5 — Vacancy Expiry Scoping, Indexing, Rate Limiting & Honeypot Notes

**Prepared by:** Anmol Poudel (Backend & System Architecture Lead)  
**For:** Ashutosh Basnet (API Controllers / Full-Stack) & Parjun (Frontend - Next.js)  
**Branch:** `anmol`  
**Scope:** Deadline/notice database indexes (`backend/prisma/schema.prisma`), automated vacancy expiry helpers (`backend/src/modules/vacancies/vacancy.scope.ts`), and anti-abuse middlewares (`rateLimiter.middleware.ts`, `honeypot.middleware.ts`).

---

## 1. Schema Index Updates (`backend/prisma/schema.prisma`)

Added indexes to support filtered public vacancy listings, slug lookups, and notice/flash-alert queries:

| Model | Index Definition | Query Pattern Served |
| :--- | :--- | :--- |
| **`Vacancy`** | `@@index([slug])` (alongside `@unique`) | Public vacancy detail lookups (`GET /api/v1/vacancies/:slug`) |
| **`Vacancy`** | `@@index([isActive, deadline])` | Automated active & non-expired vacancy queries (`activeVacancyWhere()`) |
| **`Post`** | `@@index([isNotice, isFlashAlert])` | Combined notice & flash-alert banner queries |

---

## 2. Automated Vacancy Expiry Scoping (`backend/src/modules/vacancies/vacancy.scope.ts`)

Instead of relying on manual admin deactivation or cron jobs to hide closed openings, public vacancy queries enforce expiry directly against the current timestamp:

- **`activeVacancyWhere(now = new Date())`:**
  Returns `{ isActive: true, deadline: { gte: now } }` for Prisma `where` clauses. Any vacancy with `isActive: false` or `deadline < NOW()` is automatically excluded from public responses.
- **`isVacancyOpen(vacancy, now = new Date())`:**
  Returns `true` only when `vacancy.isActive === true` and `vacancy.deadline >= now` (returning `false` safely on invalid/NaN dates). Call this before persisting any new `Application` submission.

```ts
// Public list endpoint (GET /api/v1/vacancies)
const vacancies = await prisma.vacancy.findMany({
  where: activeVacancyWhere(),
  orderBy: { deadline: 'asc' },
});

// Application submission guard (POST /api/v1/vacancies/:id/apply)
const vacancy = await prisma.vacancy.findUnique({ where: { id: req.params.id } });
if (!vacancy || !isVacancyOpen(vacancy)) {
  throw new AppError('This vacancy is closed or no longer accepting applications.', 400, 'VACANCY_CLOSED');
}
```

---

## 3. Rate Limiting & Honeypot Integration Guide (for Ashutosh)

### 3.1 `publicFormLimiter` & `apiGeneralLimiter` (`backend/src/middlewares/rateLimiter.middleware.ts`)
- **`publicFormLimiter`:** Maximum **5 requests per hour per IP** (`windowMs: 60 * 60 * 1000`, `limit: 5`), using `standardHeaders: true` and `legacyHeaders: false`. Returns HTTP `429` with:
  ```json
  {
    "success": false,
    "data": null,
    "error": {
      "code": "RATE_LIMIT_EXCEEDED",
      "message": "Too many submissions from this IP address. Please try again after an hour."
    }
  }
  ```
- **`apiGeneralLimiter`:** Lenient baseline limiter (**100 requests per 15 minutes per IP**) for general public API routes.

### 3.2 `checkHoneypot(fieldName = 'website')` (`backend/src/middlewares/honeypot.middleware.ts`)
- Checks `req.body?.[fieldName]`. If a bot populates the hidden field (non-empty string after trimming, or any non-null/non-string value), the request is immediately rejected with HTTP `400` without hitting PostgreSQL:
  ```json
  {
    "success": false,
    "data": null,
    "error": {
      "code": "BOT_DETECTED",
      "message": "Submission rejected due to suspicious automated activity."
    }
  }
  ```
- **Frontend note (Parjun):** Render a visually hidden (e.g. off-screen CSS `sr-only`, `tabIndex={-1}`, `autoComplete="off"`) input named `website` in both the Job Application and Contact Inquiry forms so legitimate users leave it empty.

### 3.3 Route Wiring Examples

```ts
// POST /api/v1/vacancies/:id/apply
vacancyRouter.post(
  '/:id/apply',
  publicFormLimiter,
  checkHoneypot('website'),
  applyToVacancyHandler
);

// POST /api/v1/contacts
contactRouter.post(
  '/',
  publicFormLimiter,
  checkHoneypot('website'),
  createContactInquiryHandler
);
```

*(Apply `checkHoneypot` **after** `express.json()` or `multer` body parsing so `req.body` is populated before inspection.)*

---

## 4. Verification & Testing Checklist

1. **Rate Limit (`429 Too Many Requests`):**
   Send 6 rapid `POST` requests from the same IP to `/api/v1/contacts` (or `/api/v1/vacancies/:id/apply`). Requests 1–5 are processed; the **6th request** returns HTTP `429` with `error.code === "RATE_LIMIT_EXCEEDED"` and standard `RateLimit-*` headers.
2. **Honeypot Trap (`400 BOT_DETECTED`):**
   Submit a JSON body containing `"website": "https://spam.example.com"`. Verify the API immediately returns HTTP `400` with `error.code === "BOT_DETECTED"` and no row is written to PostgreSQL. Verify an empty `""` or omitted `website` field passes through cleanly.
3. **Expired Deadline Behavior:**
   - Insert or mock a `Vacancy` with `deadline` in the past (`deadline < NOW()`) and `isActive: true`.
   - Confirm `activeVacancyWhere()` excludes it from public `GET /api/v1/vacancies`.
   - Confirm `isVacancyOpen(vacancy)` returns `false`, blocking late `POST /api/v1/vacancies/:id/apply` submissions.
