const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

// True only for databases on this computer. Destructive scripts (reset, test setup)
// refuse to run against anything else, so a wrong URL can't wipe a hosted database.
export function isLocalDatabaseUrl(url) {
  try {
    return LOCAL_HOSTS.has(new URL(url).hostname);
  } catch {
    return false;
  }
}

// "localhost:5433/gaming_atlas" — enough to see which database a script is about to touch,
// without printing the password that's part of the URL.
export function describeDatabaseUrl(url) {
  try {
    const parsed = new URL(url);
    return `${parsed.hostname}:${parsed.port || '5432'}${parsed.pathname}`;
  } catch {
    return '(invalid DATABASE_URL)';
  }
}
