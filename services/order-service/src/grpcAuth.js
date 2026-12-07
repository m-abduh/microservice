const grpc = require('@grpc/grpc-js');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

function requireAuth(call) {
  const md = call.metadata.get('authorization');
  const header = md && md[0] ? String(md[0]) : '';
  const [type, token] = header.split(' ');
  if (type !== 'Bearer' || !token) {
    const err = { code: grpc.status.UNAUTHENTICATED, message: 'Missing or invalid Authorization metadata' };
    throw err;
  }
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    const err = { code: grpc.status.UNAUTHENTICATED, message: 'Invalid or expired token' };
    throw err;
  }
}

function withAuth(handler) {
  return (call, callback) => {
    try {
      call.user = requireAuth(call);
      return handler(call, callback);
    } catch (err) {
      if (err && err.code !== undefined) return callback(err);
      return callback({ code: grpc.status.INTERNAL, message: err.message || 'Internal error' });
    }
  };
}

module.exports = { requireAuth, withAuth };
