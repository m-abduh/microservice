const express = require('express');
const cors = require('cors');
const pinoHttp = require('pino-http');
const { context, trace } = require('@opentelemetry/api');
const db = require('./db');
const { authRequired } = require('./auth');
const { getUser, getProduct } = require('./grpcClients');
const logger = require('./logger');

const app = express();
app.use(cors());
app.use(express.json());
app.use(
  pinoHttp({
    logger,
    customProps() {
      const span = trace.getSpan(context.active());
      if (!span) return {};
      const sc = span.spanContext();
      return { trace_id: sc.traceId, span_id: sc.spanId };
    },
  })
);

const PORT = process.env.PORT || 3004;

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
  try {
    const [user, product] = await Promise.all([getUser(userId), getProduct(productId)]);
    if (!user || !user.id) return res.status(400).json({ error: 'Invalid userId (not found in user-service)' });
    if (!product || !product.id) return res.status(400).json({ error: 'Invalid productId (not found in product-service)' });
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) return res.status(400).json({ error: 'quantity must be > 0' });
    const total = Number(product.price) * qty;
    const info = db.prepare('INSERT INTO orders (user_id, product_id, quantity, total, status) VALUES (?, ?, ?, ?, ?)')
      .run(Number(userId), Number(productId), qty, total, 'pending');
    res.status(201).json(db.prepare('SELECT * FROM orders WHERE id = ?').get(info.lastInsertRowid));
  } catch (err) {
    const code = err && err.code;
    // gRPC NOT_FOUND = 5
    if (code === 5) return res.status(400).json({ error: 'Invalid userId or productId (not found)', detail: err.message });
    req.log.error({ err }, 'order create failed');
    return res.status(502).json({ error: 'Failed to validate user/product via gRPC', detail: err.message });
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
    try {
      const product = await getProduct(existing.product_id);
      total = Number(product.price) * qty;
    } catch {
      total = (existing.total / existing.quantity) * qty;
    }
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

app.listen(PORT, () => logger.info({ port: PORT }, 'order-service REST listening'));
