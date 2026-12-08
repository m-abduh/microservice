const fs = require('fs');
const path = require('path');
const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const db = require('./db');
const { getUser, getProduct } = require('./grpcClients');
const { withAuth } = require('./grpcAuth');
const logger = require('./logger');

const candidates = [
  process.env.PROTO_PATH,
  path.resolve(__dirname, '../proto/order.proto'),
  path.resolve(__dirname, '../../../proto/order.proto'),
].filter(Boolean);
const PROTO_PATH = candidates.find((p) => fs.existsSync(p)) || candidates[candidates.length - 1];
const packageDef = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});
const proto = grpc.loadPackageDefinition(packageDef).order;

function toOrder(row) {
  if (!row) return null;
  return { id: row.id, user_id: row.user_id, product_id: row.product_id, quantity: row.quantity, total: Number(row.total), status: row.status, created_at: row.created_at };
}

function listOrders(_call, callback) {
  const rows = db.prepare('SELECT * FROM orders ORDER BY id DESC').all();
  callback(null, { orders: rows.map(toOrder) });
}

function getOrder(call, callback) {
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(Number(call.request.id));
  if (!row) return callback({ code: grpc.status.NOT_FOUND, message: 'Order not found' });
  callback(null, toOrder(row));
}

async function createOrder(call, callback) {
  const { user_id, product_id, quantity } = call.request || {};
  if (!user_id || !product_id || !quantity) return callback({ code: grpc.status.INVALID_ARGUMENT, message: 'user_id, product_id, quantity are required' });
  try {
    const [user, product] = await Promise.all([getUser(user_id, call.metadata), getProduct(product_id, call.metadata)]);
    if (!user || !user.id) return callback({ code: grpc.status.INVALID_ARGUMENT, message: 'Invalid user_id (not found in user-service)' });
    if (!product || !product.id) return callback({ code: grpc.status.INVALID_ARGUMENT, message: 'Invalid product_id (not found in product-service)' });
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) return callback({ code: grpc.status.INVALID_ARGUMENT, message: 'quantity must be > 0' });
    const total = Number(product.price) * qty;
    const info = db.prepare('INSERT INTO orders (user_id, product_id, quantity, total, status) VALUES (?, ?, ?, ?, ?)')
      .run(Number(user_id), Number(product_id), qty, total, 'pending');
    const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(info.lastInsertRowid);
    callback(null, toOrder(row));
  } catch (err) {
    const code = err && err.code;
    if (code === 5) return callback({ code: grpc.status.INVALID_ARGUMENT, message: 'Invalid user_id or product_id (not found)' });
    logger.error({ err, msg: err.message }, 'order create error');
    return callback({ code: grpc.status.UNAVAILABLE, message: `Failed to validate user/product via gRPC: ${err.message}` });
  }
}

async function updateOrder(call, callback) {
  const { id, quantity, status } = call.request || {};
  const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(Number(id));
  if (!existing) return callback({ code: grpc.status.NOT_FOUND, message: 'Order not found' });
  let total = existing.total;
  let qty = existing.quantity;
  if (quantity !== undefined && quantity !== 0) {
    qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) return callback({ code: grpc.status.INVALID_ARGUMENT, message: 'quantity must be > 0' });
    try {
      const product = await getProduct(existing.product_id, call.metadata);
      total = Number(product.price) * qty;
    } catch {
      total = (existing.total / existing.quantity) * qty;
    }
  }
  db.prepare('UPDATE orders SET status=?, quantity=?, total=? WHERE id=?')
    .run(status || existing.status, qty, total, Number(id));
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(Number(id));
  callback(null, toOrder(row));
}

function deleteOrder(call, callback) {
  const id = Number(call.request.id);
  const info = db.prepare('DELETE FROM orders WHERE id = ?').run(id);
  if (info.changes === 0) return callback({ code: grpc.status.NOT_FOUND, message: 'Order not found' });
  callback(null, { deleted: true });
}

function startGrpcServer(port) {
  const server = new grpc.Server();
  server.addService(proto.OrderService.service, {
    ListOrders: withAuth(listOrders),
    GetOrder: withAuth(getOrder),
    CreateOrder: withAuth(createOrder),
    UpdateOrder: withAuth(updateOrder),
    DeleteOrder: withAuth(deleteOrder),
  });
  server.bindAsync(`0.0.0.0:${port}`, grpc.ServerCredentials.createInsecure(), (err) => {
    if (err) { logger.error({ err }, 'gRPC bind error'); return; }
    logger.info({ port }, 'order-service gRPC listening');
  });
}

module.exports = { startGrpcServer };
