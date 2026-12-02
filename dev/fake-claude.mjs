// Dev seulement : `node --import ./dev/fake-claude.mjs server.js` remplace les appels à
// claude.ai (organisations + usage) par des réponses fixes. Pose un faux cookie.
process.env.CLAUDE_SESSION_KEY ||= 'dev';
const real = globalThis.fetch;
const inH = h => new Date(Date.now() + h * 3600e3).toISOString();
const json = b => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (url, init) => {
  const u = new URL(url);
  if (u.hostname !== 'claude.ai') return real(url, init);
  if (u.pathname === '/api/organizations') return json([{ uuid: 'org-dev', name: 'dev', capabilities: ['chat', 'claude_max'] }]);
  return json({
    five_hour: { utilization: 42.0, resets_at: inH(2.3) },
    seven_day: { utilization: 18.4, resets_at: inH(80) },
    seven_day_opus: null, extra_usage: null,
  });
};
