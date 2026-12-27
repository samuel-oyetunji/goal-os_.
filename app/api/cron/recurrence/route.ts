import { timingSafeEqual } from 'node:crypto';
import runRecurrenceMaintenance from '../../../../netlify/lib/seed-occurrences.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get('authorization') ?? '';
  if (!secret || !authorization.startsWith('Bearer ')) return false;

  const supplied = Buffer.from(authorization.slice('Bearer '.length));
  const expected = Buffer.from(secret);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export async function GET(request: Request) {
  if (!authorized(request)) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await runRecurrenceMaintenance();
    return Response.json({ ok: true, ...result });
  } catch (error) {
    console.error('Goal OS recurrence maintenance failed:', error);
    return Response.json({ error: 'Recurrence maintenance failed' }, { status: 500 });
  }
}
