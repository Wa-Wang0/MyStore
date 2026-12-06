# System explanation

## Customer to admin flow

1. React requests products and categories from Django. The server hides inactive products and returns stock separately so a sold-out product remains visible.
2. The browser stores product IDs and quantities. Django returns current prices, stock issues, line totals, and the final total for the cart and checkout.
3. On submission Django validates the customer fields and rechecks the displayed prices, stock, and product availability. A conflict returns the current cart for review. A successful transaction creates a Pending order and its item snapshots and deducts stock together. Each submission carries a client-generated reference, so retrying after a lost response returns the saved order instead of creating a duplicate. React clears the cart after receiving the saved order and opens the confirmation.
4. A staff member signs in, manages the catalog, and opens the saved order. Status advances from Pending to Confirmed, Preparing, Shipped, and Completed. Pending or Confirmed can move to Cancelled. Cancellation and stock restoration share one transaction, with an update condition that prevents a second restoration.
5. The overview counts all products and orders and sums Completed orders for total sales. The customer summary groups orders by trimmed lowercase email, takes the latest name and phone, counts all orders, and sums Completed orders.

## Data model

| Record | Stored data |
| --- | --- |
| Category | Name with case-insensitive uniqueness |
| Product | Category, name, image reference, description, price in centavos, stock, and active and featured settings |
| Order | Unique reference, contact and delivery details, payment selection, status, total in centavos, timestamp, and stock restoration flag |
| Order item | Product link, name and unit price snapshots, quantity, and line total |

Referenced products and categories are protected from deletion. Staff can hide a referenced product using its Active setting. The SQLite file keeps catalog and order data across server restarts. The cart belongs to the current browser profile and the latest confirmation belongs to the current browser session.

## Limitations

Payment methods are demo selections only. The admin uses Django's real session authentication; only the seeded demo account has a public password, and seeding skips it when `DEBUG=False` (use `createsuperuser` for a real staff account). The supported review setup is local SQLite with fictional data. MySQL was outside the acceptance run. A connection loss after an order commits is recovered when the browser retries with the same client reference, which is now persisted in `localStorage` per cart, so a page reload replays the original order instead of creating a duplicate; the key is only lost if the customer clears site data or uses a different browser/device.

## Tools and disclosure

Used React, React Router, Vite, Django, Django REST Framework, and Django's built-in admin templates as the basis for the staff dashboard. Codex assisted with code review, admin implementation, testing, and documentation. Google Gemini assisted with the staff admin theming and UI polish. Claude (Claude.ai and Claude Code) assisted with the customer and admin UI flows, responsive and dark-mode styling, testing, and the folder structure. OpenCode with DeepSeek V4.1 Flash assisted with final code review, testing, and documentation. I reviewed, tested, and can explain the submitted code. The evidence screenshots were captured from the Microsoft Edge (Chromium) walkthrough with fictional test records. Bundled illustrations and store contact details are sample content.

## Progress record

| Day | Date | Completed | Next | Blockers | Approximate time |
| --- | --- | --- | --- | --- | --- |
| 1 | Date unrecorded | Created the project folder and file structure and set up the GitHub repository. | Build the customer storefront and cart. | Unrecorded | Estimated 4+ hours |
| 2 | November 21, 2026 | Completed Step 2b customer home, shop, product details, and cart. Tested the cart at 375 px. | Step 3 checkout. | Unrecorded | Estimated 7+ hours |
| Review and completion | November 23, 2026 | Completed staff catalog management, order status updates, cancellation, and reporting. Verified the connected flow, recorded the acceptance results, and captured desktop and mobile evidence. | Publish the project to GitHub and share repository and demo access with the reviewer. | No blockers in local acceptance testing. | Almost 8 hours |
| Storefront polish | November 26, 2026 | Refreshed the storefront design, added About, Contact, and Help pages, replaced the product illustrations, branded every admin page, and re-verified the automated suites. | Final review and submission. | None. | Estimated 6+ hours |
