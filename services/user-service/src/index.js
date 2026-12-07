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

const PORT = process.env.PORT || 3002;
const GRPC_PORT = process.env.GRPC_PORT || 50052;
const { startGrpcServer } = require('./grpc');

app.get('/health', (_req, res) => res.json({ ok: true, service: 'user-service' }));

app.get('/users', authRequired, (_req, res) => {
  const rows = db.prepare('SELECT * FROM users ORDER BY id DESC').all();
  res.json(rows);
});

app.get('/users/:id', authRequired, (req, res) => {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'User not found' });
  res.json(row);
});

app.post('/users', authRequired, (req, res) => {
  const { name, email, phone, address } = req.body || {};
  if (!name || !email) return res.status(400).json({ error: 'name and email are required' });
  try {
    const info = db.prepare('INSERT INTO users (name, email, phone, address) VALUES (?, ?, ?, ?)')
      .run(name, email, phone || null, address || null);
    res.status(201).json(db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid));
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(409).json({ error: 'Email already exists' });
    throw e;
  }
});

app.put('/users/:id', authRequired, (req, res) => {
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'User not found' });
  const { name, email, phone, address } = req.body || {};
  try {
    db.prepare('UPDATE users SET name=?, email=?, phone=?, address=? WHERE id=?')
      .run(name ?? existing.name, email ?? existing.email, phone ?? existing.phone, address ?? existing.address, req.params.id);
    res.json(db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id));
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(409).json({ error: 'Email already exists' });
    throw e;
  }
});

app.delete('/users/:id', authRequired, (req, res) => {
  const info = db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'User not found' });
  res.json({ deleted: true });
});

app.listen(PORT, () => {
  logger.info({ port: PORT, grpcPort: GRPC_PORT }, 'user-service REST listening');
  startGrpcServer(GRPC_PORT);
});
