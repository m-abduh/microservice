const fs = require('fs');
const path = require('path');
const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');
const { JWT_SECRET } = require('./auth');
const logger = require('./logger');

function resolveProto() {
  const candidates = [
    process.env.PROTO_PATH,
    path.resolve(__dirname, '../proto/auth.proto'),
    path.resolve(__dirname, '../../../proto/auth.proto'),
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || candidates[candidates.length - 1];
}

const packageDef = protoLoader.loadSync(resolveProto(), {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});
const proto = grpc.loadPackageDefinition(packageDef).auth;

function register(call, callback) {
  const { name, email, password } = call.request || {};
  if (!name || !email || !password) {
    return callback({ code: grpc.status.INVALID_ARGUMENT, message: 'name, email, password are required' });
  }
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) return callback({ code: grpc.status.ALREADY_EXISTS, message: 'Email already registered' });
  const passwordHash = bcrypt.hashSync(password, 10);
  const info = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)').run(name, email, passwordHash);
  return callback(null, { user: { id: info.lastInsertRowid, name, email } });
}

function login(call, callback) {
  const { email, password } = call.request || {};
  if (!email || !password) {
    return callback({ code: grpc.status.INVALID_ARGUMENT, message: 'email and password are required' });
  }
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!row) return callback({ code: grpc.status.UNAUTHENTICATED, message: 'Invalid credentials' });
  const ok = bcrypt.compareSync(password, row.password_hash);
  if (!ok) return callback({ code: grpc.status.UNAUTHENTICATED, message: 'Invalid credentials' });
  const payload = { sub: row.id, email: row.email, name: row.name };
  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '8h' });
  return callback(null, { token, user: { id: row.id, name: row.name, email: row.email } });
}

function verify(call, callback) {
  // token passed via metadata 'authorization': 'Bearer <token>' or request is empty and gateway already validated.
  // Support metadata token for flexibility.
  const md = call.metadata.get('authorization');
  const header = md && md[0] ? String(md[0]) : '';
  const [type, token] = header.split(' ');
  if (type === 'Bearer' && token) {
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      return callback(null, { valid: true, sub: Number(payload.sub) || 0, email: payload.email || '', name: payload.name || '' });
    } catch {
      return callback({ code: grpc.status.UNAUTHENTICATED, message: 'Invalid or expired token' });
    }
  }
  // no token - treat as invalid
  return callback({ code: grpc.status.UNAUTHENTICATED, message: 'Missing or invalid Authorization metadata' });
}

function startGrpcServer(port) {
  const server = new grpc.Server();
  server.addService(proto.AuthService.service, { Register: register, Login: login, Verify: verify });
  server.bindAsync(`0.0.0.0:${port}`, grpc.ServerCredentials.createInsecure(), (err) => {
    if (err) {
      logger.error({ err }, 'gRPC bind error');
      return;
    }
    logger.info({ port }, 'auth-service gRPC listening');
  });
}

module.exports = { startGrpcServer };
