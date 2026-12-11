# Kubo Corner — next work guide

Living backlog for continuing the project after the Day 1–2 hardening pass.
Work top to bottom; each item has a **done-when** check and a **verify** step.

## Done (Day 1–2)

- [x] Checkout idempotency key persisted per cart in `localStorage` so a reload after a lost response replays the order instead of duplicating it. See `frontend/src/utils/checkout.js:36`, `frontend/src/pages/customer/Checkout.jsx:62`.
- [x] Role-access proof: non-staff bounced from admin, staff without order perms denied (403). See `backend/store/test_admin.py:60`.
- [x] Confirmed admin uses real Django session auth (only the seeded demo password is public and is skipped when `DEBUG=False`).
- [x] Updated `EXPLANATION.md`, `TEST_LOG.md` (57 backend / 26 frontend / build green).

## Done (Day 3 — production readiness)

- [x] Added a PostgreSQL branch (`DB_ENGINE=postgres`) with `psycopg[binary]` in `requirements.txt`; SQLite stays the default. See `backend/config/settings.py` database block.
- [x] Hardened production settings: `SameSite=Lax` cookies, `X_FRAME_OPTIONS=DENY`, `SECURE_CONTENT_TYPE_NOSNIFF`, `SECURE_REFERRER_POLICY`, `CSRF_TRUSTED_ORIGINS`, HSTS subdomain/preload flags, and opt-in `SECURE_PROXY_SSL_HEADER`.
- [x] Made the admin "view site" link env-driven via `STORE_SITE_URL` (`backend/store/admin.py`).
- [x] Added `NUM_PROXIES` so throttling can trust `X-Forwarded-For` behind a known proxy.
- [x] Extended `backend/.env.example` with Postgres, CSRF, proxy, HSTS, and site-URL variables.
- [x] Added GitHub Actions CI (`.github/workflows/ci.yml`): migrations check, `check --deploy --fail-level WARNING`, Django tests, frontend tests, and build.
- [x] Updated `README.md` (real-auth wording, production/CI section, current test counts).
- [ ] Run the Postgres path against a live server (blocked here by a machine DLL policy; config was verified with `manage.py check`).

## Done (Day 4 — P0 hardening)

- [x] Bound the idempotency key to the checkout payload: `Order.request_fingerprint` stores a SHA-256 of the normalized items and customer fields, and a reused `client_reference` with a different payload now returns `409 reference_mismatch` instead of another order. See `backend/store/services.py` (`checkout_fingerprint`, `_replay`, `ReferenceMismatch`) and `backend/store/views.py`.
- [x] Added an env-driven `CACHES` block: `LocMemCache` by default, `RedisCache` when `CACHE_URL` is set, so throttling can be shared across workers. `redis` added to `requirements.txt` and documented in `.env.example`.

---

## P0 — correctness & security (do first)

### 1. Bind the idempotency key to the request payload
**Done in Day 4.**
The server used to return the existing order for a reused `client_reference`
even when the payload/cart was different. It now stores a hash of the normalized
payload and rejects a mismatched replay with `409 reference_mismatch`.
- Files: `backend/store/services.py` (`place_order`, `checkout_fingerprint`, `_replay`), `backend/store/models.py` (`Order.request_fingerprint`).
- Done-when: replaying the same reference with a *different* cart returns 409 and creates nothing; the same cart still returns the original order (200).
- Verify: `backend/store/tests.py` (`test_replayed_reference_with_a_different_cart_is_rejected`, `test_replayed_reference_with_changed_details_is_rejected`).

### 2. Make throttling correct behind a proxy / multiple workers
**Done in Day 4.**
`ScopedRateThrottle` keys on the client IP and the default cache was per-process
`LocMemCache`, so limits were per-worker and could be bypassed or skewed.
- Files: `backend/config/settings.py` (DRF `NUM_PROXIES`, `CACHES` block).
- Done: env-driven `CACHES` (Redis for prod via `CACHE_URL`, locmem for dev) plus `NUM_PROXIES` / trusted `X-Forwarded-For` handling.
- Done-when: documented cache + proxy settings; existing `ThrottleTests` (`backend/store/tests.py`) still pass.
- Verify: `manage.py test store`; live Redis check still optional.

### 3. Production settings hardening
**Done in Day 3.**
- Files: `backend/config/settings.py:113`.
- Do/add: `SESSION_COOKIE_SAMESITE="Lax"`, `CSRF_COOKIE_SAMESITE="Lax"`, `CSRF_TRUSTED_ORIGINS` (env), `SECURE_PROXY_SSL_HEADER`, `SECURE_CONTENT_TYPE_NOSNIFF=True`, `SECURE_REFERRER_POLICY`, and make the admin `site_url` (`backend/store/admin.py:29`) env-driven instead of hardcoded `localhost:5173`.
- Done-when: `DEBUG=False` boot works with only env vars set; `manage.py check --deploy` has no high-severity warnings.
- Verify: `set DEBUG=False` + `SECRET_KEY` + `ALLOWED_HOSTS`, then `python manage.py check --deploy`.

### 4. Add `.env.example`
**Done in Day 3** (extended with Postgres and security vars).
- Files: `backend/.env.example`; document vars already read in `backend/config/settings.py` and `README.md`.
- Do: list `DEBUG`, `SECRET_KEY`, `ALLOWED_HOSTS`, `DB_ENGINE`/`DB_*`, `SQLITE_PATH`, `CORS_ALLOWED_ORIGINS`, `THROTTLE_ORDERS`, `THROTTLE_CART`, TLS flags.
- Done-when: a fresh clone can copy it and run.
- Verify: `python manage.py check` with the example values.

---

## P1 — production readiness

### 5. Database beyond SQLite
**Configured in Day 3** (Postgres branch + driver); still needs a live-server run.
- Files: `backend/config/settings.py:71`.
- Notes: MySQL is already supported (`DB_ENGINE=mysql`); Postgres is not. Pick one and make it the documented production default.
- Do: add the Postgres branch (or verify MySQL end-to-end), pin the driver in `backend/requirements.txt`, and document migrations.
- Done-when: `manage.py migrate` + full test suite pass against the chosen engine.
- Verify: run `manage.py test store` against the real engine (not only SQLite).

### 6. Static files for a real server
- Files: `backend/config/settings.py:109`, `STATIC_ROOT`.
- Do: add WhiteNoise (or document collectstatic + reverse proxy), set `STATICFILES_DIRS` if needed, confirm `collectstatic`.
- Done-when: admin and storefront load their CSS/JS with `DEBUG=False`.
- Verify: `python manage.py collectstatic --noinput` then load `/django-admin/` served in prod mode.

### 7. Demo "reset data" action
- Files: `backend/store/management/commands/seed_store.py`.
- Do: add an admin-visible, superuser-only reset/seed action (reuse the command) and expand the demo dataset.
- Done-when: one click/login returns the demo to a known state; no order-history data is destroyed by accident without confirmation.
- Verify: `manage.py seed_store --reset` then the admin action, compare `/api/products/`.

---

## P2 — quality & UX

### 8. Frontend component tests
- Current tests cover `src/utils/*` only (no DOM). See `frontend/src/utils/*.test.js`.
- Do: add a small `@testing-library/react` + `jsdom` setup (new devDeps — confirm before adding) and test Checkout submit/replay, 409 review, 429 message, and cart quantity limits.
- Done-when: the reload→replay flow is covered by a component test, not only the util.
- Verify: `npm.cmd test`.

### 9. Accessibility & responsive sweep
- Do: keyboard-only pass on checkout/admin, focus-visible on pills and radios, verify 375/1280 px with the Toast and error states open.
- Done-when: no focus traps, no horizontal overflow, controls labelled.
- Verify: manual walkthrough; note results in `TEST_LOG.md` check 10.

### 10. Error/empty/loading state consistency
- Files: `frontend/src/components/Feedback.jsx`, customer pages.
- Do: ensure every page uses the same loading/empty/error components and retry path.
- Done-when: no page shows a raw error string or blank state.
- Verify: stop the API and walk every customer route.

---

## P3 — ship (Day 7)

### 11. Deploy + observability
- Do: pick a host (e.g. Render/Fly + managed DB), configure env, add structured logging and an uptime/health check (`/api/products/` or a dedicated `/healthz/`).
- Done-when: public URL serves the storefront, `/django-admin/` works with a real superuser, orders persist across restart.

### 12. Runbook + final docs
- Do: add a deployment/runbook section to `README.md`, update `EXPLANATION.md` limitations, and record a fresh end-to-end demo.
- Done-when: another person can deploy and reseed from the docs alone.

---

## Decisions to make before starting
- Payments: keep **demo-only selections** (gate behind a flag) vs integrate a provider. Recommend: document + flag for now.
- Production DB: **Postgres** (new) vs **MySQL** (already coded). Pick one.
- Deploy target: Render/Fly/Railway/VPS. Pick one so P0 env wiring matches.

## Verify everything
```powershell
# Backend
cd backend; .venv\Scripts\python.exe manage.py test store

# Frontend
cd frontend; npm.cmd test; npm.cmd run build
```
After each item, update `TEST_LOG.md` / add a dated `CHANGES-YYYY-MM-DD.md` with what was actually verified.
