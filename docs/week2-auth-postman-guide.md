# Week 2 — Authentication & RBAC Postman Testing Guide

**Module:** `backend/src/modules/auth/`  
**Base URL:** `http://localhost:5000/api/v1/auth`  
**Standard Envelope:** `{ "success": boolean, "data": T | null, "error": { "code": string, "message": string, "details"?: object } | null }`

---

## Prerequisites & Seeded Dev Accounts

Ensure PostgreSQL is running, migrations are applied, and the database is seeded from `backend/`:

```bash
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
npm run dev
```

Seeded local development accounts (default password: `FayaDev@2026!`):

| Role | Email | Password |
| :--- | :--- | :--- |
| `SUPER_ADMIN` | `admin@fayanepal.org` | `FayaDev@2026!` |
| `PROGRAM_EDITOR` | `editor@fayanepal.org` | `FayaDev@2026!` |
| `HR_STAFF` | `hr@fayanepal.org` | `FayaDev@2026!` |

### Postman Cookie Settings
- Ensure **Cookie Jar** is enabled in Postman (default behavior in Postman Desktop; avoid disabling cookies in Request Settings).
- `POST /login` and `POST /refresh` set an `HttpOnly`, `SameSite=Strict` cookie named `refreshToken` scoped to `Path=/api/v1/auth` with a 7-day expiry (`Max-Age=604800`).
- In **Postman Collection / Environment variables**, store `accessToken` from `POST /login` (`data.accessToken`) and pass it as `Authorization: Bearer {{accessToken}}` on protected routes.

---

## 1. Postman Request Specifications

### 1.1 `POST /api/v1/auth/login`
Authenticates a staff user, sets the `refreshToken` `HttpOnly` cookie, and returns a 15-minute `accessToken` plus sanitized `user` profile.

- **Method & URL:** `POST http://localhost:5000/api/v1/auth/login`
- **Headers:**
  - `Content-Type: application/json`
- **Body (`raw` JSON):**
  ```json
  {
    "email": "admin@fayanepal.org",
    "password": "FayaDev@2026!"
  }
  ```
- **Expected Response (`200 OK`):**
  - **Response Cookie:** `refreshToken=<jwt>; Path=/api/v1/auth; HttpOnly; SameSite=Strict`
  - **Response Body:**
    ```json
    {
      "success": true,
      "data": {
        "accessToken": "<15m_jwt_access_token>",
        "user": {
          "id": "<uuid>",
          "email": "admin@fayanepal.org",
          "fullName": "Anmol Poudel (Super Admin)",
          "role": "SUPER_ADMIN",
          "isActive": true,
          "createdAt": "2026-12-07T13:30:00.000Z"
        }
      },
      "error": null
    }
    ```
  *(Verify `passwordHash` is **never** present in `data.user`.)*

---

### 1.2 `POST /api/v1/auth/refresh`
Reads the `refreshToken` cookie (or optional JSON body fallback `{ "refreshToken": "..." }`), verifies the user is still active in PostgreSQL, rotates the cookie, and returns a fresh 15-minute `accessToken`.

- **Method & URL:** `POST http://localhost:5000/api/v1/auth/refresh`
- **Headers:**
  - `Content-Type: application/json`
- **Cookies / Body:**
  - **Primary (Cookie Jar):** Postman automatically sends `Cookie: refreshToken=<jwt>` when hitting `/api/v1/auth/refresh`.
  - **Fallback (if testing without cookie jar):**
    ```json
    {
      "refreshToken": "<7d_jwt_refresh_token>"
    }
    ```
- **Expected Response (`200 OK`):**
  - **Response Cookie:** Rotated `refreshToken=<new_jwt>; Path=/api/v1/auth; HttpOnly; SameSite=Strict`
  - **Response Body:**
    ```json
    {
      "success": true,
      "data": {
        "accessToken": "<new_15m_jwt_access_token>"
      },
      "error": null
    }
    ```

---

### 1.3 `GET /api/v1/auth/me`
Returns the authenticated user's profile from PostgreSQL.

- **Method & URL:** `GET http://localhost:5000/api/v1/auth/me`
- **Headers:**
  - `Authorization: Bearer {{accessToken}}`
- **Body:** None
- **Expected Response (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "id": "<uuid>",
      "email": "admin@fayanepal.org",
      "fullName": "Anmol Poudel (Super Admin)",
      "role": "SUPER_ADMIN",
      "isActive": true,
      "createdAt": "2026-12-07T13:30:00.000Z"
    },
    "error": null
  }
  ```

---

### 1.4 `POST /api/v1/auth/users` (`SUPER_ADMIN` Only)
Creates a new staff/editor/HR account with Argon2id password hashing.

- **Method & URL:** `POST http://localhost:5000/api/v1/auth/users`
- **Headers:**
  - `Authorization: Bearer {{superAdminAccessToken}}`
  - `Content-Type: application/json`
- **Body (`raw` JSON):**
  ```json
  {
    "fullName": "Sita Chaudhary",
    "email": "sita.editor@fayanepal.org",
    "password": "FayaStaff@2026!",
    "role": "PROGRAM_EDITOR",
    "isActive": true
  }
  ```
- **Expected Response (`201 Created`):**
  ```json
  {
    "success": true,
    "data": {
      "user": {
        "id": "<uuid>",
        "email": "sita.editor@fayanepal.org",
        "fullName": "Sita Chaudhary",
        "role": "PROGRAM_EDITOR",
        "isActive": true,
        "createdAt": "2026-12-07T13:35:00.000Z"
      }
    },
    "error": null
  }
  ```

---

### 1.5 `POST /api/v1/auth/logout`
Clears the `refreshToken` `HttpOnly` cookie and ends the refresh session.

- **Method & URL:** `POST http://localhost:5000/api/v1/auth/logout`
- **Headers:** None required (sends `refreshToken` cookie automatically if present)
- **Body:** None
- **Expected Response (`200 OK`):**
  - **Response Cookie:** `refreshToken=; Path=/api/v1/auth; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Strict`
  - **Response Body:**
    ```json
    {
      "success": true,
      "data": {
        "message": "Logged out successfully."
      },
      "error": null
    }
    ```

---

## 2. Negative & Role-Blocking Test Checklist

Run every case below in Postman to confirm strict validation, authentication, and RBAC enforcement:

### A. Zod Request Validation (`400 Bad Request`)
| # | Endpoint | Invalid Payload | Expected Status & Error Code |
| :--- | :--- | :--- | :--- |
| 1 | `POST /login` | `{ "email": "not-an-email", "password": "" }` | `400` — `VALIDATION_ERROR` with `error.details.email` and `error.details.password` |
| 2 | `POST /login` | `{}` (empty body) | `400` — `VALIDATION_ERROR` listing missing `email` and `password` |
| 3 | `POST /users` | `{ "fullName": "A", "email": "bad", "password": "short" }` (as `SUPER_ADMIN`) | `400` — `VALIDATION_ERROR` (`fullName` < 2 chars, invalid `email`, `password` < 8 chars & missing number/special char) |
| 4 | `POST /users` | `{ "fullName": "Valid Name", "email": "test@fayanepal.org", "password": "onlyletters" }` | `400` — `VALIDATION_ERROR` (`password` missing number or special character) |
| 5 | `POST /users` | `{ "fullName": "Valid Name", "email": "test@fayanepal.org", "password": "Password1!", "role": "GUEST" }` | `400` — `VALIDATION_ERROR` (invalid enum value for `role`) |

### B. Authentication & Token Guards (`401 Unauthorized`)
| # | Endpoint | Condition | Expected Status & Error Code |
| :--- | :--- | :--- | :--- |
| 6 | `POST /login` | Wrong password or unknown email (`wrong@fayanepal.org`) | `401` — `INVALID_CREDENTIALS` |
| 7 | `GET /me` | Missing `Authorization` header | `401` — `UNAUTHORIZED` |
| 8 | `GET /me` | Malformed header (`Authorization: Token abc`) or invalid/tampered JWT | `401` — `UNAUTHORIZED` / `INVALID_TOKEN` |
| 9 | `GET /me` | Expired 15-minute access token | `401` — `INVALID_TOKEN` |
| 10 | `POST /refresh` | No `refreshToken` cookie (e.g. right after `POST /logout`) and no body token | `401` — `MISSING_REFRESH_TOKEN` |
| 11 | `POST /refresh` | Tampered, malformed, or expired `refreshToken` cookie | `401` — `INVALID_REFRESH_TOKEN` (also clears cookie) |
| 12 | `POST /users` | Missing/invalid `Authorization: Bearer` token | `401` — `UNAUTHORIZED` / `INVALID_TOKEN` |

### C. Role-Based Access Control & Account Status (`403 Forbidden` / `409 Conflict`)
| # | Endpoint | Condition | Expected Status & Error Code |
| :--- | :--- | :--- | :--- |
| 13 | `POST /users` | Logged in as **`PROGRAM_EDITOR`** (`editor@fayanepal.org`) | `403` — `FORBIDDEN` (`You do not have permission to perform this action.`) |
| 14 | `POST /users` | Logged in as **`HR_STAFF`** (`hr@fayanepal.org`) | `403` — `FORBIDDEN` (`You do not have permission to perform this action.`) |
| 15 | `POST /login` | User created with `"isActive": false` attempts login with valid password | `403` — `ACCOUNT_DISABLED` |
| 16 | `POST /users` | `SUPER_ADMIN` creates user with already existing email (`admin@fayanepal.org`) | `409` — `EMAIL_ALREADY_EXISTS` |
