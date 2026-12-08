const fs = require('fs');
const path = require('path');
const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');

function resolveProto(envKey, filename) {
  const candidates = [
    process.env[envKey],
    path.resolve(__dirname, '../proto', filename),
    path.resolve(__dirname, '../../../proto', filename),
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || candidates[candidates.length - 1];
}

const USER_PROTO = resolveProto('USER_PROTO_PATH', 'user.proto');
const PRODUCT_PROTO = resolveProto('PRODUCT_PROTO_PATH', 'product.proto');
const opts = { keepCase: true, longs: String, enums: String, defaults: true, oneofs: true };

const userProto = grpc.loadPackageDefinition(protoLoader.loadSync(USER_PROTO, opts)).user;
const productProto = grpc.loadPackageDefinition(protoLoader.loadSync(PRODUCT_PROTO, opts)).product;

const USER_GRPC_URL = process.env.USER_GRPC_URL || 'localhost:50052';
const PRODUCT_GRPC_URL = process.env.PRODUCT_GRPC_URL || 'localhost:50053';

const userClient = new userProto.UserService(USER_GRPC_URL, grpc.credentials.createInsecure());
const productClient = new productProto.ProductService(PRODUCT_GRPC_URL, grpc.credentials.createInsecure());

function getUser(id, metadata) {
  return new Promise((resolve, reject) => {
    userClient.GetUser({ id: Number(id) }, metadata || new grpc.Metadata(), (err, resp) => {
      if (err) return reject(err);
      resolve(resp);
    });
  });
}

function getProduct(id, metadata) {
  return new Promise((resolve, reject) => {
    productClient.GetProduct({ id: Number(id) }, metadata || new grpc.Metadata(), (err, resp) => {
      if (err) return reject(err);
      resolve(resp);
    });
  });
}

module.exports = { getUser, getProduct };
