import 'dotenv/config';
import { PrismaClient, Role } from '@prisma/client';
import { hashPassword } from '../src/utils/password.util';

const prisma = new PrismaClient();

interface SeedUserConfig {
  name: string;
  email: string;
  password: string;
  role: Role;
}

const DEFAULT_DEV_PASSWORD =
  process.env.SEED_DEFAULT_PASSWORD || 'FayaDev@2026!';

const SEED_USERS: SeedUserConfig[] = [
  {
    name: 'Anmol Poudel (Super Admin)',
    email: 'admin@fayanepal.org',
    password: DEFAULT_DEV_PASSWORD,
    role: Role.SUPER_ADMIN,
  },
  {
    name: 'Ashutosh Basnet (Program Editor)',
    email: 'editor@fayanepal.org',
    password: DEFAULT_DEV_PASSWORD,
    role: Role.PROGRAM_EDITOR,
  },
  {
    name: 'Parjun (HR Staff)',
    email: 'hr@fayanepal.org',
    password: DEFAULT_DEV_PASSWORD,
    role: Role.HR_STAFF,
  },
];

async function main(): Promise<void> {
  console.log('[Seed] Starting idempotent FAYA Nepal RBAC user seeding...');

  for (const account of SEED_USERS) {
    const passwordHash = await hashPassword(account.password);

    const user = await prisma.user.upsert({
      where: { email: account.email },
      update: {
        name: account.name,
        passwordHash,
        role: account.role,
        isActive: true,
      },
      create: {
        name: account.name,
        email: account.email,
        passwordHash,
        role: account.role,
        isActive: true,
      },
    });

    console.log(
      `[Seed] Upserted user -> id=${user.id} | email=${user.email} | role=${user.role} | devPassword=${account.password}`
    );
  }

  console.log('[Seed] Completed successfully (3 RBAC accounts ready).');
}

main()
  .catch((error: unknown) => {
    console.error('[Seed] Failed to seed database:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
