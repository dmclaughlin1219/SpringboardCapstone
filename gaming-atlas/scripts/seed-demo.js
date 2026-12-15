// Loads demo content (accounts nobody can log into, with reviews and list entries) so a
// fresh install looks like a site people use. Never runs automatically.
//   npm run db:seed:demo               -> add or refresh the demo content
//   npm run db:seed:demo -- --remove   -> delete all demo content
// Requires games from npm run db:import.
import { closePool } from '../src/lib/db.js';
import { describeDatabaseUrl } from './lib/databaseUrl.js';
import { loadEnv } from './lib/env.js';
import { loadDemoData, removeAllDemoContent, seedDemoContent } from './lib/seedDemo.js';

loadEnv();

try {
  const target = describeDatabaseUrl(process.env.DATABASE_URL);
  if (process.argv.includes('--remove')) {
    console.log(`Removing demo content from ${target}`);
    const removed = await removeAllDemoContent();
    console.log(`Done: removed ${removed} demo account(s) and everything they posted.`);
  } else {
    console.log(`Seeding demo content into ${target}`);
    await seedDemoContent(await loadDemoData());
    console.log(
      'Done. Run it again any time to reset the demo content, or add -- --remove to delete it.',
    );
  }
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await closePool();
}
