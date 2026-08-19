AUREVIX SCIENCES V8 — CART + CHECKOUT

What is implemented:
- Persistent cart using browser localStorage.
- Quantity controls in the cart.
- Same-SKU discounts: 3–4 units = 5%, 5+ units = 10%.
- $5.99 standard U.S. shipping; free at $99+ discounted subtotal.
- Dedicated checkout page with contact and U.S. shipping address fields.
- Required 21+ and research-use acknowledgments.
- Order summary and confirmation page.
- Express backend endpoint POST /api/orders.
- Server-side price recalculation; browser totals are not trusted.
- File-based data/orders.json storage for the prototype.
- GLP-3 RT is not part of the orderable server-side catalog.

Run locally:
1. npm install
2. npm start
3. Open http://localhost:3000

Still intentionally NOT connected:
- Card/payment processor.
- Transactional email provider.
- Address validation API.
- Sales tax engine.
- Production database/authentication.
These should be connected only after the final business/payment setup is selected.


V9 MANUAL PAYMENT FLOW
- Cash App, Venmo, Zelle, and PayPal Goods & Services at checkout.
- PayPal Friends & Family intentionally excluded.
- Configure actual business-payment destinations in payment-config.json.
- Orders start PENDING_PAYMENT; customer can submit transaction/reference ID.
- Verify incoming funds directly before marking an order PAID or shipping.

- Bitcoin (BTC) is also available as a manual payment method.
- Add the real BTC wallet address in payment-config.json before launch.
- Verify BTC on-chain before marking an order paid.


V11 ORDER DATABASE + ADMIN DASHBOARD
- Replaced prototype JSON order storage with SQLite (data/aurevix.sqlite).
- Orders and line items are stored in separate relational tables.
- Admin dashboard requires ADMIN_KEY.
- Search/filter orders by status, order number, customer, or email.
- Admin can verify payment, move paid orders to packing, cancel, and add USPS/UPS/FedEx tracking.
- Shipped orders generate carrier tracking URLs.
- Order Documents now reads the real order database and returns lot/COA links tied to the order.
- GHK-Cu orders currently receive batch JP20260010 in the prototype catalog. Before live use, only assign that lot when the actual inventory is confirmed to match it.
- No email provider or payment processor is connected yet.


V12 PRIVATE ADMIN ACCESS
- Public storefront pages no longer link to the admin dashboard.
- /admin.html and /admin-v11.js are protected server-side with HTTP Basic Authentication.
- Admin APIs remain separately protected by ADMIN_KEY.
- Configure ADMIN_USERNAME, ADMIN_PASSWORD, and ADMIN_KEY in the production environment.
- admin.html is marked noindex/nofollow, and robots.txt disallows admin paths.
- Do NOT rely on hiding the URL alone; server-side authentication is the actual protection.


V12.1 LOCAL ADMIN CONFIGURATION
- A local .env file is included with the requested placeholder admin credentials.
- .env is included in .gitignore so it should not be committed to a repository.
- IMPORTANT: replace ADMIN_PASSWORD and ADMIN_KEY with strong random values before public launch.
- The browser-facing HTML/JS files do not contain these values.


V13 HOSTING/STYLING FIX
- Restored missing base layout CSS required by the premium theme.
- Keep the entire assets/ folder in GitHub; logo and product art depend on it.
- Do not upload .env to GitHub. Add ADMIN_USERNAME, ADMIN_PASSWORD, and ADMIN_KEY in Render Environment Variables.
- After replacing files in GitHub, Render should automatically redeploy.
