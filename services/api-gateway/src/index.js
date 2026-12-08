const express = require('express');
const cors = require('cors');
const pinoHttp = require('pino-http');
const { context, trace } = require('@opentelemetry/api');
const logger = require('./logger');
const { grpcErrorToHttp, unary, grpc } = require('./grpcHelpers');
const { authClient, userClient, productClient, categoryClient, orderClient } = require('./grpcClients');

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

function metaFromReq(req) {
  const md = new grpc.Metadata();
  if (req.headers.authorization) md.set('authorization', req.headers.authorization);
  return md;
}

async function handle(res, fn) {
  try {
    const result = await fn();
    return res.json(result);
  } catch (err) {
    const { status, body } = grpcErrorToHttp(err);
    return res.status(status).json(body);
  }
}

app.get('/health', async (_req, res) => {
  res.json({
    ok: true,
    service: 'api-gateway',
    mode: 'grpc',
    targets: {
      auth: process.env.AUTH_GRPC_URL || 'localhost:50051',
      users: process.env.USER_GRPC_URL || 'localhost:50052',
      products: process.env.PRODUCT_GRPC_URL || 'localhost:50053',
      orders: process.env.ORDER_GRPC_URL || 'localhost:50054',
      categories: process.env.CATEGORY_GRPC_URL || 'localhost:50055',
    },
  });
});

// Auth (public)
app.post('/auth/register', async (req, res) => {
  try {
    const result = await unary(authClient, 'Register', req.body || {});
    return res.status(201).json(result);
  } catch (err) {
    const { status, body } = grpcErrorToHttp(err);
    return res.status(status).json(body);
  }
});
app.post('/auth/login', (req, res) => handle(res, () => unary(authClient, 'Login', req.body || {})));
app.get('/auth/verify', (req, res) => handle(res, () => unary(authClient, 'Verify', {}, metaFromReq(req))));

// Users
app.get('/users', (req, res) => handle(res, async () => (await unary(userClient, 'ListUsers', {}, metaFromReq(req))).users || []));
app.get('/users/:id', (req, res) => handle(res, () => unary(userClient, 'GetUser', { id: Number(req.params.id) }, metaFromReq(req))));
app.post('/users', async (req, res) => {
  try { return res.status(201).json(await unary(userClient, 'CreateUser', req.body || {}, metaFromReq(req))); }
  catch (err) { const { status, body } = grpcErrorToHttp(err); return res.status(status).json(body); }
});
app.put('/users/:id', (req, res) => handle(res, async () => {
  const id = Number(req.params.id);
  const existing = await unary(userClient, 'GetUser', { id }, metaFromReq(req));
  const b = req.body || {};
  return unary(userClient, 'UpdateUser', {
    id,
    name: b.name ?? existing.name,
    email: b.email ?? existing.email,
    phone: b.phone ?? existing.phone ?? '',
    address: b.address ?? existing.address ?? '',
  }, metaFromReq(req));
}));
app.delete('/users/:id', (req, res) => handle(res, () => unary(userClient, 'DeleteUser', { id: Number(req.params.id) }, metaFromReq(req))));

// Products
app.get('/products', (req, res) => handle(res, async () => (await unary(productClient, 'ListProducts', {}, metaFromReq(req))).products || []));
app.get('/products/:id', (req, res) => handle(res, () => unary(productClient, 'GetProduct', { id: Number(req.params.id) }, metaFromReq(req))));
app.post('/products', async (req, res) => {
  try {
    const b = req.body || {};
    if (!b.name || b.price === undefined || b.price === null) return res.status(400).json({ error: 'name and price are required' });
    return res.status(201).json(await unary(productClient, 'CreateProduct', {
      name: b.name || '',
      price: Number(b.price),
      stock: b.stock !== undefined ? Number(b.stock) : 0,
      category_id: Number(b.categoryId ?? b.category_id ?? 0),
      description: b.description || ''
    }, metaFromReq(req)));
  } catch (err) { const { status, body } = grpcErrorToHttp(err); return res.status(status).json(body); }
});
app.put('/products/:id', (req, res) => handle(res, async () => {
  const id = Number(req.params.id);
  const existing = await unary(productClient, 'GetProduct', { id }, metaFromReq(req));
  const b = req.body || {};
  return unary(productClient, 'UpdateProduct', {
    id,
    name: b.name ?? existing.name,
    price: b.price !== undefined ? Number(b.price) : Number(existing.price),
    stock: b.stock !== undefined ? Number(b.stock) : Number(existing.stock),
    category_id: (b.categoryId !== undefined || b.category_id !== undefined) ? Number(b.categoryId ?? b.category_id ?? 0) : Number(existing.category_id || 0),
    description: b.description !== undefined ? b.description : (existing.description || ''),
  }, metaFromReq(req));
}));
app.delete('/products/:id', (req, res) => handle(res, () => unary(productClient, 'DeleteProduct', { id: Number(req.params.id) }, metaFromReq(req))));

// Categories
app.get('/categories', (req, res) => handle(res, async () => (await unary(categoryClient, 'ListCategories', {}, metaFromReq(req))).categories || []));
app.get('/categories/:id', (req, res) => handle(res, () => unary(categoryClient, 'GetCategory', { id: Number(req.params.id) }, metaFromReq(req))));
app.post('/categories', async (req, res) => {
  try { return res.status(201).json(await unary(categoryClient, 'CreateCategory', req.body || {}, metaFromReq(req))); }
  catch (err) { const { status, body } = grpcErrorToHttp(err); return res.status(status).json(body); }
});
app.put('/categories/:id', (req, res) => handle(res, async () => {
  const id = Number(req.params.id);
  const existing = await unary(categoryClient, 'GetCategory', { id }, metaFromReq(req));
  const b = req.body || {};
  return unary(categoryClient, 'UpdateCategory', {
    id,
    name: b.name ?? existing.name,
    description: b.description !== undefined ? b.description : (existing.description || ''),
  }, metaFromReq(req));
}));
app.delete('/categories/:id', (req, res) => handle(res, () => unary(categoryClient, 'DeleteCategory', { id: Number(req.params.id) }, metaFromReq(req))));

// Orders
app.get('/orders', (req, res) => handle(res, async () => (await unary(orderClient, 'ListOrders', {}, metaFromReq(req))).orders || []));
app.get('/orders/:id', (req, res) => handle(res, () => unary(orderClient, 'GetOrder', { id: Number(req.params.id) }, metaFromReq(req))));
app.post('/orders', async (req, res) => {
  try {
    const b = req.body || {};
    const user_id = Number(b.userId ?? b.user_id);
    const product_id = Number(b.productId ?? b.product_id);
    const quantity = Number(b.quantity);
    if (!user_id || !product_id || !quantity) return res.status(400).json({ error: 'userId, productId, quantity are required' });
    return res.status(201).json(await unary(orderClient, 'CreateOrder', { user_id, product_id, quantity }, metaFromReq(req)));
  } catch (err) { const { status, body } = grpcErrorToHttp(err); return res.status(status).json(body); }
});
app.put('/orders/:id', (req, res) => handle(res, async () => {
  const id = Number(req.params.id);
  const existing = await unary(orderClient, 'GetOrder', { id }, metaFromReq(req));
  const b = req.body || {};
  return unary(orderClient, 'UpdateOrder', {
    id,
    quantity: b.quantity !== undefined ? Number(b.quantity) : Number(existing.quantity),
    status: b.status !== undefined ? b.status : (existing.status || ''),
  }, metaFromReq(req));
}));
app.delete('/orders/:id', (req, res) => handle(res, () => unary(orderClient, 'DeleteOrder', { id: Number(req.params.id) }, metaFromReq(req))));

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found', routes: ['/auth/*', '/users/*', '/products/*', '/orders/*', '/categories/*', '/health'] });
});

app.listen(PORT, () => {
  logger.info({ port: PORT }, 'api-gateway (REST->gRPC) listening');
});
