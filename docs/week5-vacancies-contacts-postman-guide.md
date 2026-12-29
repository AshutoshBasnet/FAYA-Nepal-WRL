# Week 5 — Vacancies, Applications, Contacts & Flash Notices Postman Guide

Base URL: `http://localhost:5000/api/v1`

All responses follow the standardized `ApiResponse<T>` envelope:

```json
{
  "success": true,
  "data": {},
  "error": null
}
```

## Prerequisites

1. Run PostgreSQL and ensure `backend/.env` is configured from `backend/.env.example`.
2. Start the API server: `cd backend && npm run dev`.
3. Obtain JWT access tokens via `POST /api/v1/auth/login` for:
   - `SUPER_ADMIN` or `HR_STAFF` (`{{hrAccessToken}}`)
   - `PROGRAM_EDITOR` (`{{editorAccessToken}}`) — used to verify `403 FORBIDDEN`.
4. Ensure Cloudinary credentials are set in `backend/.env` when testing PDF resume uploads (`POST /api/v1/vacancies/:id/apply`). SMTP credentials are optional locally; when unset, `email.service.ts` logs a warning and skips sending without crashing.

---

## 1. Create Vacancy (`POST /api/v1/vacancies`)

### 1A. Authorized (`SUPER_ADMIN` or `HR_STAFF`) — Expected `201 Created`

- **Headers:**
  - `Authorization: Bearer {{hrAccessToken}}`
  - `Content-Type: application/json`
- **Body (`raw` JSON):**

```json
{
  "title": "Monitoring & Evaluation Officer",
  "type": "Full-time",
  "location": "Kailali",
  "dutyStation": "Dhangadhi Field Office",
  "description": "Lead monitoring, evaluation, and learning activities across FAYA Nepal programs in Sudurpashchim Province.",
  "requirements": "Bachelor's degree in Social Sciences, Development Studies, or related field with 2+ years of M&E experience.",
  "deadline": "2027-06-30T23:59:59.000Z",
  "isActive": true
}
```

- **Notes:**
  - `slug` is optional (auto-generated from `title` if omitted).
  - `type` must be one of: `Full-time`, `Part-time`, `Contract`, `Tender`.
  - `deadline` must be a valid ISO date string in the **future** (`400 VALIDATION_ERROR` otherwise).
  - Save the returned `data.id` as `{{vacancyId}}` and `data.slug` as `{{vacancySlug}}`.

### 1B. Unauthorized Role (`PROGRAM_EDITOR`) — Expected `403 Forbidden`

- Repeat the same request using `Authorization: Bearer {{editorAccessToken}}`.
- Confirm status **`403`** with error code `FORBIDDEN`.

### 1C. Past Deadline Rejection — Expected `400 Bad Request`

- Send the same payload with `"deadline": "2024-01-01T00:00:00.000Z"`.
- Confirm status **`400`** with `error.code: "VALIDATION_ERROR"` and message `"Deadline must be a date in the future."`.

---

## 2. List Active Vacancies (`GET /api/v1/vacancies`)

- **Method:** `GET`
- **URL:** `{{baseUrl}}/vacancies`
- **Auth:** None (Public)
- **Expected `200 OK`:**
  - Returns only vacancies where `isActive: true` AND `deadline >= current timestamp`.
  - Verify that any expired vacancy (e.g., seeded or manually updated in DB with a past deadline) is **hidden** from this list.

---

## 3. Get Vacancy by Slug (`GET /api/v1/vacancies/:slug`)

- **Method:** `GET`
- **URL:** `{{baseUrl}}/vacancies/{{vacancySlug}}`
- **Auth:** None (Public)
- **Expected:**
  - `200 OK` with full vacancy details.
  - `404 Not Found` (`VACANCY_NOT_FOUND`) for a non-existent slug.

---

## 4. Submit Job Application (`POST /api/v1/vacancies/:id/apply`)

- **Method:** `POST`
- **URL:** `{{baseUrl}}/vacancies/{{vacancyId}}/apply`
- **Auth:** None (Public, rate limited: 10 requests / 15 min per IP)
- **Body:** `form-data`

| Key | Type | Value | Notes |
| :--- | :--- | :--- | :--- |
| `fullName` | Text | `Sita Tharu` | Required (2–150 chars) |
| `email` | Text | `sita.tharu@example.com` | Required valid email |
| `phone` | Text | `+977-9800000000` | Required (7–30 chars) |
| `coverLetter` | Text | `I am excited to apply for the M&E Officer role.` | Optional |
| `website` | Text | *(leave empty)* | Honeypot field — must remain empty |
| `resume` | File | Select a `.pdf` file <= 5 MB | Required PDF only |

### 4A. Valid PDF Resume (<= 5 MB) — Expected `201 Created`
- Uploads buffer directly to Cloudinary (`resourceType: 'raw'`, folder `faya-nepal/resumes`).
- Saves `Application` record with `resumeUrl` in PostgreSQL.
- Triggers `sendApplicationAlert` asynchronously (sends email if SMTP is configured, or logs warning in local dev).

### 4B. Oversized PDF (> 5 MB) — Expected `400 Bad Request`
- Attach a `.pdf` file larger than **5 MB**.
- Confirm status **`400`** with `error.code: "FILE_TOO_LARGE"` and message `"Uploaded resume PDF exceeds the maximum allowed size of 5 MB."`.

### 4C. Non-PDF File Rejection — Expected `400 Bad Request`
- Attach a `.docx`, `.png`, or `.txt` file under `resume`.
- Confirm status **`400`** with `error.code: "INVALID_FILE_TYPE"`.

### 4D. Honeypot Triggered — Expected `400 Bad Request`
- Set `website` to `"http://spam.example.com"`.
- Confirm status **`400`** with `error.code: "VALIDATION_ERROR"` (`"Spam detected."`).

---

## 5. Submit Contact Inquiry (`POST /api/v1/contacts`)

- **Method:** `POST`
- **URL:** `{{baseUrl}}/contacts`
- **Auth:** None (Public, rate limited: 10 requests / 15 min per IP)
- **Headers:** `Content-Type: application/json`
- **Body (`raw` JSON):**

```json
{
  "fullName": "Ram Bahadur Chaudhary",
  "email": "ram.chaudhary@example.com",
  "phone": "+977-9848000000",
  "subject": "Partnership Inquiry",
  "message": "We would like to collaborate with FAYA Nepal on a climate resilience initiative in Kailali.",
  "website": ""
}
```

- **Expected `201 Created`:**
  - Persists `ContactInquiry` in PostgreSQL.
  - Triggers `sendContactInquiryAlert` asynchronously.
- **Validation / Honeypot Check:**
  - Setting `website` to a non-empty string returns `400 VALIDATION_ERROR` (`"Spam detected."`).

---

## 6. Flash Notices (`GET /api/v1/notices/flash`)

- **Method:** `GET`
- **URL:** `{{baseUrl}}/notices/flash`
- **Auth:** None (Public)
- **Expected `200 OK`:**
  - Returns the latest `Post` records where `isFlashAlert: true`, ordered by `createdAt` descending (default limit: 5).
  - Returns an empty array `[]` if no flash alerts exist yet.
