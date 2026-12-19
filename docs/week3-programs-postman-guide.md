# Week 3 — Programs, Projects & Impact Metrics Postman Testing Guide

**Modules:** `backend/src/modules/programs/` & `backend/src/modules/projects/`  
**Base URL:** `http://localhost:5000/api/v1`  
**Standard Envelope:** `{ "success": boolean, "data": T | null, "error": { "code": string, "message": string, "details"?: object } | null }`

---

## Prerequisites & Auth Tokens

Before testing protected write endpoints (`POST`, `PUT`, `PATCH`, `DELETE`), obtain Bearer tokens via `POST /api/v1/auth/login` (see [week2-auth-postman-guide.md](./week2-auth-postman-guide.md)):
- `{{superAdminToken}}` — `admin@fayanepal.org` (`SUPER_ADMIN`)
- `{{editorToken}}` — `editor@fayanepal.org` (`PROGRAM_EDITOR`)
- `{{hrToken}}` — `hr@fayanepal.org` (`HR_STAFF`)

---

## 1. Programs API (`/api/v1/programs`)

### 1.1 `GET /api/v1/programs` (Public)
Lists all programs ordered by `displayOrder` and `title`, including child project counts (`projectCount` and `_count.projects`).

- **URL:** `GET http://localhost:5000/api/v1/programs`
- **Optional Query:** `?active=true` to list only active programs.
- **Expected:** `200 OK` with array of programs and `projectCount`.

---

### 1.2 `GET /api/v1/programs/:slug` (Public)
Fetches a single program with nested projects, impact metrics, status counts (`projectsByStatus`), and safe completion percentage aggregations.

- **URL:** `GET http://localhost:5000/api/v1/programs/promote-resilient-environment`
- **Expected:** `200 OK` with `{ program, totals, projects }`.

---

### 1.3 `POST /api/v1/programs` (`SUPER_ADMIN`, `PROGRAM_EDITOR`)
Creates a new thematic program. `slug` is optional and auto-slugified from `title` when omitted.

- **URL:** `POST http://localhost:5000/api/v1/programs`
- **Headers:**
  - `Authorization: Bearer {{editorToken}}`
  - `Content-Type: application/json`
- **Body (`raw` JSON):**
  ```json
  {
    "title": "Promote Resilient Environment",
    "summary": "Climate resilience, WASH, and community health systems across Sudurpashchim.",
    "description": "Advancing sustainable natural resource governance, climate adaptation, safe water, sanitation, and hygiene (WASH), and community health systems in western Nepal.",
    "coverImage": "https://res.cloudinary.com/demo/image/upload/v1/faya-nepal/resilient-env.jpg",
    "displayOrder": 2,
    "isActive": true
  }
  ```
- **Expected:** `201 Created` with created program record (including generated `id` and `slug`).

---

### 1.4 `PUT /api/v1/programs/:id` (`SUPER_ADMIN`, `PROGRAM_EDITOR`)
Updates an existing program by UUID.

- **URL:** `PUT http://localhost:5000/api/v1/programs/{{programId}}`
- **Headers:**
  - `Authorization: Bearer {{editorToken}}`
  - `Content-Type: application/json`
- **Body (`raw` JSON):**
  ```json
  {
    "summary": "Updated summary for climate resilience and community health initiatives.",
    "displayOrder": 1
  }
  ```
- **Expected:** `200 OK` with updated program record.

---

### 1.5 `DELETE /api/v1/programs/:id` (`SUPER_ADMIN` Only)
Deletes a program by UUID.

- **URL:** `DELETE http://localhost:5000/api/v1/programs/{{programId}}`
- **Headers:**
  - `Authorization: Bearer {{superAdminToken}}`
- **Expected:** `200 OK` with `{ "id": "{{programId}}", "message": "Program deleted successfully." }` (or `409 PROGRAM_HAS_PROJECTS` if child projects still reference it).

---

## 2. Projects & Impact Metrics API (`/api/v1/projects`)

### 2.1 `GET /api/v1/projects` (Public + Dynamic Filters)
Lists projects with parent `program` and nested `impactMetrics`. Supports dynamic query filters:

- **All Projects:** `GET http://localhost:5000/api/v1/projects`
- **Filter by District & Status:** `GET http://localhost:5000/api/v1/projects?district=Kailali&status=ACTIVE`
- **Filter by Donor:** `GET http://localhost:5000/api/v1/projects?donor=UNDP`
- **Filter by Program ID:** `GET http://localhost:5000/api/v1/projects?programId={{programId}}`
- **Combined Filters:** `GET http://localhost:5000/api/v1/projects?district=Kailali&donor=DCA&status=COMPLETED&programId={{programId}}`
- **Expected:** `200 OK` with filtered project array.

---

### 2.2 `GET /api/v1/projects/:slug` (Public)
Fetches a single project with its parent program and ordered impact metrics.

- **URL:** `GET http://localhost:5000/api/v1/projects/community-cancer-awareness-program-c-cap`
- **Expected:** `200 OK` with project object including `program` and `impactMetrics`.

---

### 2.3 `POST /api/v1/projects` (`SUPER_ADMIN`, `PROGRAM_EDITOR`)
Atomically creates a project and optional nested `metrics` inside a Prisma transaction.

- **URL:** `POST http://localhost:5000/api/v1/projects`
- **Headers:**
  - `Authorization: Bearer {{editorToken}}`
  - `Content-Type: application/json`
- **Body (`raw` JSON):**
  ```json
  {
    "programId": "{{programId}}",
    "title": "Community Cancer Awareness Program (C-CAP)",
    "summary": "Early screening and awareness camps for rural women in Kailali.",
    "description": "Enhancing community-level awareness, screening camps, and early detection of breast and cervical cancer among rural women in Sudurpashchim Province.",
    "donorName": "Public Health Partnership",
    "budgetNPR": 5400000,
    "targetDistrict": "Kailali",
    "status": "ACTIVE",
    "coverImageUrl": "https://res.cloudinary.com/demo/image/upload/v1/faya-nepal/ccap.jpg",
    "startDate": "2025-08-01T00:00:00.000Z",
    "endDate": null,
    "metrics": [
      {
        "metricTitle": "Women Reached via Early Screening",
        "targetValue": 2000,
        "achievedValue": 500,
        "unit": "women"
      },
      {
        "metricTitle": "FCHVs Trained on Cancer Screening",
        "targetValue": 80,
        "achievedValue": 20,
        "unit": "volunteers"
      }
    ]
  }
  ```
- **Expected:** `201 Created` with project, `program`, and created `impactMetrics`.

---

### 2.4 `PUT /api/v1/projects/:id` (`SUPER_ADMIN`, `PROGRAM_EDITOR`)
Updates project fields (and optionally syncs nested metrics transactionally).

- **URL:** `PUT http://localhost:5000/api/v1/projects/{{projectId}}`
- **Headers:**
  - `Authorization: Bearer {{editorToken}}`
  - `Content-Type: application/json`
- **Body (`raw` JSON):**
  ```json
  {
    "status": "COMPLETED",
    "endDate": "2026-12-01T00:00:00.000Z",
    "budgetNPR": 5600000
  }
  ```
- **Expected:** `200 OK` with updated project.

---

### 2.5 `DELETE /api/v1/projects/:id` (`SUPER_ADMIN` Only)
Deletes a project and cascades deletion to its child impact metrics.

- **URL:** `DELETE http://localhost:5000/api/v1/projects/{{projectId}}`
- **Headers:**
  - `Authorization: Bearer {{superAdminToken}}`
- **Expected:** `200 OK` with `{ "id": "{{projectId}}", "message": "Project deleted successfully." }`.

---

### 2.6 `POST /api/v1/projects/:id/metrics` (`SUPER_ADMIN`, `PROGRAM_EDITOR`)
Adds a new impact metric to an existing project.

- **URL:** `POST http://localhost:5000/api/v1/projects/{{projectId}}/metrics`
- **Headers:**
  - `Authorization: Bearer {{editorToken}}`
  - `Content-Type: application/json`
- **Body (`raw` JSON):**
  ```json
  {
    "metricTitle": "Rural Health Posts Equipped",
    "targetValue": 12,
    "achievedValue": 4,
    "unit": "health posts"
  }
  ```
- **Expected:** `201 Created` with created impact metric record.

---

### 2.7 `PATCH /api/v1/projects/:projectId/metrics/:metricId` (`SUPER_ADMIN`, `PROGRAM_EDITOR`)
Updates `achievedValue`, `targetValue`, `metricTitle`, or `unit` for a project's metric.

- **URL:** `PATCH http://localhost:5000/api/v1/projects/{{projectId}}/metrics/{{metricId}}`
- **Headers:**
  - `Authorization: Bearer {{editorToken}}`
  - `Content-Type: application/json`
- **Body (`raw` JSON):**
  ```json
  {
    "achievedValue": 9
  }
  ```
- **Expected:** `200 OK` with updated impact metric record.

---

### 2.8 `DELETE /api/v1/projects/:projectId/metrics/:metricId` (`SUPER_ADMIN` Only)
Deletes a specific impact metric belonging to the project.

- **URL:** `DELETE http://localhost:5000/api/v1/projects/{{projectId}}/metrics/{{metricId}}`
- **Headers:**
  - `Authorization: Bearer {{superAdminToken}}`
- **Expected:** `200 OK` with `{ "id": "{{metricId}}", "projectId": "{{projectId}}", "message": "Impact metric deleted successfully." }`.

---

## 3. Negative & Security Test Checklist

| # | Request | Condition / Invalid Payload | Expected Status & Error Code |
| :--- | :--- | :--- | :--- |
| 1 | `GET /api/v1/projects?status=INVALID_STATUS` | Invalid `ProjectStatus` enum in query filter | `400` — `VALIDATION_ERROR` |
| 2 | `GET /api/v1/projects?programId=not-a-uuid` | Non-UUID `programId` query parameter | `400` — `VALIDATION_ERROR` |
| 3 | `POST /api/v1/projects` | Nested metric with `"targetValue": 0` | `400` — `VALIDATION_ERROR` (`targetValue must be >= 1`) |
| 4 | `POST /api/v1/projects/:id/metrics` | `{ "metricTitle": "Test", "targetValue": 0, "unit": "people" }` | `400` — `VALIDATION_ERROR` (`targetValue must be >= 1`) |
| 5 | `POST /api/v1/projects` | `"budgetNPR": -500` or `"status": "ARCHIVED"` or `endDate < startDate` | `400` — `VALIDATION_ERROR` |
| 6 | `POST /api/v1/programs` | Missing `Authorization` header | `401` — `UNAUTHORIZED` |
| 7 | `POST /api/v1/projects` | Valid token for **`HR_STAFF`** (`{{hrToken}}`) | `403` — `FORBIDDEN` |
| 8 | `DELETE /api/v1/programs/:id` | Valid token for **`PROGRAM_EDITOR`** (`{{editorToken}}`) | `403` — `FORBIDDEN` |
| 9 | `DELETE /api/v1/projects/:id` | Valid token for **`PROGRAM_EDITOR`** (`{{editorToken}}`) | `403` — `FORBIDDEN` |
| 10 | `DELETE /api/v1/projects/:projectId/metrics/:metricId` | Valid token for **`PROGRAM_EDITOR`** (`{{editorToken}}`) | `403` — `FORBIDDEN` |
| 11 | `GET /api/v1/programs/unknown-program-slug` | Non-existent program slug | `404` — `PROGRAM_NOT_FOUND` |
| 12 | `GET /api/v1/projects/unknown-project-slug` | Non-existent project slug | `404` — `PROJECT_NOT_FOUND` |
| 13 | `DELETE /api/v1/programs/00000000-0000-4000-8000-000000000000` | Unknown program UUID (as `SUPER_ADMIN`) | `404` — `PROGRAM_NOT_FOUND` |
| 14 | `PATCH /api/v1/projects/00000000-0000-4000-8000-000000000000/metrics/00000000-0000-4000-8000-000000000001` | Unknown project/metric UUID (as `SUPER_ADMIN`) | `404` — `METRIC_NOT_FOUND` |
