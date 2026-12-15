// Creates (or updates) the admin and editor accounts described in .env.
//   npm run db:seed   -> the database in DATABASE_URL
import { closePool } from '../src/lib/db.js';
import { describeDatabaseUrl } from './lib/databaseUrl.js';
import { loadEnv } from './lib/env.js';
import { seedStaffAccounts } from './lib/seedStaff.js';

loadEnv();

try {
  console.log(`Seeding staff accounts in ${describeDatabaseUrl(process.env.DATABASE_URL)}`);
  const results = await seedStaffAccounts(process.env);
  console.log(
    `Done: ${results.length} account(s) ready. Log in with the email and password from .env.`,
  );
} catch (err) {
  if (err.code === '23505') {
    console.error(
      'That username already belongs to a different account. Choose another one in .env.',
    );
  } else {
    console.error(err.message);
  }
  process.exitCode = 1;
} finally {
  await closePool();
}
