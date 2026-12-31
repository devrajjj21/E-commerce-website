const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync('shop.db');
db.exec(`
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY, name TEXT, description TEXT, price INTEGER, stock INTEGER CHECK(stock>=0), emoji TEXT);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), address TEXT, total INTEGER, status TEXT DEFAULT 'Placed', created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS order_items(order_id INTEGER REFERENCES orders(id), product_id INTEGER REFERENCES products(id), qty INTEGER, price INTEGER);
`);
if (!db.prepare('SELECT COUNT(*) n FROM products').get().n) {
  const add = db.prepare('INSERT INTO products(name,description,price,stock,emoji) VALUES(?,?,?,?,?)');
  [['Steel water bottle','Keeps drinks cold for 24 hours. 750 ml.',699,25,'🧴'],
   ['Ceramic mug','Hand-glazed, 350 ml, microwave safe.',349,40,'☕'],
   ['Canvas backpack','Fits a 15" laptop, with two side pockets.',1899,12,'🎒'],
   ['Desk plant','Low-light snake plant in a clay pot.',499,18,'🪴'],
   ['Notebook set','Three dotted A5 notebooks.',299,60,'📓'],
   ['Wireless headphones','Over-ear, 30 hour battery.',2999,8,'🎧']]
   .forEach(p => add.run(p[0], p[1], p[2] * 100, p[3], p[4]));   // prices stored in paise
}
module.exports = db;
