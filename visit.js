// Visitor counter. GET returns the counts; POST adds one visit (the page sends it once per browser per day).
// Counts are kept as one small JSON file in the same Vercel Blob store as the edits.
import { put, head } from '@vercel/blob';
const NAME = 'visit-count.json';
const PAST_VISITS = 30;   // estimated visits before the counter was added (Jan 1, 2027); added to the shown total
async function load() {
  try {
    const h = await head(NAME);
    const r = await fetch(h.url + '?v=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) {
    const notFound = (e && (e.name === 'BlobNotFoundError' || (e.constructor && e.constructor.name === 'BlobNotFoundError'))) || /not.?found/i.test(String(e && e.message));
    return notFound ? {} : null;   // {} = nothing counted yet; null = storage trouble, so don't overwrite the count
  }
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const loaded = await load();
  const d = loaded || {};
  const day = new Date().toISOString().slice(0, 10);
  d.days = d.days || {};
  if (req.method === 'POST' && loaded) {
    d.total = (d.total || 0) + 1;
    d.days[day] = (d.days[day] || 0) + 1;
    d.since = d.since || day;
    const keys = Object.keys(d.days).sort();
    while (keys.length > 400) delete d.days[keys.shift()];   // keep about a year of daily counts
    try {
      await put(NAME, JSON.stringify(d), {
        access: 'public', addRandomSuffix: false, allowOverwrite: true,
        contentType: 'application/json', cacheControlMaxAge: 60,
      });
    } catch (e) { /* still answer with the count */ }
  }
  res.status(200).json({ total: (d.total || 0) + PAST_VISITS, today: d.days[day] || 0, since: d.since || null });
}
