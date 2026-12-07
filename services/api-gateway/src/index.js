const express = require('express');
const cors = require('cors');
const pinoHttp = require('pino-http');
const { context, trace } = require('@opentelemetry/api');
const logger = require('./logger');

const app = express();
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';
app.use(cors({ origin: CORS_ORIGIN === '*' ? '*' : CORS_ORIGIN.split(',').map((s) => s.trim()) }));
app.use(express.json({ limit: '1mb' }));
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

const PORT = process.env.PORT || 3000;

const targets = {
  auth: process.env.AUTH_URL || 'http://localhost:3001',
  users: process.env.USER_SERVICE_URL || 'http://localhost:3002',
  products: process.env.PRODUCT_SERVICE_URL || 'http://localhost:3003',
  orders: process.env.ORDER_SERVICE_URL || 'http://localhost:3004',
  categories: process.env.CATEGORY_SERVICE_URL || 'http://localhost:3005',
};

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'api-gateway', targets });
});

function mount(prefix, target, { stripPrefix = false } = {}) {
  app.use(prefix, async (req, res) => {
    const suffix = req.originalUrl.slice(prefix.length) || '/';
    const forwardedPath = stripPrefix ? suffix : req.originalUrl;
    const url = `${target}${forwardedPath}`;
    const headers = {};
    if (req.headers.authorization) headers['authorization'] = req.headers.authorization;
    if (req.headers['content-type']) headers['content-type'] = req.headers['content-type'];

    const opts = { method: req.method, headers };
    if (!['GET', 'HEAD'].includes(req.method)) {
      opts.body = JSON.stringify(req.body ?? {});
    }

    try {
      const upstream = await fetch(url, opts);
      const text = await upstream.text();
      res.status(upstream.status);
      const ct = upstream.headers.get('content-type') || 'application/json';
      res.setHeader('content-type', ct);
      return res.send(text);
    } catch (err) {
      req.log.error({ err, target, url }, 'gateway proxy error');
      return res.status(502).json({ error: 'Bad gateway', detail: err.message, target });
    }
  });
}

// auth-service exposes /register, /login, /verify (no /auth prefix)
mount('/auth', targets.auth, { stripPrefix: true });
// resource services expose their own /users, /products, /orders, /categories routes
mount('/users', targets.users);
mount('/products', targets.products);
mount('/orders', targets.orders);
mount('/categories', targets.categories);

app.use((_req, res) => {
  res.status(404).json({
    error: 'Not found',
    routes: ['/auth/*', '/users/*', '/products/*', '/orders/*', '/categories/*', '/health'],
  });
});

app.listen(PORT, () => {
  logger.info({ port: PORT, targets }, 'api-gateway listening');
});

