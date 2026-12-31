# Everyday Store
Needs Node.js 22.13 or newer (SQLite is built in).

    npm install
    npm start        # open http://localhost:3000

`shop.db` is created and seeded on first run. Delete it to reset.

Tables: users, sessions, products, orders, order_items.

API: POST /api/register, /api/login, /api/logout, /api/orders; GET /api/me, /api/products, /api/products/:id, /api/orders

Before going live: add HTTPS, set NODE_ENV=production, rate-limit login, add a payment gateway and an admin page.
