# Kubo Corner

Kubo Corner is a fictional coffee and pantry store built for the CubeTech Innovations software development internship assessment. Customers can browse, maintain a persistent cart, place a guest order, and see a confirmation. Staff manage the same catalog and orders in the admin dashboard.

## Stack and storage

- React and Vite serve the customer storefront. Django and Django REST Framework serve the API and the staff dashboard.
- SQLite stores the catalog, orders, and order items in `backend/db.sqlite3` by default. Keep the same file to retain data between server runs. For production, set `DB_ENGINE=postgres` (or `mysql`) in `.env`; see `.env.example`.
- The browser keeps the cart in local storage and the latest confirmation in session storage. Django validates the cart and calculates totals using integer Philippine centavos.

## Run locally

The reviewed setup uses Python 3.14 and Node.js 24 with SQLite.

In PowerShell from the repository root, set up and start Django:

```powershell
cd .\backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py seed_store
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```

The environment example documents the development secret, allowed hosts, CORS origins, public-endpoint throttle rates, optional SQLite path, the Postgres/MySQL connection settings, and the production security flags. Leave `DB_ENGINE=sqlite` for the reviewed setup. When `DEBUG=False`, Django refuses to start without an explicit `SECRET_KEY` and enables secure session/CSRF cookies.

In a second terminal from the repository root, start React:

```powershell
cd .\frontend
npm.cmd ci
npm.cmd run dev
```

| Screen | Local address |
| --- | --- |
| Home | [localhost:5173](http://localhost:5173/) |
| Shop | [localhost:5173/products](http://localhost:5173/products) |
| About | [localhost:5173/about](http://localhost:5173/about) |
| Contact | [localhost:5173/contact](http://localhost:5173/contact) |
| Help and policies | [localhost:5173/help](http://localhost:5173/help) |
| Cart | [localhost:5173/cart](http://localhost:5173/cart) |
| Checkout | [localhost:5173/checkout](http://localhost:5173/checkout) |
| Staff dashboard | [127.0.0.1:8000/django-admin/](http://127.0.0.1:8000/django-admin/) |
| Staff customers | [127.0.0.1:8000/django-admin/customers/](http://127.0.0.1:8000/django-admin/customers/) |

Product detail uses `/products/<id>`. The storefront opens `/order-confirmation` after a successful checkout. Django protects staff pages with its real session authentication and per-model permissions. While `DEBUG=True`, the seeded username is **`admin`** and password is **`Admin@12345`**. Use these public demo credentials only for local evaluation with fictional data; replace them before any hosted deployment. With `DEBUG=False`, `seed_store` skips the demo admin, so create a real staff account with `manage.py createsuperuser` (staff vs. superuser controls what each account can see and change).

Use `localhost` for the React app. This Vite setup binds to localhost, not `127.0.0.1`, so the table above uses `localhost:5173`.

`seed_store` loads 14 products in four categories, including an inactive product and a visible sold-out product. To start the local demo over, run `.\.venv\Scripts\python.exe manage.py seed_store --reset` from `backend`. This deletes all saved orders, products, and categories before reseeding and resets the demo admin password.

## API and data model

| Method and route | Purpose |
| --- | --- |
| `GET /api/categories/` | List categories and active product counts |
| `GET /api/products/` | List active products with optional `search`, `category`, `sort`, and `featured` filters |
| `GET /api/products/<id>/` | Return an active product and up to three related items |
| `POST /api/cart/validate/` | Return current prices, stock issues, and validated totals |
| `POST /api/orders/` | Validate checkout and save a pending order |

Checkout accepts an optional `client_reference` UUID. Replaying a request with the same reference returns the order that already exists (`200`) instead of creating a duplicate or deducting stock twice; a new order returns `201`. The two public `POST` routes are rate limited to `THROTTLE_ORDERS` and `THROTTLE_CART` (see `.env.example`) and return `429` when exceeded.

A category has many products. An order has one or more order items, each linked to a product and storing a snapshot of its name and unit price. The customer summary groups orders by normalized checkout email. [System explanation and progress record](EXPLANATION.md)

## Checks and evidence

- Backend suite from `backend` using `.\.venv\Scripts\python.exe manage.py test` (57 tests).
- Frontend suite and build from `frontend` using `npm.cmd test` (26 tests) and `npm.cmd run build`.
- [Acceptance test log](TEST_LOG.md)
- [Demo video (Google Drive, 3:36)](https://drive.google.com/file/d/1ETdd6Z5I6NB07q_EJiSbdbDU-ZlEn4tE/view?usp=drivesdk)
- Screenshots regenerated on November 26, 2026 with Microsoft Edge (Chromium): [storefront](evidence/desktop-storefront.png), [confirmation](evidence/desktop-confirmation.png), and [admin overview](evidence/desktop-admin.png) at desktop width; [shop](evidence/mobile-storefront.png), [checkout](evidence/mobile-checkout.png), and [admin order details](evidence/mobile-admin-order.png) at mobile width. All screenshots use fictional demo customers; the demo video was recorded in Brave (Chromium).

## Production and CI

- Switch the database with `DB_ENGINE=postgres` and the `DB_*` values in `.env`; `psycopg[binary]` is installed from `requirements.txt`. Run `manage.py migrate` against the new database.
- Set `DEBUG=False`, a long `SECRET_KEY`, `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, and the transport flags (`SECURE_SSL_REDIRECT`, `SECURE_HSTS_SECONDS`, `SECURE_HSTS_INCLUDE_SUBDOMAINS`, `SECURE_HSTS_PRELOAD`). Behind a reverse proxy also set `TRUST_PROXY_HEADERS=True`.
- Set `STORE_SITE_URL` to the public storefront URL so the admin "view site" link is correct.
- Set `CACHE_URL` (e.g. `redis://127.0.0.1:6379/1`) so every worker shares throttle state. With it unset the app uses per-process `LocMemCache`, which is fine for local dev only.
- Verify the configuration with `python manage.py check --deploy --fail-level WARNING`.
- GitHub Actions (`.github/workflows/ci.yml`) runs the migrations check, system and production checks, Django tests, frontend tests, and the production build on every push and pull request.

## Known issues and unfinished requirements

- This is a local assessment demo with fictional data. The seeded admin account uses a public password; production must create a real account (staff vs. superuser) and serve over HTTPS using the production flags above.
- Payment methods are selections only. There is no real payment, shipping, tax, refund, or customer-account flow.
- SQLite is the supported review setup. The Postgres and MySQL configurations are wired through `.env` but are not part of the acceptance run; the Postgres path was not exercised against a live server here.
- The demo video is hosted externally on [Google Drive](https://drive.google.com/file/d/1ETdd6Z5I6NB07q_EJiSbdbDU-ZlEn4tE/view?usp=drivesdk) rather than stored in this repository.
