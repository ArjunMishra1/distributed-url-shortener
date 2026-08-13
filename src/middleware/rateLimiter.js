const { redisClient } = require('../config/redis');

/**
 * Sliding-window-log rate limiter backed by Redis sorted sets.
 *
 * How it works:
 * 1. Key = `ratelimit:${identifier}` (identifier = IP or API key)
 * 2. Remove timestamps older than the window from the sorted set
 * 3. Count remaining entries
 * 4. If count >= limit, reject with 429
 * 5. Otherwise, add current timestamp and allow
 */
function rateLimiter({ windowMs = 60_000, maxRequests = 10 } = {}) {
  return async (req, res, next) => {
    const identifier = req.ip;
    const key = `ratelimit:${identifier}`;
    const now = Date.now();
    const windowStart = now - windowMs;

    try {
      // Remove entries outside the current window
      await redisClient.zRemRangeByScore(key, 0, windowStart);

      // Count requests still inside the window
      const requestCount = await redisClient.zCard(key);

      if (requestCount >= maxRequests) {
        const oldestEntry = await redisClient.zRange(key, 0, 0);
        const retryAfterMs = oldestEntry.length
          ? windowMs - (now - Number(oldestEntry[0].split('-')[0]))
          : windowMs;

        res.set('Retry-After', Math.ceil(retryAfterMs / 1000));
        return res.status(429).json({
          error: 'Too many requests. Please slow down.',
          retryAfterMs,
        });
      }

      // Record this request. The random suffix avoids collisions when two
      // requests land in the same millisecond (sorted set members must be unique).
      await redisClient.zAdd(key, {
        score: now,
        value: `${now}-${Math.random().toString(36).slice(2)}`,
      });
      await redisClient.expire(key, Math.ceil(windowMs / 1000));

      next();
    } catch (err) {
      // Fail open: if Redis is down, don't block legitimate traffic.
      console.error('Rate limiter error (failing open):', err.message);
      next();
    }
  };
}

module.exports = rateLimiter;