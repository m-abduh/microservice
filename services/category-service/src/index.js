const express = require('express');
const cors = require('cors');
const pinoHttp = require('pino-http');
const { context, trace } = require('@opentelemetry/api');
const db = require('./db');
const { authRequired } = require('./auth');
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

const PORT = process.env.PORT || 3005;

app.get('/health', (_req, res) => res.json({ ok: true, service: 'category-service' }));

app.get('/categories', authRequired, (_req, res) => {
  res.json(db.prepare('SELECT * FROM categories ORDER BY id DESC').all());
});

app.get('/categories/:id', authRequired, (req, res) => {
  const row = db.prepare('SELECT * FROM categories WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Category not found' });
  res.json(row);
});

app.post('/categories', authRequired, (req, res) => {
  const { name, description } = req.body || {};
  if (!name) return res.status(400).json({ error: 'name is required' });
  try {
    const info = db.prepare('INSERT INTO categories (name, description) VALUES (?, ?)').run(name, description || null);
    res.status(201).json(db.prepare('SELECT * FROM categories WHERE id = ?').get(info.lastInsertRowid));
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(409).json({ error: 'Category name already exists' });
    throw e;
  }
});

app.put('/categories/:id', authRequired, (req, res) => {
  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Category not found' });
  const { name, description } = req.body || {};
  try {
    db.prepare('UPDATE categories SET name=?, description=? WHERE id=?')
      .run(name ?? existing.name, description ?? existing.description, req.params.id);
    res.json(db.prepare('SELECT * FROM categories WHERE id = ?').get(req.params.id));
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(409).json({ error: 'Category name already exists' });
    throw e;
  }
});

app.delete('/categories/:id', authRequired, (req, res) => {
  const info = db.prepare('DELETE FROM categories WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Category not found' });
  res.json({ deleted: true });
});

app.listen(PORT, () => logger.info({ port: PORT }, 'category-service listening'));
