const express = require('express');
const router = express.Router();
const Url = require('../models/Url');
const { getNextSequence } = require('../models/Counter');
const { encode } = require('../utils/base62');

const { redisClient } = require('../config/redis');

const CACHE_TTL_SECONDS = 3600; // 1 hour

// POST /api/shorten — create a short URL
router.post('/api/shorten', async (req, res) => {
  const { longUrl, customCode, expiresInDays } = req.body;

  if (!longUrl || !isValidUrl(longUrl)) {
    return res.status(400).json({ error: 'A valid longUrl is required' });
  }

  try {
    let shortCode = customCode;

    if (shortCode) {
      // Custom alias requested — check it's free
      const existing = await Url.findOne({ shortCode });
      if (existing) {
        return res.status(409).json({ error: 'That custom code is already taken' });
      }
    } else {
      // Auto-generate via the atomic counter -> base62
      const seq = await getNextSequence('urlCounter');
      shortCode = encode(seq);
    }

    const expiresAt = expiresInDays
      ? new Date(Date.now() + expiresInDays * 86_400_000)
      : null;

    const url = await Url.create({ shortCode, longUrl, expiresAt });

    // Warm the cache immediately so the first redirect is also fast
    await redisClient.setEx(`url:${shortCode}`, CACHE_TTL_SECONDS, longUrl);

    res.status(201).json({
      shortCode,
      shortUrl: `${req.protocol}://${req.get('host')}/${shortCode}`,
      longUrl,
      expiresAt,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  }
});

// GET /api/analytics/:shortCode — must come BEFORE the catch-all redirect route
// below, otherwise Express matches '/api/analytics/xyz' as shortCode='api' first.
router.get('/api/analytics/:shortCode', async (req, res) => {
  const urlDoc = await Url.findOne({ shortCode: req.params.shortCode });
  if (!urlDoc) return res.status(404).json({ error: 'Short URL not found' });

  res.json({
    shortCode: urlDoc.shortCode,
    longUrl: urlDoc.longUrl,
    clickCount: urlDoc.clickCount,
    createdAt: urlDoc.createdAt,
    expiresAt: urlDoc.expiresAt,
  });
});

// GET /api/urls — list all shortened URLs, most recent first
router.get('/api/urls', async (req, res) => {
  try {
    const urls = await Url.find().sort({ createdAt: -1 }).limit(50);
    res.json(urls);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  }
});

// GET /:shortCode — redirect to the original URL (no Redis yet — Step 5 adds that)
router.get('/:shortCode', async (req, res) => {
  const { shortCode } = req.params;

  try {
    // 1. Try Redis first — this is the hot path, should serve most traffic
    // TEMPORARILY DISABLED FOR BENCHMARKING — force every request to hit MongoDB
    const cachedUrl = await redisClient.get(`url:${shortCode}`);
    // const cachedUrl = null;

    if (cachedUrl) {
      // Fire-and-forget click tracking so it doesn't slow down the redirect
      Url.updateOne({ shortCode }, { $inc: { clickCount: 1 } }).exec();
      return res.redirect(302, cachedUrl);
    }

    // 2. Cache miss — fall back to MongoDB
    const urlDoc = await Url.findOne({ shortCode });

    if (!urlDoc) {
      return res.status(404).json({ error: 'Short URL not found' });
    }

    if (urlDoc.expiresAt && urlDoc.expiresAt < new Date()) {
      return res.status(410).json({ error: 'This short URL has expired' });
    }

    // 3. Repopulate the cache for next time
    await redisClient.setEx(`url:${shortCode}`, CACHE_TTL_SECONDS, urlDoc.longUrl);

    urlDoc.clickCount += 1;
    urlDoc.save().catch((e) => console.error('Click count save failed:', e));

    res.redirect(302, urlDoc.longUrl);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  }
});

function isValidUrl(str) {
  try {
    new URL(str);
    return true;
  } catch {
    return false;
  }
}

module.exports = router;