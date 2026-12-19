# Week 3 — Programs, Projects & Impact Metrics Database Notes

**Prepared by:** Anmol Poudel (Backend & System Architecture Lead)  
**For:** Ashutosh Basnet (API Controllers / Full-Stack) & Parjun (Frontend - Next.js)  
**Branch:** `anmol`  
**Scope:** Relational index tuning, atomic `prisma.$transaction` project/metric mutations, safe impact metric aggregations, and controller integration guide.

---

## 1. Schema Indexes & Query Profiling (`backend/prisma/schema.prisma`)

The Week 3 index pass ensures every primary lookup, filter, and relational join across `Program`, `Project`, and `ImpactMetric` uses an index scan rather than sequential table scans:

| Model | Index Definition | Query Pattern Served |
| :--- | :--- | :--- |
| **`Program`** | `@@index([slug])` (plus `@unique`) | Public program detail & analytics lookups (`GET /api/v1/programs/:slug`) |
| **`Program`** | `@@index([isActive, displayOrder])` | Ordered active program listing (`getAllProgramsWithProjectCounts`) |
| **`Project`** | `@@index([slug])` (plus `@unique`) | Public project detail lookups (`GET /api/v1/projects/:slug`) |
| **`Project`** | `@@index([programId])` | Parent-child joins from `Program` -> `Project` and `_count.projects` |
| **`Project`** | `@@index([status, targetDistrict])` | Combined filter queries on the Projects directory (e.g. `ACTIVE` projects in `Kailali`) |
| **`Project`** | `@@index([status, startDate])` | Sorted active/completed project feeds |
| **`ImpactMetric`** | `@@index([projectId])` | Fetching nested `ImpactMetric` rows per project & cascading deletes |

### Selective Projections
- `getAllProgramsWithProjectCounts()` intentionally omits `Program.description` (a `TEXT` column) and uses Prisma's `_count: { select: { projects: true } }` so directory listing queries stay lightweight.
- `getProgramImpactSummary(slug)` selects only analytics-relevant columns on `Project` and `ImpactMetric` instead of pulling full HTML/Markdown project descriptions.

---

## 2. Transactional Project & Metric Flow (`backend/src/modules/projects/project.transaction.ts`)

Both `createProjectWithMetrics` and `updateProjectWithMetrics` execute inside `prisma.$transaction(async (tx) => { ... })` so a `Project` and its child `ImpactMetric` records either commit together or roll back cleanly on failure:

1. **Pre-transaction validation:** Validates all metric entries, optional numeric/date fields, and date ranges (`endDate >= startDate`) before opening a database transaction.
2. **Create (`createProjectWithMetrics`):**
   - Verifies the parent `Program` (`programId`) exists (`404 PROGRAM_NOT_FOUND` if missing).
   - Inserts the `Project` and nested `impactMetrics` atomically.
   - Maps Prisma `P2002` (duplicate `slug`) to `409 DUPLICATE_PROJECT_SLUG` and `P2003` to `400 INVALID_PROGRAM_REFERENCE`.
3. **Update (`updateProjectWithMetrics`):**
   - Verifies the target `Project` exists (`404 PROJECT_NOT_FOUND`) and validates `programId` if reassigned.
   - Updates scalar `Project` fields.
   - Synchronizes nested `ImpactMetric` rows safely:
     - Verifies any incoming metric `id` actually belongs to the target `projectId` (`400 INVALID_METRIC_ID` if mismatched, preventing cross-project tampering).
     - When `replaceMetrics` is `true` (default): deletes omitted metrics, updates existing matched `id`s, and creates new metrics in one atomic transaction.
     - When `replaceMetrics` is `false`: upserts/creates provided metrics without deleting unspecified metrics.

---

## 3. Zero-Target & Optional-Field Safety Guards

- **Zero-target prevention (`targetValue >= 1`):** `validateImpactMetricsInput` rejects any metric with `targetValue < 1` or non-finite values (`400 INVALID_METRIC_TARGET`), preventing divide-by-zero corruption at write time.
- **Non-negative achieved values (`achievedValue >= 0`):** Defaults omitted `achievedValue` to `0` and rejects negative or non-finite values (`400 INVALID_METRIC_ACHIEVED`).
- **Divide-by-zero & empty-array analytics guard:** `calculateSafeCompletionPercentage(achievedValue, targetValue)` always returns `0` (never `NaN` or `Infinity`) when `targetValue <= 0`, `achievedValue <= 0`, or when a project/program has `0` metrics.
- **Optional-field normalization:**
  - `budgetNPR`: `null`, `undefined`, or `""` are handled cleanly as nullable `Decimal(14, 2)` without failing numeric coercion; negative values are rejected (`400 INVALID_NUMERIC_FIELD`).
  - `startDate` / `endDate`: ISO strings or `Date` instances are parsed and validated (`400 INVALID_DATE_FIELD` / `400 INVALID_DATE_RANGE`).
  - `summary` & `coverImageUrl`: Empty or whitespace-only strings are normalized to `null`.

---

## 4. Controller Integration Guide (for Ashutosh)

All functions throw `AppError` for operational HTTP errors (`400`, `404`, `409`), so Express controllers can simply forward errors via `next(error)` to the global error handler in `backend/src/app.ts`.

### 4.1 Projects Controller (`createProjectWithMetrics` & `updateProjectWithMetrics`)

```ts
import { NextFunction, Request, Response } from 'express';
import { ApiResponse } from '../../types/api.types';
import {
  createProjectWithMetrics,
  updateProjectWithMetrics,
} from './project.transaction';

// POST /api/v1/projects (authenticate + requireRole('SUPER_ADMIN', 'PROGRAM_EDITOR'))
export async function createProjectHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const project = await createProjectWithMetrics(req.body);

    const response: ApiResponse<typeof project> = {
      success: true,
      data: project,
      error: null,
    };

    res.status(201).json(response);
  } catch (error) {
    next(error);
  }
}

// PUT / PATCH /api/v1/projects/:id (authenticate + requireRole('SUPER_ADMIN', 'PROGRAM_EDITOR'))
export async function updateProjectHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const project = await updateProjectWithMetrics(req.params.id, req.body);

    const response: ApiResponse<typeof project> = {
      success: true,
      data: project,
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}
```

### 4.2 Programs Controller (`getAllProgramsWithProjectCounts` & `getProgramImpactSummary`)

```ts
import { NextFunction, Request, Response } from 'express';
import { ApiResponse } from '../../types/api.types';
import {
  getAllProgramsWithProjectCounts,
  getProgramImpactSummary,
} from './program.analytics';

// GET /api/v1/programs
export async function listProgramsHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const onlyActive = req.query.active === 'true';
    const programs = await getAllProgramsWithProjectCounts({ onlyActive });

    const response: ApiResponse<typeof programs> = {
      success: true,
      data: programs,
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}

// GET /api/v1/programs/:slug/impact
export async function getProgramImpactHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const summary = await getProgramImpactSummary(req.params.slug);

    const response: ApiResponse<typeof summary> = {
      success: true,
      data: summary,
      error: null,
    };

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
}
```
