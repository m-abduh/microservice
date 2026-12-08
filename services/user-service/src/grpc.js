const fs = require('fs');
const path = require('path');
const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const db = require('./db');
const { withAuth } = require('./grpcAuth');
const logger = require('./logger');

const candidates = [
  process.env.PROTO_PATH,
  path.resolve(__dirname, '../proto/user.proto'),
  path.resolve(__dirname, '../../../proto/user.proto'),
].filter(Boolean);
const PROTO_PATH = candidates.find((p) => fs.existsSync(p)) || candidates[candidates.length - 1];
const packageDef = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});
const proto = grpc.loadPackageDefinition(packageDef).user;

function toUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone || '',
    address: row.address || '',
    created_at: row.created_at,
  };
}

function listUsers(_call, callback) {
  const rows = db.prepare('SELECT * FROM users ORDER BY id DESC').all();
  callback(null, { users: rows.map(toUser) });
}

function getUser(call, callback) {
  const id = Number(call.request.id);
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!row) return callback({ code: grpc.status.NOT_FOUND, message: 'User not found' });
  callback(null, toUser(row));
}

function createUser(call, callback) {
  const { name, email, phone, address } = call.request || {};
  if (!name || !email) return callback({ code: grpc.status.INVALID_ARGUMENT, message: 'name and email are required' });
  try {
    const info = db.prepare('INSERT INTO users (name, email, phone, address) VALUES (?, ?, ?, ?)')
      .run(name, email, phone || null, address || null);
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    callback(null, toUser(row));
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return callback({ code: grpc.status.ALREADY_EXISTS, message: 'Email already exists' });
    return callback({ code: grpc.status.INTERNAL, message: e.message });
  }
}

function updateUser(call, callback) {
  const { id, name, email, phone, address } = call.request || {};
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(id));
  if (!existing) return callback({ code: grpc.status.NOT_FOUND, message: 'User not found' });
  try {
    db.prepare('UPDATE users SET name=?, email=?, phone=?, address=? WHERE id=?')
      .run(name || existing.name, email || existing.email, phone ?? existing.phone, address ?? existing.address, Number(id));
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(id));
    callback(null, toUser(row));
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return callback({ code: grpc.status.ALREADY_EXISTS, message: 'Email already exists' });
    return callback({ code: grpc.status.INTERNAL, message: e.message });
  }
}

function deleteUser(call, callback) {
  const id = Number(call.request.id);
  const info = db.prepare('DELETE FROM users WHERE id = ?').run(id);
  if (info.changes === 0) return callback({ code: grpc.status.NOT_FOUND, message: 'User not found' });
  callback(null, { deleted: true });
}

function startGrpcServer(port) {
  const server = new grpc.Server();
  server.addService(proto.UserService.service, {
    ListUsers: withAuth(listUsers),
    GetUser: withAuth(getUser),
    CreateUser: withAuth(createUser),
    UpdateUser: withAuth(updateUser),
    DeleteUser: withAuth(deleteUser),
  });
  server.bindAsync(`0.0.0.0:${port}`, grpc.ServerCredentials.createInsecure(), (err) => {
    if (err) {
      logger.error({ err }, 'gRPC bind error');
      return;
    }
    logger.info({ port }, 'user-service gRPC listening');
  });
}

module.exports = { startGrpcServer };
