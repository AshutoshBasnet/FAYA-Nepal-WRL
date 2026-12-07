# Week 2 Security, Authentication & RBAC Integration Notes

**Prepared by:** Anmol Poudel (Backend & System Architecture Lead)  
**For:** Ashutosh Basnet (API / Full-Stack) & Parjun (Frontend - Next.js)  
**Branch:** `anmol`  
**Scope:** Core security utilities, dual-token JWT lifecycle, `HttpOnly` cookie rotation, CORS setup, and RBAC middlewares inside `backend/`.

---

## 1. Password Hashing (`backend/src/utils/password.util.ts`)

- **Algorithm:** `argon2id` (`argon2.argon2id`) configured with `memoryCost: 65536` (64 MiB), `timeCost: 3`, and `parallelism: 1`.
- **`hashPassword(plainPassword)`:** Validates non-empty string input and generates salted PHC-format hashes for storage in `User.passwordHash`.
- **`verifyPassword(passwordHash, plainPassword)`:** Wraps `argon2.verify` in safe guards and error handling so empty inputs or malformed/corrupted hashes return `false` cleanly instead of throwing unhandled exceptions.

---

## 2. Dual-Token JWT Architecture (`backend/src/utils/jwt.util.ts`)

Authentication uses two distinct signing secrets and lifetimes defined in `backend/.env`:

| Token | Secret Env Var | Default Expiry | Transport | Claims |
| :--- | :--- | :--- | :--- | :--- |
| **Access Token** | `JWT_ACCESS_SECRET` | `15m` (`JWT_ACCESS_EXPIRES_IN`) | `Authorization: Bearer <token>` | `userId`, `email`, `role`, `sub`, `iat`, `exp` |
| **Refresh Token** | `JWT_REFRESH_SECRET` | `7d` (`JWT_REFRESH_EXPIRES_IN`) | `HttpOnly` cookie (`refreshToken`) | `userId`, `email`, `role`, `sub`, `tokenType: 'refresh'`, `iat`, `exp` |

### Token Misuse & Error Guards
- **Missing secrets fail fast:** Both `sign*` and `verify*` throw a server configuration error (resulting in `500`, not `401`) if `JWT_ACCESS_SECRET` or `JWT_REFRESH_SECRET` is missing.
- **Cross-token protection:** `verifyAccessToken` rejects tokens carrying `tokenType: 'refresh'`, and `verifyRefreshToken` requires `tokenType === 'refresh'`.
- **Typed `JwtVerificationError`:** Invalid, missing, expired, or wrong-type tokens throw `JwtVerificationError` with deterministic codes (`MISSING_TOKEN`, `TOKEN_EXPIRED`, `INVALID_TOKEN`, `TOKEN_TYPE_MISMATCH`).

---

## 3. Refresh Token Cookie Rotation (`backend/src/utils/cookie.util.ts`)

- **`setRefreshTokenCookie(res, refreshToken)`** stores the refresh JWT in a `refreshToken` cookie with:
  - `httpOnly: true` (inaccessible to browser JavaScript / XSS protection)
  - `sameSite: 'strict'` (CSRF protection on cross-site requests)
  - `secure: process.env.NODE_ENV === 'production'` (HTTPS-only in production, HTTP allowed on local dev)
  - `path: '/api/v1/auth'` (cookie is only sent to auth endpoints such as `/refresh` and `/logout`, reducing exposure on general API calls)
  - `maxAge: 7 * 24 * 60 * 60 * 1000` (7 days)
  - `domain`: Host-only on `localhost` (omitted when `COOKIE_DOMAIN` is unset or `'localhost'` so browsers share cookies reliably across `localhost:3000` and `localhost:5000`); applied automatically for non-localhost production domains (e.g., `.fayanepal.org`).
- **`clearRefreshTokenCookie(res)`** clears `refreshToken` with matching `httpOnly`, `sameSite`, `secure`, `path`, and `domain` options.
- **Rotation flow (for Week 3 Auth Controller):** On `POST /api/v1/auth/refresh`, verify the incoming `req.cookies.refreshToken` via `verifyRefreshToken`, verify the user is still active in PostgreSQL, issue a fresh access token + rotated refresh token, and call `setRefreshTokenCookie(res, newRefreshToken)`.

---

## 4. Authentication & RBAC Middlewares (`backend/src/middlewares/auth.middleware.ts`)

Express `Request` is augmented globally in `backend/src/types/express.d.ts` with `user?: JwtUserPayload`.

- **`authenticate` (alias `requireAuth`):**
  - Parses `Authorization: Bearer <token>`.
  - Verifies the access token via `verifyAccessToken` and sets `req.user`.
  - Returns HTTP `401` with the standardized `ApiResponse` envelope (`{ success: false, data: null, error: { code, message } }`) when missing, malformed, expired, or invalid.
- **`requireRole(...allowedRoles)`:**
  - Verifies `req.user` exists (`401` otherwise) and checks whether `req.user.role` matches one of the allowed roles (`SUPER_ADMIN`, `PROGRAM_EDITOR`, `HR_STAFF`).
  - Returns HTTP `403 FORBIDDEN` when the user lacks permission.

### Example Route Usage (Week 3+)

```ts
import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.middleware';

const router = Router();

// Public read endpoint
router.get('/', listProjects);

// Protected CMS endpoints
router.post(
  '/',
  authenticate,
  requireRole('SUPER_ADMIN', 'PROGRAM_EDITOR'),
  createProject
);

router.patch(
  '/vacancies/:id/applications/:appId',
  authenticate,
  requireRole('SUPER_ADMIN', 'HR_STAFF'),
  updateApplicationStatus
);
```

---

## 5. CORS & Cookie Notes for Ashutosh & Parjun

In `backend/src/app.ts`, `cookieParser()` is registered alongside:

```ts
cors({
  origin: process.env.CLIENT_ORIGIN || 'http://localhost:3000',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
})
```

- **Local Development (`localhost:3000` <-> `localhost:5000`):** Browsers scope cookies by host and scheme rather than port, so requests between Next.js (`http://localhost:3000`) and Express (`http://localhost:5000`) are treated as **same-site** and preserve `SameSite=Strict` + `HttpOnly` cookies.
- **Frontend Requirements (Parjun - Next.js):**
  1. Always enable credentials on auth requests (`/api/v1/auth/login`, `/api/v1/auth/refresh`, `/api/v1/auth/logout`):
     - `fetch(url, { method: 'POST', credentials: 'include', ... })`
     - or Axios: `axios.create({ baseURL: process.env.NEXT_PUBLIC_API_URL, withCredentials: true })`
  2. Keep the short-lived `accessToken` in React/client memory (not `localStorage`) and attach it via `Authorization: Bearer <accessToken>`.
  3. On `401` (`TOKEN_EXPIRED`), call `POST /api/v1/auth/refresh` with `credentials: 'include'` to obtain a fresh access token transparently.
- **API Alignment (Ashutosh):** All `401` and `403` middleware rejections emit the exact `{ success: false, data: null, error: { code, message } }` JSON envelope expected by `docs/FAYA_Week1.postman_collection.json`.
