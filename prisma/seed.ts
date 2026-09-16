import 'dotenv/config';

import * as bcrypt from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, UserStatus } from '../src/generated/prisma/client';
import {
  SYSTEM_ROLE,
  SYSTEM_ROLE_DEFAULT_PERMISSIONS,
} from '../src/modules/auth/rbac/role-permissions';

const rawUrl = process.env.DIRECT_URL ?? process.env.DATABASE_URL;

if (!rawUrl) {
  throw new Error(
    'Missing DIRECT_URL (or DATABASE_URL). Set Supabase connection strings in .env',
  );
}

const connectionString = rawUrl
  .replace(/[?&]sslmode=[^&]*/g, '')
  .replace(/\?&/, '?')
  .replace(/\?$/, '');

const adapter = new PrismaPg({
  connectionString,
  ssl: { rejectUnauthorized: false },
});
const prisma = new PrismaClient({ adapter });

const systemRoles: Array<{
  slug: string;
  name: string;
  description: string;
  isDefault: boolean;
}> = [
  {
    slug: SYSTEM_ROLE.ADMIN,
    name: 'Admin',
    description: 'Full access to all resources',
    isDefault: false,
  },
  {
    slug: SYSTEM_ROLE.MANAGER,
    name: 'Manager',
    description: 'Store operations without user management',
    isDefault: false,
  },
  {
    slug: SYSTEM_ROLE.SALES,
    name: 'Sales',
    description: 'Catalog, orders, coupons, and inventory',
    isDefault: false,
  },
  {
    slug: SYSTEM_ROLE.CUSTOMER,
    name: 'Customer',
    description: 'Storefront customer',
    isDefault: true,
  },
];

const seedUsers: Array<{
  email: string;
  firstName: string;
  lastName: string;
  roleSlug: string;
  password: string;
}> = [
  {
    email: 'admin@example.com',
    firstName: 'Admin',
    lastName: 'User',
    roleSlug: SYSTEM_ROLE.ADMIN,
    password: 'Admin123!',
  },
  {
    email: 'manager@example.com',
    firstName: 'Manager',
    lastName: 'User',
    roleSlug: SYSTEM_ROLE.MANAGER,
    password: 'Manager123!',
  },
  {
    email: 'sales@example.com',
    firstName: 'Sales',
    lastName: 'User',
    roleSlug: SYSTEM_ROLE.SALES,
    password: 'Sales123!',
  },
  {
    email: 'customer@example.com',
    firstName: 'Customer',
    lastName: 'User',
    roleSlug: SYSTEM_ROLE.CUSTOMER,
    password: 'Customer123!',
  },
];

async function main(): Promise<void> {
  const rolesBySlug = new Map<string, { id: string; slug: string }>();

  for (const seed of systemRoles) {
    const permissions =
      SYSTEM_ROLE_DEFAULT_PERMISSIONS[
        seed.slug as keyof typeof SYSTEM_ROLE_DEFAULT_PERMISSIONS
      ];

    const role = await prisma.role.upsert({
      where: { slug: seed.slug },
      update: {
        name: seed.name,
        description: seed.description,
        isSystem: true,
        isDefault: seed.isDefault,
      },
      create: {
        slug: seed.slug,
        name: seed.name,
        description: seed.description,
        isSystem: true,
        isDefault: seed.isDefault,
      },
    });

    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: permissions.map((permission) => ({
        roleId: role.id,
        permission,
      })),
    });

    rolesBySlug.set(role.slug, role);
    console.log(`  ${role.slug}: ${permissions.join(', ')}`);
  }

  console.log('\nSeeding users:');

  for (const seed of seedUsers) {
    const role = rolesBySlug.get(seed.roleSlug);
    if (!role) {
      throw new Error(`Missing system role ${seed.roleSlug}`);
    }

    const passwordHash = await bcrypt.hash(seed.password, 12);
    const user = await prisma.user.upsert({
      where: { email: seed.email },
      update: {
        roleId: role.id,
        status: UserStatus.ACTIVE,
        isEmailVerified: true,
        passwordHash,
      },
      create: {
        email: seed.email,
        passwordHash,
        firstName: seed.firstName,
        lastName: seed.lastName,
        roleId: role.id,
        status: UserStatus.ACTIVE,
        isEmailVerified: true,
      },
    });

    console.log(
      `Seeded ${seed.roleSlug}: ${user.email} (password: ${seed.password})`,
    );
  }

  console.log('\nSeeding delivery methods:');

  await prisma.deliveryMethod.updateMany({
    where: { code: 'STANDARD' },
    data: { isActive: false },
  });

  const deliveryMethods = [
    {
      code: 'A_TO_Z',
      name: 'A TO Z Cargo',
      description:
        'Typically lower than Leopards. Our representative will confirm the shipping charges after you place the order.',
      price: 0,
      estimatedDaysMin: 2,
      estimatedDaysMax: 4,
      quotesLiveRates: false,
      isActive: true,
      sortOrder: 0,
    },
    {
      code: 'LCS',
      name: 'Leopards Courier (LCS)',
      description:
        'Live tariff from Leopards Courier. Charges are calculated at checkout from your city and parcel weight.',
      price: 0,
      estimatedDaysMin: 1,
      estimatedDaysMax: 7,
      quotesLiveRates: true,
      isActive: true,
      sortOrder: 1,
    },
  ] as const;

  for (const method of deliveryMethods) {
    const row = await prisma.deliveryMethod.upsert({
      where: { code: method.code },
      update: {
        name: method.name,
        description: method.description,
        price: method.price,
        estimatedDaysMin: method.estimatedDaysMin,
        estimatedDaysMax: method.estimatedDaysMax,
        quotesLiveRates: method.quotesLiveRates,
        isActive: method.isActive,
        sortOrder: method.sortOrder,
      },
      create: method,
    });
    console.log(
      `  ${row.code}: ${row.name} (live rates: ${row.quotesLiveRates})`,
    );
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error('Seed failed:', error);
    await prisma.$disconnect();
    process.exit(1);
  });
