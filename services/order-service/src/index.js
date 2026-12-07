const express = require('express');
const cors = require('cors');
const db = require('./db');
const { authRequired } = require('./auth');

const app = express();
app.use(cors());
app.use(express.json());
const PORT = process.env.PORT || 3004;
const USER_SERVICE_URL = process.env.USER_SERVICE_URL || 'http://localhost:3002';
const PRODUCT_SERVICE_URL = process.env.PRODUCT_SERVICE_URL || 'http://localhost:3003';

async function fetchJson(url, token) {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) return null;
  return res.json();
}

app.get('/health', (_req, res) => res.json({ ok: true, service: 'order-service' }));

app.get('/orders', authRequired, (_req, res) => {
  res.json(db.prepare('SELECT * FROM orders ORDER BY id DESC').all());
});

app.get('/orders/:id', authRequired, (req, res) => {
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Order not found' });
  res.json(row);
});

app.post('/orders', authRequired, async (req, res) => {
  const { userId, productId, quantity } = req.body || {};
  if (!userId || !productId || !quantity) return res.status(400).json({ error: 'userId, productId, quantity are required' });
  const token = (req.headers.authorization || '').split(' ')[1];
  try {
    const [user, product] = await Promise.all([
      fetchJson(`${USER_SERVICE_URL}/users/${userId}`, token),
      fetchJson(`${PRODUCT_SERVICE_URL}/products/${productId}`, token)
    ]);
    if (!user) return res.status(400).json({ error: 'Invalid userId (not found in user-service)' });
    if (!product) return res.status(400).json({ error: 'Invalid productId (not found in product-service)' });
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) return res.status(400).json({ error: 'quantity must be > 0' });
    const total = Number(product.price) * qty;
    const info = db.prepare('INSERT INTO orders (user_id, product_id, quantity, total, status) VALUES (?, ?, ?, ?, ?)')
      .run(Number(userId), Number(productId), qty, total, 'pending');
    res.status(201).json(db.prepare('SELECT * FROM orders WHERE id = ?').get(info.lastInsertRowid));
  } catch (err) {
    return res.status(502).json({ error: 'Failed to validate user/product', detail: err.message });
  }
});

app.put('/orders/:id', authRequired, async (req, res) => {
  const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Order not found' });
  const { status, quantity } = req.body || {};
  let total = existing.total;
  let qty = existing.quantity;
  if (quantity !== undefined) {
    qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) return res.status(400).json({ error: 'quantity must be > 0' });
    const token = (req.headers.authorization || '').split(' ')[1];
    const product = await fetchJson(`${PRODUCT_SERVICE_URL}/products/${existing.product_id}`, token);
    if (product) total = Number(product.price) * qty;
    else total = (existing.total / existing.quantity) * qty;
  }
  db.prepare('UPDATE orders SET status=?, quantity=?, total=? WHERE id=?')
    .run(status ?? existing.status, qty, total, req.params.id);
  res.json(db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id));
});

app.delete('/orders/:id', authRequired, (req, res) => {
  const info = db.prepare('DELETE FROM orders WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Order not found' });
  res.json({ deleted: true });
});

app.listen(PORT, () => console.log(`order-service listening on http://localhost:${PORT}`));
