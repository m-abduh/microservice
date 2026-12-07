const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pinoHttp = require('pino-http');
const { context, trace } = require('@opentelemetry/api');
const db = require('./db');
const { authRequired, JWT_SECRET } = require('./auth');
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

const PORT = process.env.PORT || 3001;

app.get('/health', (_req, res) => res.json({ ok: true, service: 'auth-service' }));

app.post('/register', (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'name, email, password are required' });
  }
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) return res.status(409).json({ error: 'Email already registered' });
  const passwordHash = bcrypt.hashSync(password, 10);
  const info = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)').run(name, email, passwordHash);
  const user = { id: info.lastInsertRowid, name, email };
  return res.status(201).json({ user });
});

app.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'email and password are required' });
  }
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!row) return res.status(401).json({ error: 'Invalid credentials' });
  const ok = bcrypt.compareSync(password, row.password_hash);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });
  const payload = { sub: row.id, email: row.email, name: row.name };
  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '8h' });
  return res.json({ token, user: { id: row.id, name: row.name, email: row.email } });
});

app.get('/verify', authRequired, (req, res) => {
  return res.json({ valid: true, user: req.user });
});

app.listen(PORT, () => {
  logger.info({ port: PORT }, 'auth-service listening');
});
