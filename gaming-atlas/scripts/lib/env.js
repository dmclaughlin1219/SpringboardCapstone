import nextEnv from '@next/env';

// Loads .env exactly the way Next does for the app. Variables already set in the shell
// are never overwritten, so `DATABASE_URL=... npm run db:migrate` can point a script at a
// different database (for example Render's) without editing .env.
export function loadEnv() {
  nextEnv.loadEnvConfig(process.cwd());
}
