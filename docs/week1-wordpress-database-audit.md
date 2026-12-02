# Legacy WordPress MySQL Database Audit & PostgreSQL Migration Mapping

**Prepared by:** Anmol Poudel (Backend Web Development Intern)  
**Project:** FAYA Nepal Web Platform & CMS Redesign (`https://fayanepal.org/`)  
**Target Stack:** PostgreSQL + Prisma ORM + Express.js + TypeScript  
**Related Document:** [Pre-Redesign Site & UX Audit](./legacy-audit.md)

---

## 1. Executive Summary

The legacy FAYA Nepal website operates on a monolithic WordPress (MySQL) installation. While it preserves institutional history across thematic programs, donor-funded projects, transparency publications, vacancies, and notices, the underlying WordPress schema suffers from severe relational anti-patterns: polymorphic single-table overloading (`wp_posts`), untyped Entity-Attribute-Value (EAV) bloat (`wp_postmeta`), unnormalized taxonomy sprawl (`wp_terms` / `wp_term_taxonomy`), and orphaned media attachment references.

This audit defines the diagnostic SQL methodology for inspecting the legacy MySQL dump, details the core architectural defects, and establishes an explicit schema mapping from WordPress entities into the normalized PostgreSQL data model defined in `backend/prisma/schema.prisma`.

---

## 2. Diagnostic SQL Queries for Legacy MySQL Inspection

The following read-only diagnostic queries are designed to profile a legacy WordPress MySQL backup (`wp_*` prefix) prior to ETL extraction and data sanitization.

### 2.1 Inspecting `wp_posts` (Content Overload, Revisions & Orphans)

```sql
-- 1. Inventory all post types and statuses to quantify table overload and stale drafts/revisions
SELECT
  post_type,
  post_status,
  COUNT(*) AS record_count,
  MIN(post_date) AS earliest_record,
  MAX(post_modified) AS latest_modified
FROM wp_posts
GROUP BY post_type, post_status
ORDER BY record_count DESC;

-- 2. Identify duplicate slugs or empty titles across publishable content
SELECT
  post_name AS slug,
  post_type,
  COUNT(*) AS duplicate_count
FROM wp_posts
WHERE post_status IN ('publish', 'draft', 'future', 'private')
GROUP BY post_name, post_type
HAVING COUNT(*) > 1
ORDER BY duplicate_count DESC;

-- 3. Detect orphaned media attachments whose parent post no longer exists
SELECT
  att.ID AS attachment_id,
  att.post_title,
  att.post_mime_type,
  att.post_parent,
  att.guid
FROM wp_posts att
LEFT JOIN wp_posts parent ON att.post_parent = parent.ID
WHERE att.post_type = 'attachment'
  AND (att.post_parent = 0 OR parent.ID IS NULL);

-- 4. Find attachments not referenced as featured thumbnails or inside post content
SELECT
  att.ID AS attachment_id,
  att.post_title,
  att.post_mime_type,
  att.guid
FROM wp_posts att
WHERE att.post_type = 'attachment'
  AND NOT EXISTS (
    SELECT 1
    FROM wp_postmeta pm
    WHERE pm.meta_key = '_thumbnail_id'
      AND pm.meta_value = CAST(att.ID AS CHAR)
  )
  AND NOT EXISTS (
    SELECT 1
    FROM wp_posts p
    WHERE p.ID <> att.ID
      AND p.post_content LIKE CONCAT('%', SUBSTRING_INDEX(att.guid, '/', -1), '%')
  );
```

### 2.2 Inspecting `wp_postmeta` (EAV Bloat, Serialized Data & Broken Foreign Links)

```sql
-- 1. Profile meta_key proliferation, bloat, and serialized PHP payloads
SELECT
  meta_key,
  COUNT(*) AS total_rows,
  COUNT(DISTINCT post_id) AS distinct_posts,
  SUM(CASE WHEN meta_value LIKE 'a:%:{%' THEN 1 ELSE 0 END) AS serialized_php_rows,
  SUM(CASE WHEN meta_value IS NULL OR TRIM(meta_value) = '' THEN 1 ELSE 0 END) AS empty_value_rows
FROM wp_postmeta
GROUP BY meta_key
ORDER BY total_rows DESC
LIMIT 100;

-- 2. Detect orphaned wp_postmeta rows referencing non-existent wp_posts records
SELECT
  COUNT(*) AS orphaned_meta_rows
FROM wp_postmeta pm
LEFT JOIN wp_posts p ON pm.post_id = p.ID
WHERE p.ID IS NULL;

-- 3. Inspect internal WordPress/editor noise keys vs. genuine domain fields
SELECT
  CASE
    WHEN meta_key LIKE '\_%' THEN 'Internal / Plugin Meta (_*)'
    ELSE 'Domain / Custom Field'
  END AS key_classification,
  COUNT(*) AS row_count,
  COUNT(DISTINCT meta_key) AS unique_keys
FROM wp_postmeta
GROUP BY key_classification;

-- 4. Identify malformed numeric/budget/date strings stored in EAV values
SELECT
  pm.post_id,
  p.post_title,
  pm.meta_key,
  pm.meta_value
FROM wp_postmeta pm
INNER JOIN wp_posts p ON p.ID = pm.post_id
WHERE pm.meta_key REGEXP 'budget|amount|target|achieved|deadline|year'
  AND pm.meta_value IS NOT NULL
  AND pm.meta_value <> ''
ORDER BY pm.meta_key, pm.post_id;
```

### 2.3 Inspecting `wp_terms`, `wp_term_taxonomy` & `wp_term_relationships` (Taxonomy Sprawl)

```sql
-- 1. Audit taxonomy distribution and unused terms (count = 0)
SELECT
  tt.taxonomy,
  COUNT(*) AS term_count,
  SUM(CASE WHEN tt.count = 0 THEN 1 ELSE 0 END) AS unused_terms
FROM wp_term_taxonomy tt
GROUP BY tt.taxonomy
ORDER BY term_count DESC;

-- 2. Identify near-duplicate or inconsistent category/tag names across taxonomies
SELECT
  LOWER(TRIM(t.name)) AS normalized_name,
  COUNT(*) AS occurrences,
  GROUP_CONCAT(CONCAT(tt.taxonomy, ':', t.slug) SEPARATOR ' | ') AS taxonomy_slugs
FROM wp_terms t
INNER JOIN wp_term_taxonomy tt ON t.term_id = tt.term_id
GROUP BY LOWER(TRIM(t.name))
HAVING COUNT(*) > 1
ORDER BY occurrences DESC;

-- 3. Detect orphaned term relationships pointing to missing posts or missing term_taxonomy rows
SELECT
  tr.object_id,
  tr.term_taxonomy_id
FROM wp_term_relationships tr
LEFT JOIN wp_posts p ON tr.object_id = p.ID
LEFT JOIN wp_term_taxonomy tt ON tr.term_taxonomy_id = tt.term_taxonomy_id
WHERE p.ID IS NULL OR tt.term_taxonomy_id IS NULL;

-- 4. Trace how posts, projects, and documents are tagged across legacy taxonomies
SELECT
  p.post_type,
  tt.taxonomy,
  t.name AS term_name,
  t.slug AS term_slug,
  COUNT(*) AS linked_records
FROM wp_posts p
INNER JOIN wp_term_relationships tr ON p.ID = tr.object_id
INNER JOIN wp_term_taxonomy tt ON tr.term_taxonomy_id = tt.term_taxonomy_id
INNER JOIN wp_terms t ON tt.term_id = t.term_id
WHERE p.post_status = 'publish'
GROUP BY p.post_type, tt.taxonomy, t.name, t.slug
ORDER BY p.post_type, linked_records DESC;
```

---

## 3. Core Architectural Issues Identified

### 3.1 Single-Table Overload (`wp_posts`)
WordPress stores heterogeneous domain entities inside a single `wp_posts` table differentiated only by the string column `post_type` (`post`, `page`, `attachment`, `revision`, `nav_menu_item`, `wpcf7_contact_form`, custom post types for projects/vacancies/reports).
- **Consequences:**
  - Impossible to enforce column-level `NOT NULL` constraints or domain-specific types (e.g., `budgetNPR` for projects, `deadline` for vacancies, `fiscalYear` for publications).
  - No database-level foreign key constraints between a `Program` and its `Project`s, or between a `Project` and its `ImpactMetric`s.
  - Revision history (`post_type = 'revision'`), auto-drafts, and theme artifacts bloat primary index scans on `wp_posts`.
  - As observed in the [Pre-Redesign Site Audit](./legacy-audit.md), completed and historical projects are intermingled with active initiatives in unified feeds without structured `ProjectStatus` filtering.

### 3.2 Entity-Attribute-Value (EAV) Bloat (`wp_postmeta`)
Custom fields (donor names, budgets, target districts, impact figures, publication years, application deadlines) are stored in `wp_postmeta` as untyped `(post_id, meta_key, meta_value)` triples where `meta_value` is `LONGTEXT`.
- **Consequences:**
  - **No type safety:** Monetary figures (`budgetNPR`) and metric numbers (`targetValue`, `achievedValue`) are stored as arbitrary text (often mixed with commas, `"NPR"`, or typos), blocking SQL `SUM()` / `DECIMAL` arithmetic.
  - **Join explosion:** Filtering projects by donor, status, and district requires multiple self-joins against `wp_postmeta`, degrading query plans as rows grow.
  - **Serialized PHP lock-in:** Complex widgets and repeatable metrics (such as project impact indicators) are stored in PHP-serialized strings (`a:3:{...}`), preventing SQL indexing and breaking cleanly across non-PHP runtimes.
  - **Internal editor noise:** Keys like `_edit_lock`, `_edit_last`, `_wp_old_slug`, and page-builder layout JSON inflate table size without serving application logic.

### 3.3 Unnormalized Taxonomy Sprawl (`wp_terms` Ecosystem)
The 3-table taxonomy hierarchy (`wp_terms` -> `wp_term_taxonomy` -> `wp_term_relationships`) mixes thematic programs, document categories, project statuses, and news tags in one polymorphic structure.
- **Consequences:**
  - Core institutional groupings (thematic **Programs** such as Health, Education, Livelihoods, DRR/Climate) cannot carry rich attributes (`slug`, `description`, `coverImage`, `isActive`) without attaching additional `wp_termmeta`.
  - Document classification (`Annual Report`, `Financial Audit`, `Social Audit`, `Policy Brief`, etc.) suffers from inconsistent spelling and ad-hoc categories rather than a strict `PublicationCategory` enum.
  - Unused terms (`count = 0`) and duplicate slugs clutter admin dropdowns and public filters.

### 3.4 Orphaned Media Attachment Links & Unstructured Submissions
Media assets (`wp_posts` where `post_type = 'attachment'`) rely on fragile `post_parent` pointers (which default to `0` on direct uploads and are not guarded by foreign keys) plus `_wp_attachment_metadata` serialized arrays.
- **Consequences:**
  - Deleting or migrating a post leaves orphaned media entries and dangling `guid` URLs pointing to local `wp-content/uploads/YYYY/MM/` paths.
  - Publications and tenders lack standardized `fileSizeBytes`, `fiscalYear`, `category`, and verified `fileUrl` metadata, matching the document handling gaps identified in [`docs/legacy-audit.md`](./legacy-audit.md).
  - Generic image labels (`"Slider Image"`) and missing alt/caption metadata reduce accessibility and SEO.
  - Public contact inquiries and job applications handled via form plugins lack relational status tracking (`ApplicationStatus`, `isResolved`) and structured validation.

---

## 4. Legacy WordPress to PostgreSQL Migration Mapping

Every legacy WordPress source structure translates into a strongly typed, indexed PostgreSQL model managed via Prisma (`backend/prisma/schema.prisma`).

| Legacy WordPress Source (`wp_*`) | Legacy Fields / Meta Keys | Target PostgreSQL Model | Key Normalized Columns & Enums | Transformation & Hygiene Rules |
| :--- | :--- | :--- | :--- | :--- |
| `wp_users` + `wp_usermeta` (`wp_capabilities`) | `ID`, `user_login`, `user_email`, `user_pass`, `display_name`, `meta_value` | **`User`** | `id` (UUID), `name`, `email` (`@unique`), `passwordHash`, `role` (`Role`: `SUPER_ADMIN`, `PROGRAM_EDITOR`, `HR_STAFF`), `isActive`, `createdAt`, `updatedAt` | Replace MD5/phpass hashes with modern password hashing (`bcrypt`/`argon2`); force password reset on migration; map WordPress roles to strict 3-role RBAC enum. |
| `wp_terms` + `wp_term_taxonomy` (`taxonomy = 'program'` / thematic categories) + `wp_termmeta` | `term_id`, `name`, `slug`, `description`, `parent` | **`Program`** | `id` (UUID), `title`, `slug` (`@unique`), `summary`, `description`, `iconUrl`, `coverImageUrl`, `displayOrder`, `isActive`, `createdAt`, `updatedAt` | Deduplicate near-identical term names; enforce unique URL-safe slugs; promote thematic categories into first-class `Program` entities. |
| `wp_posts` (`post_type = 'project'` / `'post'`) + `wp_postmeta` | `post_title`, `post_name`, `post_content`, `post_date`, meta (`donor`, `budget`, `district`, `status`, `start_date`, `end_date`) | **`Project`** | `id` (UUID), `programId` (FK -> `Program`), `title`, `slug` (`@unique`), `summary`, `description`, `donorName`, `budgetNPR` (`Decimal(14,2)`), `targetDistrict`, `status` (`ProjectStatus`: `PLANNING`, `ACTIVE`, `COMPLETED`, `ON_HOLD`), `coverImageUrl`, `startDate`, `endDate`, `createdAt`, `updatedAt` | Strip HTML/page-builder shortcodes; parse currency strings into `Decimal(14,2)`; enforce explicit `ProjectStatus` so completed projects no longer show misleading active CTAs; proofread typos noted in `legacy-audit.md`. |
| `wp_postmeta` (repeater/serialized ACF fields on projects) | `meta_key` (`impact_*`, serialized arrays), `meta_value` | **`ImpactMetric`** | `id` (UUID), `projectId` (FK -> `Project`, `onDelete: Cascade`), `metricTitle`, `targetValue` (`Decimal(14,2)`), `achievedValue` (`Decimal(14,2)`), `unit`, `createdAt`, `updatedAt` | Unpack PHP serialized arrays into atomic rows; coerce numeric values safely; cascade delete when parent `Project` is removed. |
| `wp_posts` (`attachment` / `publication` / report pages) + `wp_postmeta` | `post_title`, `post_name`, `guid`, `_wp_attached_file`, `_wp_attachment_metadata`, `fiscal_year`, `post_author` | **`Publication`** | `id` (UUID), `authorId` (FK -> `User`, `onDelete: Restrict`), `title`, `slug` (`@unique`), `description`, `category` (`PublicationCategory`: `ANNUAL_REPORT`, `FINANCIAL_AUDIT`, `SOCIAL_AUDIT`, `CASE_STUDY`, `POLICY_BRIEF`, `NEWSLETTER`), `fileUrl`, `fileSizeBytes`, `fiscalYear`, `downloadCount`, `publishedAt`, `createdAt`, `updatedAt` | Re-upload verified PDFs to cloud object storage (e.g. Cloudinary/S3); compute exact `fileSizeBytes`; map messy report categories to `PublicationCategory`; link author with `onDelete: Restrict`. |
| `wp_posts` (`post_type = 'vacancy'` / `'career'`) + `wp_postmeta` | `post_title`, `post_name`, `post_content`, meta (`job_type`, `location`, `duty_station`, `requirements`, `deadline`) | **`Vacancy`** | `id` (UUID), `title`, `slug` (`@unique`), `type`, `location`, `dutyStation`, `description`, `requirements`, `deadline`, `isActive`, `createdAt`, `updatedAt` | Separate procurement/notices (`Post` with `isNotice`) from HR openings (`Vacancy`); expire past-deadline openings (`isActive = false`) automatically. |
| Plugin form logs (CF7/WPForms/Flamingo) or email archives | `applicant_name`, `email`, `phone`, `cv_file`, `cover_letter`, `job_id` | **`Application`** | `id` (UUID), `vacancyId` (FK -> `Vacancy`, `onDelete: Cascade`), `fullName`, `email`, `phone`, `resumeUrl`, `coverLetter`, `status` (`ApplicationStatus`: `SUBMITTED`, `UNDER_REVIEW`, `SHORTLISTED`, `REJECTED`), `createdAt`, `updatedAt` | Normalize candidate submissions under relational `Vacancy` FK; validate file URLs and phone/email formats; enable HR pipeline workflow via `ApplicationStatus`. |
| `wp_posts` (`post_type = 'post'`, news/notices/alerts) + `wp_terms` | `post_title`, `post_name`, `post_content`, `post_excerpt`, `post_author`, `post_date`, `_thumbnail_id` | **`Post`** | `id` (UUID), `authorId` (FK -> `User`, `onDelete: Restrict`), `title`, `slug` (`@unique`), `excerpt`, `content`, `coverImageUrl`, `isNotice`, `isFlashAlert`, `isPublished`, `publishedAt`, `createdAt`, `updatedAt` | Convert notice/announcement categories into explicit boolean flags (`isNotice`, `isFlashAlert`); resolve `_thumbnail_id` to verified image URLs with descriptive alt text. |
| `wp_posts` / Contact Form plugin submission tables | `your-name`, `your-email`, `phone`, `your-subject`, `your-message`, `submission_date` | **`ContactInquiry`** | `id` (UUID), `fullName`, `email`, `phone`, `subject`, `message`, `isResolved`, `createdAt`, `updatedAt` | Migrate historic unresolved inquiries if retained; pair public POST endpoint with Zod validation, rate limiting, and spam protection. |

---

## 5. ETL Migration & Verification Checklist

1. **Snapshot & Cleanse Staging:** Load the production MySQL dump into an isolated staging MySQL instance and run Section 2 diagnostic queries.
2. **Editorial Proofreading Pass:** Correct legacy copy defects before seeding (e.g., `"Volluntering"` -> `"Volunteering"`, `"ethic minorities"` -> `"ethnic minorities"`, `"Teransitional Recovacy"` -> `"Transitional Recovery"`, `"Improving Helath Seeking Behaviour"` -> `"Improving Health Seeking Behaviour"`).
3. **Media Verification:** Verify HTTP `200` availability and file integrity for all PDFs and cover images prior to uploading to cloud storage; quarantine or replace broken attachments.
4. **Deterministic Idempotent Seeding:** Map legacy `wp_posts.ID` deterministically (or preserve a migration audit log) so ETL runs can be verified row-for-row against PostgreSQL counts and constraints.
5. **Post-Migration Integrity Checks:** Confirm zero orphaned foreign keys, valid `ProjectStatus` distribution, non-negative `budgetNPR` and `fileSizeBytes`, and active database indexes on slug, status, category, and foreign-key lookup columns.
