const fs = require('fs');
const path = require('path');
const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const db = require('./db');
const { withAuth } = require('./grpcAuth');
const logger = require('./logger');

const candidates = [
  process.env.PROTO_PATH,
  path.resolve(__dirname, '../proto/category.proto'),
  path.resolve(__dirname, '../../../proto/category.proto'),
].filter(Boolean);
const PROTO_PATH = candidates.find((p) => fs.existsSync(p)) || candidates[candidates.length - 1];
const packageDef = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});
const proto = grpc.loadPackageDefinition(packageDef).category;

function toCategory(row) {
  if (!row) return null;
  return { id: row.id, name: row.name, description: row.description || '', created_at: row.created_at };
}

function listCategories(_call, callback) {
  const rows = db.prepare('SELECT * FROM categories ORDER BY id DESC').all();
  callback(null, { categories: rows.map(toCategory) });
}

function getCategory(call, callback) {
  const row = db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(call.request.id));
  if (!row) return callback({ code: grpc.status.NOT_FOUND, message: 'Category not found' });
  callback(null, toCategory(row));
}

function createCategory(call, callback) {
  const { name, description } = call.request || {};
  if (!name) return callback({ code: grpc.status.INVALID_ARGUMENT, message: 'name is required' });
  try {
    const info = db.prepare('INSERT INTO categories (name, description) VALUES (?, ?)').run(name, description || null);
    const row = db.prepare('SELECT * FROM categories WHERE id = ?').get(info.lastInsertRowid);
    callback(null, toCategory(row));
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return callback({ code: grpc.status.ALREADY_EXISTS, message: 'Category name already exists' });
    return callback({ code: grpc.status.INTERNAL, message: e.message });
  }
}

function updateCategory(call, callback) {
  const { id, name, description } = call.request || {};
  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(id));
  if (!existing) return callback({ code: grpc.status.NOT_FOUND, message: 'Category not found' });
  try {
    db.prepare('UPDATE categories SET name=?, description=? WHERE id=?')
      .run(name || existing.name, description !== undefined ? description : existing.description, Number(id));
    const row = db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(id));
    callback(null, toCategory(row));
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return callback({ code: grpc.status.ALREADY_EXISTS, message: 'Category name already exists' });
    return callback({ code: grpc.status.INTERNAL, message: e.message });
  }
}

function deleteCategory(call, callback) {
  const id = Number(call.request.id);
  const info = db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  if (info.changes === 0) return callback({ code: grpc.status.NOT_FOUND, message: 'Category not found' });
  callback(null, { deleted: true });
}

function startGrpcServer(port) {
  const server = new grpc.Server();
  server.addService(proto.CategoryService.service, {
    ListCategories: withAuth(listCategories),
    GetCategory: withAuth(getCategory),
    CreateCategory: withAuth(createCategory),
    UpdateCategory: withAuth(updateCategory),
    DeleteCategory: withAuth(deleteCategory),
  });
  server.bindAsync(`0.0.0.0:${port}`, grpc.ServerCredentials.createInsecure(), (err) => {
    if (err) { logger.error({ err }, 'gRPC bind error'); return; }
    logger.info({ port }, 'category-service gRPC listening');
  });
}

module.exports = { startGrpcServer };
