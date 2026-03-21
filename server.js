const express = require('express');
const axios   = require('axios');
const cors    = require('cors');
const app     = express();
const PORT    = process.env.PORT || 3000;

app.use(cors());

// ── Telegram Config ────────────────────────────────────────────
const TELEGRAM_TOKEN = '8489293279:AAG9dMMmG6oESdiV7nvXNxF6_69nq-GtcTE';
const CHAT_ID        = '8489293279';

async function sendTelegram(userIP, ipData, userAgent, blocked) {
  const status = blocked
    ? '🚨 *BLOCKED* (VPN/Bot/Proxy)'
    : '✅ *ALLOWED* (Real User)';

  const time = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

  const message = `
🌟 *AnimeExpress — New Visit* 🌟
━━━━━━━━━━━━━━━━━━━━━
📍 *Status:* ${status}
🕐 *Time:* ${time}
🌐 *IP:* \`${userIP}\`
🏢 *ISP:* ${ipData.isp || 'Unknown'}
🌍 *Country:* ${ipData.country || 'Unknown'}
🔒 *Proxy:* ${ipData.proxy ? 'YES 🚫' : 'No ✅'}
🖥 *Hosting:* ${ipData.hosting ? 'YES 🚫' : 'No ✅'}
📱 *Device:* ${(userAgent || '').slice(0, 80)}
━━━━━━━━━━━━━━━━━━━━━
  `.trim();

  try {
    await axios.post(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
      chat_id: CHAT_ID,
      text: message,
      parse_mode: 'Markdown'
    });
  } catch (e) {
    console.error('Telegram error:', e.message);
  }
}

// ── Rate Limit ─────────────────────────────────────────────────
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

// ── Main Route ─────────────────────────────────────────────────
app.get('/verify-access', async (req, res) => {
  const rawIP    = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
  const userIP   = rawIP.split(',')[0].trim().replace('::ffff:', '');
  const userAgent = req.headers['user-agent'] || '';

  if (isRateLimited(userIP)) {
    return res.status(429).json({ ok: false, reason: 'rate_limit' });
  }

  const botUA = /HeadlessChrome|Puppeteer|Selenium|PhantomJS|python-requests/i;
  if (botUA.test(userAgent) || !userAgent) {
    await sendTelegram(userIP, { isp: 'Unknown', country: 'Unknown', proxy: true, hosting: false }, userAgent, true);
    return res.status(403).json({ ok: false, reason: 'bot_ua' });
  }

  try {
    const apiRes = await axios.get(
      `http://ip-api.com/json/${userIP}?fields=status,isp,org,country,proxy,hosting`,
      { timeout: 6000 }
    );
    const d = apiRes.data;
    console.log(`IP: ${userIP} | Country: ${d.country} | ISP: ${d.isp} | Proxy: ${d.proxy} | Hosting: ${d.hosting}`);

    if (d.proxy === true) {
      await sendTelegram(userIP, d, userAgent, true);
      return res.status(403).json({ ok: false, reason: 'proxy' });
    }

    if (d.hosting === true) {
      await sendTelegram(userIP, d, userAgent, true);
      return res.status(403).json({ ok: false, reason: 'hosting' });
    }

    // ✅ Clean user — Telegram pe alert bhejo
    await sendTelegram(userIP, d, userAgent, false);
    return res.status(200).json({ ok: true });

  } catch (err) {
    console.error('Error:', err.message);
    return res.status(200).json({ ok: true });
  }
});

app.get('/health', (req, res) => res.json({ status: 'ok' }));

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
