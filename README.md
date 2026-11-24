# Kubo Corner

Kubo Corner is a fictional coffee and pantry store built for the CubeTech Innovations software development internship assessment. Customers can browse, maintain a persistent cart, place a guest order, and see a confirmation. Staff manage the same catalog and orders in the admin dashboard.

## Stack and storage

- React and Vite serve the customer storefront. Django and Django REST Framework serve the API and the staff dashboard.
- SQLite stores the catalog, orders, and order items in `backend/db.sqlite3` by default. Keep the same file to retain data between server runs.
- The browser keeps the cart in local storage and the latest confirmation in session storage. Django validates the cart and calculates totals using integer Philippine centavos.

## Run locally

The acceptance setup uses Python 3.12, Node.js 26, and SQLite.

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

The environment example documents the development secret, allowed hosts, CORS origins, public-endpoint throttle rates, optional SQLite path, and optional MySQL connection settings. Leave `DB_ENGINE=sqlite` for the reviewed setup. When `DEBUG=False`, Django refuses to start without an explicit `SECRET_KEY` and enables secure session/CSRF cookies.

In a second terminal from the repository root, start React:

```powershell
cd .\frontend
npm.cmd ci
npm.cmd run dev
```

| Screen | Local address |
| --- | --- |
| Home | [127.0.0.1:5173](http://127.0.0.1:5173/) |
| Shop | [127.0.0.1:5173/products](http://127.0.0.1:5173/products) |
| Cart | [127.0.0.1:5173/cart](http://127.0.0.1:5173/cart) |
| Checkout | [127.0.0.1:5173/checkout](http://127.0.0.1:5173/checkout) |
| Staff dashboard | [127.0.0.1:8000/django-admin/](http://127.0.0.1:8000/django-admin/) |
| Staff customers | [127.0.0.1:8000/django-admin/customers/](http://127.0.0.1:8000/django-admin/customers/) |

Product detail uses `/products/<id>`. The storefront opens `/order-confirmation` after a successful checkout. Django protects staff pages with session authentication. The seeded username is **`admin`** and password is **`Admin@12345`**. Use these public demo credentials only for local evaluation with fictional data.

`seed_store` loads 13 products in three categories, including an inactive product and a visible sold-out product. To start the local demo over, run `.\.venv\Scripts\python.exe manage.py seed_store --reset` from `backend`. This deletes all saved orders, products, and categories before reseeding and resets the demo admin password.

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

- Backend suite from `backend` using `.\.venv\Scripts\python.exe manage.py test`.
- Frontend suite and build from `frontend` using `npm.cmd test` and `npm.cmd run build`.
- [Acceptance test log](TEST_LOG.md)
- [Demo video, 3 minutes 16 seconds](evidence/kubocorner-demo.mp4)
- Desktop screenshots for the [storefront](evidence/desktop-storefront.png), [confirmation](evidence/desktop-confirmation.png), and [admin overview](evidence/desktop-admin.png).
- Mobile screenshots for the [shop](evidence/mobile-storefront.png), [checkout](evidence/mobile-checkout.png), and [admin order details](evidence/mobile-admin-order.png).
