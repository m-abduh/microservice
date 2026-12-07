const express = require('express');
const cors = require('cors');
const pinoHttp = require('pino-http');
const { context, trace } = require('@opentelemetry/api');
const db = require('./db');
const { authRequired } = require('./auth');
const { startGrpcServer } = require('./grpc');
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

const PORT = process.env.PORT || 3003;
const GRPC_PORT = process.env.GRPC_PORT || 50053;

app.get('/health', (_req, res) => res.json({ ok: true, service: 'product-service' }));

app.get('/products', authRequired, (_req, res) => {
  res.json(db.prepare('SELECT * FROM products ORDER BY id DESC').all());
});

app.get('/products/:id', authRequired, (req, res) => {
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Product not found' });
  res.json(row);
});

app.post('/products', authRequired, (req, res) => {
  const { name, price, stock, categoryId, description } = req.body || {};
  if (!name || price === undefined || price === null) return res.status(400).json({ error: 'name and price are required' });
  const info = db.prepare('INSERT INTO products (name, price, stock, category_id, description) VALUES (?, ?, ?, ?, ?)')
    .run(name, Number(price), Number(stock || 0), categoryId ?? null, description || null);
  res.status(201).json(db.prepare('SELECT * FROM products WHERE id = ?').get(info.lastInsertRowid));
});

app.put('/products/:id', authRequired, (req, res) => {
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Product not found' });
  const { name, price, stock, categoryId, description } = req.body || {};
  db.prepare('UPDATE products SET name=?, price=?, stock=?, category_id=?, description=? WHERE id=?')
    .run(
      name ?? existing.name,
      price !== undefined ? Number(price) : existing.price,
      stock !== undefined ? Number(stock) : existing.stock,
      categoryId !== undefined ? categoryId : existing.category_id,
      description !== undefined ? description : existing.description,
      req.params.id
    );
  res.json(db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id));
});

app.delete('/products/:id', authRequired, (req, res) => {
  const info = db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Product not found' });
  res.json({ deleted: true });
});

app.listen(PORT, () => {
  logger.info({ port: PORT, grpcPort: GRPC_PORT }, 'product-service REST listening');
  startGrpcServer(GRPC_PORT);
});
