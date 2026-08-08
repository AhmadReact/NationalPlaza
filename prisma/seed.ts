import 'dotenv/config';

import * as bcrypt from 'bcrypt';

import { PrismaPg } from '@prisma/adapter-pg';

import {

  PrismaClient,

  Role,

  UserStatus,

} from '../src/generated/prisma/client';

import { ROLE_PERMISSIONS } from '../src/modules/auth/rbac/role-permissions';



const rawUrl = process.env.DIRECT_URL ?? process.env.DATABASE_URL;



if (!rawUrl) {

  throw new Error(

    'Missing DIRECT_URL (or DATABASE_URL). Set Supabase connection strings in .env',

  );

}



// Strip sslmode so pg uses the explicit ssl option below (Supabase pooler cert chain)

const connectionString = rawUrl

  .replace(/[?&]sslmode=[^&]*/g, '')

  .replace(/\?&/, '?')

  .replace(/\?$/, '');



const adapter = new PrismaPg({

  connectionString,

  ssl: { rejectUnauthorized: false },

});

const prisma = new PrismaClient({ adapter });



const seedUsers: Array<{

  email: string;

  firstName: string;

  lastName: string;

  role: Role;

  password: string;

}> = [

  {

    email: 'admin@example.com',

    firstName: 'Admin',

    lastName: 'User',

    role: Role.ADMIN,

    password: 'Admin123!',

  },

  {

    email: 'manager@example.com',

    firstName: 'Manager',

    lastName: 'User',

    role: Role.MANAGER,

    password: 'Manager123!',

  },

  {

    email: 'sales@example.com',

    firstName: 'Sales',

    lastName: 'User',

    role: Role.SALES,

    password: 'Sales123!',

  },

  {

    email: 'customer@example.com',

    firstName: 'Customer',

    lastName: 'User',

    role: Role.CUSTOMER,

    password: 'Customer123!',

  },

];



async function main(): Promise<void> {

  for (const seed of seedUsers) {

    const passwordHash = await bcrypt.hash(seed.password, 12);

    const user = await prisma.user.upsert({

      where: { email: seed.email },

      update: {

        role: seed.role,

        status: UserStatus.ACTIVE,

        isEmailVerified: true,

        passwordHash,

      },

      create: {

        email: seed.email,

        passwordHash,

        firstName: seed.firstName,

        lastName: seed.lastName,

        role: seed.role,

        status: UserStatus.ACTIVE,

        isEmailVerified: true,

      },

    });



    const permissions = ROLE_PERMISSIONS[user.role].join(', ');

    console.log(

      `Seeded ${user.role}: ${user.email} (password: ${seed.password}) → [${permissions}]`,

    );

  }



  console.log('\nRBAC matrix:');

  for (const role of Object.values(Role)) {

    console.log(`  ${role}: ${ROLE_PERMISSIONS[role].join(', ')}`);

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


