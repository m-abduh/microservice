const fs = require('fs');
const path = require('path');
const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const db = require('./db');
const { withAuth } = require('./grpcAuth');
const logger = require('./logger');

const candidates = [
  process.env.PROTO_PATH,
  path.resolve(__dirname, '../proto/product.proto'),
  path.resolve(__dirname, '../../../proto/product.proto'),
].filter(Boolean);
const PROTO_PATH = candidates.find((p) => fs.existsSync(p)) || candidates[candidates.length - 1];
const packageDef = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});
const proto = grpc.loadPackageDefinition(packageDef).product;

function toProduct(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    price: Number(row.price),
    stock: Number(row.stock || 0),
    category_id: row.category_id ? Number(row.category_id) : 0,
    description: row.description || '',
    created_at: row.created_at,
  };
}

function listProducts(_call, callback) {
  const rows = db.prepare('SELECT * FROM products ORDER BY id DESC').all();
  callback(null, { products: rows.map(toProduct) });
}

function getProduct(call, callback) {
  const id = Number(call.request.id);
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!row) return callback({ code: grpc.status.NOT_FOUND, message: 'Product not found' });
  callback(null, toProduct(row));
}

function createProduct(call, callback) {
  const { name, price, stock, category_id, description } = call.request || {};
  if (!name || price === undefined || price === null) {
    return callback({ code: grpc.status.INVALID_ARGUMENT, message: 'name and price are required' });
  }
  const info = db.prepare('INSERT INTO products (name, price, stock, category_id, description) VALUES (?, ?, ?, ?, ?)')
    .run(name, Number(price), Number(stock || 0), category_id || null, description || null);
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(info.lastInsertRowid);
  callback(null, toProduct(row));
}

function updateProduct(call, callback) {
  const { id, name, price, stock, category_id, description } = call.request || {};
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(id));
  if (!existing) return callback({ code: grpc.status.NOT_FOUND, message: 'Product not found' });
  const next = {
    name: name || existing.name,
    price: (price !== undefined && price !== null) ? Number(price) : existing.price,
    stock: (stock !== undefined && stock !== null) ? Number(stock) : existing.stock,
    category_id: (category_id !== undefined && category_id !== null) ? (Number(category_id) || null) : existing.category_id,
    description: description !== undefined ? (description || null) : existing.description,
  };
  db.prepare('UPDATE products SET name=?, price=?, stock=?, category_id=?, description=? WHERE id=?')
    .run(next.name, next.price, next.stock, next.category_id, next.description, Number(id));
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(id));
  callback(null, toProduct(row));
}

function deleteProduct(call, callback) {
  const id = Number(call.request.id);
  const info = db.prepare('DELETE FROM products WHERE id = ?').run(id);
  if (info.changes === 0) return callback({ code: grpc.status.NOT_FOUND, message: 'Product not found' });
  callback(null, { deleted: true });
}

function startGrpcServer(port) {
  const server = new grpc.Server();
  server.addService(proto.ProductService.service, {
    ListProducts: withAuth(listProducts),
    GetProduct: withAuth(getProduct),
    CreateProduct: withAuth(createProduct),
    UpdateProduct: withAuth(updateProduct),
    DeleteProduct: withAuth(deleteProduct),
  });
  server.bindAsync(`0.0.0.0:${port}`, grpc.ServerCredentials.createInsecure(), (err) => {
    if (err) {
      logger.error({ err }, 'gRPC bind error');
      return;
    }
    logger.info({ port }, 'product-service gRPC listening');
  });
}

module.exports = { startGrpcServer };
