# Abuse Protection, Performance & Runtime Storage Contract (WP-19.1f)

## Standalone-First Security Architecture (V134)

A core premise of this architecture is that the application runs securely **on its own** with zero external WAF dependency. Built-in application protections enforce:

1. **Per-client token bucket** keyed by a daily-salted SHA-256 client hash (never raw IP): default **5 asks/min** and **30 asks/hour**, persisted under `DATA_DIR/cache` so counters survive restarts.
2. **Global daily budget circuit breaker** (request count and token count): returns a graceful `"Ask is resting"` system message with a Book CTA and never a 5xx.
3. **Payload & context caps**: 4 KB request body cap (`413`), 500-character question cap with control characters stripped, and max 10 conversation turns.
4. **Anti-bot & replay controls**: honeypot field (`website` / `_hp`), minimum fill time (`800ms`), and HMAC-signed 10-minute single-use form tokens (`GET /api/ask/token`).
5. **Optional `ChallengeProvider` port**: `packages/core/src/ports/challenge-provider.ts` defaults to `NoopChallengeProvider` and can optionally invoke Cloudflare Turnstile, hCaptcha, or ALTCHA only after the soft rate limit trips.
6. **Grounding & citation allowlist**: retrieval is restricted to `public` entries with `date <= as_of`; the synthesis model has no tools; answers without cited sources degrade to `no-answer`; rendered links are filtered against cited source slugs.
7. **Content-versioned answer cache**: keyed by `(question_hash, scope, entry_id, as_of_day, content_version)` and invalidated on publish/unpublish.

## Optional Edge / WAF Extras (Documented Extras — Not Required)

If your hosting environment permits, you may optionally layer edge rate limiting in front of the app for volumetric flood mitigation.

### Cloudflare WAF Rule Example (`free-cloud` / tunnel preset)
```text
(http.request.uri.path eq "/api/ask" and http.request.method eq "POST")
-> Rate limit: 20 requests / 10 seconds per IP -> Action: Managed Challenge
```

### Caddy Rate-Limit Snippet (`hobbyist-vps` preset)
```caddyfile
handle /api/ask* {
  rate_limit {
    zone ask_zone {
      key {remote_host}
      events 10
      window 1m
    }
  }
  reverse_proxy 127.0.0.1:4000
}
```

### Nginx Rate-Limit Snippet (`hobbyist-docker` / VPS preset)
```nginx
limit_req_zone $binary_remote_addr zone=ask_limit:10m rate=10r/m;

location /api/ask {
  limit_req zone=ask_limit burst=5 nodelay;
  limit_req_status 429;
  proxy_pass http://127.0.0.1:4000;
}
```

## Database & PgBouncer Sizing (V135)

- `ask_submissions` is indexed on `(created_at DESC, status)` via migration `0008_ask_submissions`.
- Recommended PgBouncer pool settings for `hobbyist-vps`: `pool_mode = transaction`, `default_pool_size = 20`, `max_client_conn = 200`, matching the worker's bounded Ask concurrency (default `4`).
- Static public pages emit content-versioned `ETag` headers and normalize `?as_of` to `YYYY-MM-DD`.

## `app/` vs `data/` Runtime Contract (V137)

- **Current layout**: Monorepo packages (`apps/*`, `packages/*`) build read-only artifacts into `dist/`, while mutable owner state (`media/`, `backups/`, `appearance/`, `cache/`, DB volume) lives under `DATA_DIR`.
- **`app/` is read-only at runtime**: code, built assets, default tokens, and migrations are never written to at runtime.
- **`data/` is the sole writable directory** (besides `tmpfs`), resolved once in `packages/config` via `DATA_DIR`. Direct `path.join(..., 'data')` joins outside `packages/config` are forbidden by `scripts/verify-data-dir-contract`.
- **`data/cache`** is disposable and excluded from backups. Upgrades replace `app/` only; migrations remain reversible.
