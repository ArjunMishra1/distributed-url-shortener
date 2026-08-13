# Design Doc: URL Shortener with Rate Limiting

## 1. Requirements

**Functional**
- Shorten a long URL into a short code
- Redirect short code → original URL
- Track click counts
- Optional expiry and custom aliases
- Rate limit URL creation to prevent abuse

**Non-functional**
- Redirects should be low-latency (this is the hot path — reads vastly outnumber writes)
- System should not let a single client exhaust resources for others
- Should degrade gracefully if a dependency (Redis) goes down

## 2. Short code generation: why base62(counter) over random hash?

Two common approaches:

| Approach | Pros | Cons |
|---|---|---|
| Random hash (e.g. MD5 of URL, truncated) | No coordination needed, stateless | Collisions possible, need a retry-on-collision loop |
| Auto-increment counter → base62 | No collisions ever, shortest possible codes | Needs a single source of truth for the counter (potential bottleneck/hotspot) |

I went with **counter + base62** because it's collision-free by construction and lets me talk about atomic operations (`findByIdAndUpdate` with `$inc`) in interviews. The known weakness — the counter document is a single point of write contention — is itself a good thing to be able to discuss: at real scale you'd pre-allocate ID ranges to each server instance (e.g., server claims IDs 10,000–10,999 in one round trip) instead of hitting the counter on every single request.

## 3. Why Redis for both caching and rate limiting?

**Caching redirects:** the read path (redirect) is hit far more often than the write path (shorten). Every redirect that goes straight to Mongo is wasted latency once a URL has been resolved once. Cache-aside pattern: check Redis first, fall back to Mongo on miss, repopulate Redis after.

**Rate limiting:** rate limit state needs to be fast (checked on every request) and shared across server instances (in-memory counters break the moment you run more than one server process). Redis solves both.

## 4. Rate limiter: sliding window vs fixed window

- **Fixed window** (`INCR` + `EXPIRE`): simplest, but allows bursts at window boundaries — a client can send up to 2x the limit by timing requests around the reset.
- **Sliding window log** (sorted set of timestamps): accurate, no boundary burst problem. Costs more memory since you store one entry per request in the window rather than a single counter.
- **Token bucket**: allows controlled bursts by design, smooths average rate over time. Common choice for APIs that want to allow occasional spikes.

I implemented sliding window log since it's the most defensible "correct" answer and the memory cost is trivial at fresher-project scale.

## 5. Failure handling

- If Redis is down, the rate limiter **fails open** (allows the request through) rather than blocking all traffic — a rate limiter should never become the reason the whole service goes down. This is logged loudly so it's visible in monitoring, not silently ignored.
- If the cache misses, the read path falls back to MongoDB and repopulates the cache — no user-facing failure, just a slightly slower single request.

## 6. What I'd add at real scale (things I did NOT build, but can discuss)

- **Counter sharding**: pre-allocate ID ranges per app instance to remove the single counter as a bottleneck
- **CDN/edge caching** for redirects, since they're geographically distributed reads
- **Async click tracking via a message queue** (Kafka/RabbitMQ) instead of a direct DB write, to avoid the write path becoming a bottleneck under high click volume
- **Read replicas** for MongoDB once single-node read throughput becomes the limit
- **Bloom filter** in front of MongoDB to quickly reject lookups for short codes that definitely don't exist, without a DB round trip

## 7. Benchmark results

Tested with `autocannon -c 50 -d 15` (50 concurrent connections, 15 seconds) against a single repeated shortCode redirect.

| Scenario | p50 latency | p99 latency | Avg Req/Sec | Total requests (15s) |
|---|---|---|---|---|
| Without cache (direct to Mongo) | 946 ms | 1848 ms | 53.3 | 849 |
| With Redis cache | 112 ms | 244 ms | 425.5 | 6,383 |

**Result: ~8.4x reduction in median latency, ~8x increase in throughput** with Redis caching enabled. This confirms the cache-aside pattern (Section 3) delivers real, measurable benefit rather than just theoretical improvement — the Mongo Atlas round-trip (network hop to a remote cluster) was the dominant cost, and Redis nearly eliminates it for repeat lookups.