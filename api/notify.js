// Sends a "X challenged you!" push notification. Runs on Vercel (serverless function).
//
// Called by the challenger's game right after it writes invites/<to>. It only sends if that
// invite really exists, was made by `from` in the last 2 minutes, and the player has turned on
// notifications (push/<to>). Both documents are read through Firestore's public REST API, so no
// database password is needed here; the push keys live in Vercel's environment variables.
const webpush = require('web-push');

const PROJECT = 'rps-game-26188';
const FS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const ALLOWED = ['https://shoot-rps.vercel.app', 'https://chrisbankz0.github.io', 'http://localhost:8766'];
const ID = /^[a-z0-9-]{8,40}$/i;
const recent = new Map();                       // to → last send time (best effort, per instance)

async function getFields(path) {
  const r = await fetch(`${FS}/${path}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('Firestore ' + r.status);
  return (await r.json()).fields || {};
}
const str = f => (f && f.stringValue) || '';

module.exports = async (req, res) => {
  const origin = req.headers.origin || '';
  if (ALLOWED.includes(origin)) res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });

  let body = req.body || {};
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  const { to, from, kind } = body;
  if (!ID.test(to || '') || !ID.test(from || '')) return res.status(400).json({ error: 'bad ids' });

  // Friend request: "X wants to be your friend" (only for a real request made in the last 2 minutes)
  if (kind === 'friend') {
    try {
      const req = await getFields(`friendReqs/${to}_${from}`);
      if (!req) return res.status(404).json({ sent: false, reason: 'no request' });
      const at = Date.parse(req.at && req.at.timestampValue);
      if (!at || Date.now() - at > 120000) return res.status(410).json({ sent: false, reason: 'request too old' });
      const key = to + ':friend';
      if (Date.now() - (recent.get(key) || 0) < 20000) return res.status(429).json({ sent: false, reason: 'slow down' });
      const sub = await getFields(`push/${to}`);
      if (!sub || !str(sub.endpoint)) return res.status(200).json({ sent: false, reason: 'notifications off' });
      webpush.setVapidDetails('https://shoot-rps.vercel.app', process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
      const name = (str(req.fromName) || 'Someone').slice(0, 16);
      await webpush.sendNotification(
        { endpoint: str(sub.endpoint), keys: { p256dh: str(sub.p256dh), auth: str(sub.auth) } },
        JSON.stringify({ title: `${name} wants to be your friend`, body: 'Tap to accept on Shoot ✊✋✌️', url: '?friends=1', tag: 'friend' }),
        { TTL: 86400, urgency: 'normal' },
      );
      recent.set(key, Date.now());
      return res.status(200).json({ sent: true });
    } catch (e) { return res.status(200).json({ sent: false, reason: 'push failed ' + (e.statusCode || e.message) }); }
  }

  try {
    const inv = await getFields(`invites/${to}`);
    if (!inv || str(inv.from) !== from) return res.status(404).json({ sent: false, reason: 'no invite' });
    const at = Date.parse(inv.at && inv.at.timestampValue);
    if (!at || Date.now() - at > 120000) return res.status(410).json({ sent: false, reason: 'invite too old' });
    const room = str(inv.room);
    if (!/^[A-Z0-9]{5}$/.test(room)) return res.status(400).json({ error: 'bad room' });
    if (Date.now() - (recent.get(to) || 0) < 20000) return res.status(429).json({ sent: false, reason: 'slow down' });

    const sub = await getFields(`push/${to}`);
    if (!sub || !str(sub.endpoint)) return res.status(200).json({ sent: false, reason: 'notifications off' });

    webpush.setVapidDetails('https://shoot-rps.vercel.app', process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
    const name = (str(inv.name) || 'A friend').slice(0, 16);
    await webpush.sendNotification(
      { endpoint: str(sub.endpoint), keys: { p256dh: str(sub.p256dh), auth: str(sub.auth) } },
      JSON.stringify({ title: `${name} challenged you!`, body: 'Tap to accept and play now ✊✋✌️', url: `?room=${room}`, tag: 'challenge' }),
      { TTL: 120, urgency: 'high' },
    );
    recent.set(to, Date.now());
    return res.status(200).json({ sent: true });
  } catch (e) {
    return res.status(200).json({ sent: false, reason: 'push failed ' + (e.statusCode || e.message) });
  }
};
