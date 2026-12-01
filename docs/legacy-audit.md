# Legacy Site Audit — FAYA Nepal (`https://fayanepal.org/`)

**Prepared by:** Ashutosh  
**Scope:** Pre-redesign functional, content, UX, and technical review of the existing FAYA Nepal website (`https://fayanepal.org/`).

---

## Summary

The current FAYA Nepal website contains valuable institutional history and program data, but its presentation, content hygiene, document management, and form security have degraded over time. Without restructuring, migrating raw data as-is would carry over broken UX patterns, outdated calls to action, and credibility issues.

---

## 1. Project Feed Clutter & Misleading CTAs

- **Completed/older projects mixed into the main feed:** Dozens of completed and historical projects appear alongside active initiatives without clear status separation (`ACTIVE`, `COMPLETED`, `PHASED_OUT`) or archival filtering.
- **Misleading "100% complete" progress bars:** Finished projects still display full progress bars in the primary feed, creating visual noise and making it hard for donors and visitors to identify currently active work.
- **Inappropriate "Donate" buttons on closed projects:** Completed projects retain active **Donate** buttons, which misleads supporters and undermines transparency.

**Redesign Action:** Separate active vs. completed/phased-out projects by status, surface active initiatives prominently, archive historical projects cleanly, and disable/hide donation CTAs on completed initiatives.

---

## 2. Typos, Spelling Errors & Text Glitches

Multiple spelling and copywriting errors are visible across public-facing pages and project titles/labels, hurting organizational credibility:

- `'Volluntering'` (instead of *Volunteering*)
- `'ethic minorities'` (instead of *ethnic minorities*)
- `'Teransitional Recovacy'` (instead of *Transitional Recovery*)
- `'Improving Helath Seeking Behaviour'` (instead of *Improving Health Seeking Behaviour*)

**Redesign Action:** Run a full editorial proofreading pass on all program, project, and static page copy before database seeding and CMS migration.

---

## 3. Inconsistent & Unclear File / Document Upload Handling

- **Reports, vacancies, and procurement notices:** Document handling across annual reports, financial/social audits, job vacancies, and procurement tenders is inconsistent.
- **Missing metadata & structure:** Files lack standardized categorization (e.g., category, fiscal year, file size, clear download links) and predictable storage/delivery paths, making public disclosure and HR/procurement workflows harder to navigate and maintain.

**Redesign Action:** Centralize PDFs and media under a structured Publications & Transparency Hub and Careers/Procurement module backed by strict upload validation (type/size limits) and cloud object storage (e.g., Cloudinary).

---

## 4. Generic Image Labels & Accessibility Gaps

- **Generic alt text / labels:** Hero banners and gallery assets use placeholder labels such as `'Slider Image'` instead of descriptive, context-aware alternative text.
- **Impact:** Poor screen-reader accessibility (WCAG compliance gaps) and weak SEO indexing for FAYA Nepal's field work.

**Redesign Action:** Enforce descriptive `alt` text and captions for all uploaded imagery in the CMS/admin portal.

---

## 5. Missing Visible Form Validation & Spam Protection

- **No visible client/server validation feedback:** Public forms (contact, inquiries, applications) lack clear, accessible field-level validation messages and structured error responses.
- **No visible spam protection:** Forms appear exposed to automated bot submissions without rate limiting, honeypot fields, or CAPTCHA/turnstile verification.

**Redesign Action:** Implement schema-based validation (Zod + React Hook Form on the frontend, Zod middleware on the Express API), API rate limiting, and bot/spam protection on all public submission endpoints.
