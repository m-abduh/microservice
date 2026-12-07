const fs = require('fs');
const path = require('path');
const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');
const db = require('./db');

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

function getUser(call, callback) {
  const id = Number(call.request.id);
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!row) {
    return callback({
      code: grpc.status.NOT_FOUND,
      message: 'User not found',
    });
  }
  return callback(null, {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone || '',
    address: row.address || '',
    created_at: row.created_at,
  });
}

function startGrpcServer(port) {
  const server = new grpc.Server();
  server.addService(proto.UserService.service, { GetUser: getUser });
  server.bindAsync(`0.0.0.0:${port}`, grpc.ServerCredentials.createInsecure(), (err) => {
    if (err) {
      console.error('gRPC bind error:', err);
      return;
    }
    console.log(`user-service gRPC listening on 0.0.0.0:${port}`);
  });
}

module.exports = { startGrpcServer };
