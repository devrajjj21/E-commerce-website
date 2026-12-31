const express = require('express');
const crypto = require('node:crypto');
const db = require('./db');
const app = express();
app.use(express.json());
app.use(express.static('public'));

const WEEK = 7 * 864e5;
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString('hex');
const token = req => (req.headers.cookie || '').match(/(?:^|; )sid=([a-f0-9]+)/)?.[1] || '';
const currentUser = req => db.prepare(`SELECT u.id,u.name,u.email FROM sessions s JOIN users u ON u.id=s.user_id
  WHERE s.token=? AND s.expires>?`).get(token(req), Date.now());
const auth = (req, res, next) => (req.user = currentUser(req)) ? next() : res.status(401).json({ error: 'Please log in.' });
const fail = (res, msg, code = 400) => res.status(code).json({ error: msg });

function startSession(res, user) {
  const t = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(t, user.id, Date.now() + WEEK);
  res.cookie('sid', t, { httpOnly: true, sameSite: 'strict', maxAge: WEEK, secure: process.env.NODE_ENV === 'production' });
  res.json({ name: user.name, email: user.email });
}

app.post('/api/register', (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!name || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8)
    return fail(res, 'Enter a name, a valid email and a password of 8+ characters.');
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) return fail(res, 'That email is already registered.');
  const salt = crypto.randomBytes(16).toString('hex');
  const r = db.prepare('INSERT INTO users(name,email,salt,hash) VALUES(?,?,?,?)').run(name, email, salt, hashPw(password, salt));
  startSession(res, { id: r.lastInsertRowid, name, email });
});

app.post('/api/login', (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE email=?').get(String(req.body.email || '').trim().toLowerCase());
  if (!u || !crypto.timingSafeEqual(Buffer.from(u.hash), Buffer.from(hashPw(String(req.body.password || ''), u.salt))))
    return fail(res, 'Wrong email or password.', 401);
  startSession(res, u);
});

app.post('/api/logout', (req, res) => {
  db.prepare('DELETE FROM sessions WHERE token=?').run(token(req));
  res.clearCookie('sid').json({});
});

app.get('/api/me', (req, res) => res.json(currentUser(req) || null));
app.get('/api/products', (req, res) => res.json(db.prepare('SELECT * FROM products').all()));
app.get('/api/products/:id', (req, res) => {
  const p = db.prepare('SELECT * FROM products WHERE id=?').get(Number(req.params.id));
  p ? res.json(p) : fail(res, 'Product not found.', 404);
});

app.post('/api/orders', auth, (req, res) => {
  const address = String(req.body.address || '').trim();
  const items = req.body.items;
  if (address.length < 10) return fail(res, 'Enter your full delivery address.');
  if (!Array.isArray(items) || !items.length) return fail(res, 'Your cart is empty.');
  db.exec('BEGIN');
  try {
    let total = 0;
    const orderId = db.prepare('INSERT INTO orders(user_id,address,total) VALUES(?,?,0)').run(req.user.id, address).lastInsertRowid;
    for (const item of items) {
      const id = Number(item?.id), qty = Number(item?.qty);
      const p = db.prepare('SELECT * FROM products WHERE id=?').get(id);
      if (!p || !Number.isInteger(qty) || qty < 1) throw new Error('Invalid item in cart.');
      // the stock test and the decrement happen in one statement
      if (!db.prepare('UPDATE products SET stock=stock-? WHERE id=? AND stock>=?').run(qty, id, qty).changes)
        throw new Error(`Not enough stock for ${p.name}.`);
      db.prepare('INSERT INTO order_items VALUES(?,?,?,?)').run(orderId, id, qty, p.price);
      total += p.price * qty;   // price comes from the database, never the browser
    }
    db.prepare('UPDATE orders SET total=? WHERE id=?').run(total, orderId);
    db.exec('COMMIT');
    res.json({ id: Number(orderId) });
  } catch (e) {
    db.exec('ROLLBACK');
    fail(res, e.message);
  }
});

app.get('/api/orders', auth, (req, res) => {
  const items = db.prepare('SELECT p.name,i.qty FROM order_items i JOIN products p ON p.id=i.product_id WHERE i.order_id=?');
  res.json(db.prepare('SELECT * FROM orders WHERE user_id=? ORDER BY id DESC').all(req.user.id)
    .map(o => ({ ...o, items: items.all(o.id) })));
});

app.listen(3000, () => console.log('Shop running at http://localhost:3000'));
