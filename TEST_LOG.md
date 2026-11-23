# Acceptance test log

CubeTech Innovations software development internship assessment.

The applicant reported completing checks 01–04. The verification below combines a fresh Chrome walkthrough with Django and frontend automated tests.

| Check ID | Acceptance check | Status | Notes |
| --- | --- | --- | --- |
| 01 | Combined search, category and both price sorts, including empty results and invalid products | Pass | Searched for mixed-case `bOtTlE` in Coffee, switched both sort directions, checked an empty result and opened an invalid product URL. Django tests also cover missing and inactive products. |
| 02 | Duplicate lines, refresh persistence and exact PHP 325.50 total | Pass | Added two Cold Brews and one Instant Coffee. The cart had two lines with quantities 2 and 1 and retained PHP 325.50 after refresh. |
| 03 | Empty checkout, invalid customer details and invalid or excessive quantities | Pass | Chrome blocked empty checkout, highlighted invalid name and email fields, and rejected zero and over-stock quantities. API tests cover invalid contact, payment and item data. |
| 04 | Inactive and sold-out items cannot be ordered, and checkout catches availability and price changes | Pass | Chrome disabled Add to Cart for the sold-out product. An admin price edit changed the checkout total to PHP 327.50 and required a second submission. API tests rejected inactive, missing and sold-out items and quantities above current stock. |
| 05 | Saved confirmation and admin order, stock deduction, cart clearing and failed-save behavior | Pass | Simulated a failed request and verified the cart stayed intact and no confirmation opened. A successful retry showed a Pending order and cleared the cart. Admin showed the same order and total, and Cold Brew stock went from 40 to 38. The Django rollback test verified a partial write leaves no order or inventory change. |
| 06 | Admin catalog changes reach the storefront and referenced records resist deletion | Pass | Chrome verified a staff price edit affected checkout. Integration tests covered category and product add, edit and delete, combined admin filters, catalog visibility, and protected product/category deletion. |
| 07 | Valid and invalid status updates, with one-time cancellation restoration after refresh | Pass | Advanced a browser order through Completed and cancelled a separate Pending order. Stock returned from 37 to 38 after cancellation and stayed there after refresh. Integration tests rejected skipped, backward and stale transitions, including repeated cancellation. |
| 08 | Completed-order totals and normalized unique customers | Pass | The dashboard showed PHP 327.50 in sales. A second order using an uppercase variant of the same email still counted as one customer, and the customer summary showed the latest contact details. Integration tests excluded pending and cancelled orders from sales. |
| 09 | Historical snapshots and database persistence | Pass | Restored the catalog price to PHP 120.00. The original order retained PHP 121.00 per unit. After restarting Django against the same SQLite file, both orders, statuses, snapshots, and stock remained saved. |
| 10 | Customer and admin layouts at 375 px and 1280 px | Pass | Checked customer home, catalog, product details, cart, checkout and confirmation, plus admin overview, product list and edit form, categories, orders, order details and customers. Checked page overflow, visible form controls and uncaught JavaScript errors. |

- **Test date** November 23, 2026
- **Environment** Windows, Chrome headless, Python 3.12, Node.js 26, SQLite
- **Automated checks** 46 Django tests passed, 20 frontend tests passed, and the Vite production build succeeded.
