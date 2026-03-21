const express = require('express');
const axios = require('axios');
const cors = require('cors');
const app = express();
const PORT = process.env.PORT || 3000;
app.use(cors());
const rateMap = new Map();
function isRateLimited(ip) {
  const now = Date.now();
  const entry = rateMap.get(ip);
  if (!entry) { rateMap.set(ip, { count: 1, firstTime: now }); return false; }
  if (now - entry.firstTime > 600000) { rateMap.set(ip, { count: 1, firstTime: now }); return false; }
  entry.count++;
  if (entry.count > 5) return true;
  return false;
}
app.get('/verify-access', async (req, res) => {
  const rawIP = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
  const userIP = rawIP.split(',')[0].trim().replace('::ffff:', '');
  const userAgent = req.headers['user-agent'] || '';
  if (isRateLimited(userIP)) return res.status(429).json({ ok: false, reason: 'rate_limit' });
  const botUA = /HeadlessChrome|Puppeteer|Selenium|PhantomJS|python-requests/i;
  if (botUA.test(userAgent) || !userAgent) return res.status(403).json({ ok: false, reason: 'bot_ua' });
  try {
    const apiRes = await axios.get('http://ip-api.com/json/' + userIP + '?fields=status,isp,proxy,hosting', { timeout: 6000 });
    const d = apiRes.data;
    console.log('IP: ' + userIP + ' | Proxy: ' + d.proxy + ' | Hosting: ' + d.hosting);
    if (d.proxy === true) return res.status(403).json({ ok: false, reason: 'proxy' });
    if (d.hosting === true) return res.status(403).json({ ok: false, reason: 'hosting' });
    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(200).json({ ok: true });
  }
});
app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.listen(PORT, () => console.log('Server running on port ' + PORT));
