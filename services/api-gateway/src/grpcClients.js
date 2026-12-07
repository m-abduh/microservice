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

const opts = { keepCase: true, longs: String, enums: String, defaults: true, oneofs: true };
const load = (envKey, file, pkg) => grpc.loadPackageDefinition(protoLoader.loadSync(resolveProto(envKey, file), opts))[pkg];

const authProto = load('AUTH_PROTO_PATH', 'auth.proto', 'auth');
const userProto = load('USER_PROTO_PATH', 'user.proto', 'user');
const productProto = load('PRODUCT_PROTO_PATH', 'product.proto', 'product');
const categoryProto = load('CATEGORY_PROTO_PATH', 'category.proto', 'category');
const orderProto = load('ORDER_PROTO_PATH', 'order.proto', 'order');

const addr = (env, def) => process.env[env] || def;
const creds = grpc.credentials.createInsecure();

const authClient = new authProto.AuthService(addr('AUTH_GRPC_URL', 'localhost:50051'), creds);
const userClient = new userProto.UserService(addr('USER_GRPC_URL', 'localhost:50052'), creds);
const productClient = new productProto.ProductService(addr('PRODUCT_GRPC_URL', 'localhost:50053'), creds);
const categoryClient = new categoryProto.CategoryService(addr('CATEGORY_GRPC_URL', 'localhost:50055'), creds);
const orderClient = new orderProto.OrderService(addr('ORDER_GRPC_URL', 'localhost:50054'), creds);

module.exports = { authClient, userClient, productClient, categoryClient, orderClient };
