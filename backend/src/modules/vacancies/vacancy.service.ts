import { Prisma } from '@prisma/client';
import prisma from '../../config/db';
import {
  deleteFromCloudinary,
  uploadBufferToCloudinary,
} from '../../services/cloudinary.service';
import { sendApplicationAlert } from '../../services/email.service';
import { AppError } from '../../utils/AppError';
import { isValidUuid, slugify } from '../../utils/slug.util';
import {
  CreateApplicationInput,
  CreateVacancyInput,
} from './vacancy.schema';

/**
 * Lists active, non-expired public vacancies ordered by nearest deadline first.
 */
export async function listActiveVacancies() {
  const now = new Date();

  return prisma.vacancy.findMany({
    where: {
      isActive: true,
      deadline: {
        gte: now,
      },
    },
    orderBy: [{ deadline: 'asc' }, { createdAt: 'desc' }],
  });
}

/**
 * Fetches a single vacancy by slug. Throws 404 if not found.
 */
export async function getVacancyBySlug(slug: string) {
  const normalizedSlug = slug.trim();
  const vacancy = await prisma.vacancy.findUnique({
    where: { slug: normalizedSlug },
  });

  if (!vacancy) {
    throw new AppError(
      `Vacancy '${normalizedSlug}' was not found.`,
      404,
      'VACANCY_NOT_FOUND'
    );
  }

  return vacancy;
}

/**
 * Creates a new vacancy (SUPER_ADMIN / HR_STAFF).
 */
export async function createVacancy(input: CreateVacancyInput) {
  const resolvedSlug = input.slug || slugify(input.title);

  if (!resolvedSlug) {
    throw new AppError(
      'Unable to generate a valid slug from the provided title.',
      400,
      'INVALID_VACANCY_SLUG'
    );
  }

  const deadlineDate = new Date(input.deadline);
  if (Number.isNaN(deadlineDate.getTime()) || deadlineDate.getTime() <= Date.now()) {
    throw new AppError(
      'Deadline must be a valid ISO date string in the future.',
      400,
      'INVALID_DEADLINE'
    );
  }

  try {
    return await prisma.vacancy.create({
      data: {
        title: input.title,
        slug: resolvedSlug,
        type: input.type,
        location: input.location,
        dutyStation: input.dutyStation,
        description: input.description,
        requirements: input.requirements,
        deadline: deadlineDate,
        isActive: input.isActive,
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new AppError(
        'A vacancy with this slug already exists.',
        409,
        'DUPLICATE_VACANCY_SLUG',
        error.meta
      );
    }

    throw error;
  }
}

/**
 * Accepts a public job application with a PDF resume upload (max 5 MB),
 * streams the resume buffer to Cloudinary (`resourceType: 'raw'`), persists
 * the Application record in PostgreSQL, and triggers HR email alert asynchronously.
 */
export async function submitApplication(
  vacancyId: string,
  input: CreateApplicationInput,
  resumeFile?: Express.Multer.File
) {
  if (!isValidUuid(vacancyId)) {
    throw new AppError(
      `Vacancy '${vacancyId}' was not found.`,
      404,
      'VACANCY_NOT_FOUND'
    );
  }

  if (!resumeFile) {
    throw new AppError(
      'A PDF resume file upload (field "resume") is required.',
      400,
      'RESUME_REQUIRED'
    );
  }

  const vacancy = await prisma.vacancy.findUnique({
    where: { id: vacancyId },
  });

  if (!vacancy) {
    throw new AppError(
      `Vacancy '${vacancyId}' was not found.`,
      404,
      'VACANCY_NOT_FOUND'
    );
  }

  if (!vacancy.isActive || vacancy.deadline.getTime() < Date.now()) {
    throw new AppError(
      'This vacancy is no longer accepting applications.',
      400,
      'VACANCY_CLOSED'
    );
  }

  const uploadResult = await uploadBufferToCloudinary(resumeFile.buffer, {
    folder: 'faya-nepal/resumes',
    resourceType: 'raw',
  });

  let application;
  try {
    application = await prisma.application.create({
      data: {
        vacancyId: vacancy.id,
        fullName: input.fullName,
        email: input.email,
        phone: input.phone,
        resumeUrl: uploadResult.secureUrl,
        coverLetter: input.coverLetter ?? null,
      },
    });
  } catch (error) {
    await deleteFromCloudinary(uploadResult.publicId, 'raw').catch(
      (cleanupErr) => {
        console.error(
          '[Vacancies] Failed to roll back Cloudinary resume upload:',
          cleanupErr
        );
      }
    );
    throw error;
  }

  // Trigger HR notification email asynchronously so intake stays responsive.
  void sendApplicationAlert({
    vacancyTitle: vacancy.title,
    applicantName: application.fullName,
    applicantEmail: application.email,
    phone: application.phone,
    resumeUrl: application.resumeUrl,
  }).catch((emailErr) => {
    console.error('[Vacancies] Failed to send application email alert:', emailErr);
  });

  return application;
}
