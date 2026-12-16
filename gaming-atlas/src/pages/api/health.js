import { apiHandler } from '@/lib/apiHandler';
import { query } from '@/lib/db';
import { serviceUnavailable } from '@/lib/errors';

// Render calls this to decide whether the service is healthy, so it checks the database
// too: a web server that can't reach Postgres can't serve any real page.
async function getHealth(req, res) {
  try {
    await query('SELECT 1');
  } catch (err) {
    console.error('Health check: database unreachable', err.message);
    throw serviceUnavailable('The database is not reachable.');
  }

  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ status: 'ok' });
}

export default apiHandler({ GET: getHealth });
