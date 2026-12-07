const grpc = require('@grpc/grpc-js');

function grpcErrorToHttp(err) {
  const code = err && err.code;
  const message = (err && err.details) || (err && err.message) || 'Service error';
  const map = {
    [grpc.status.INVALID_ARGUMENT]: 400,
    [grpc.status.NOT_FOUND]: 404,
    [grpc.status.ALREADY_EXISTS]: 409,
    [grpc.status.UNAUTHENTICATED]: 401,
    [grpc.status.PERMISSION_DENIED]: 403,
    [grpc.status.UNAVAILABLE]: 502,
    [grpc.status.DEADLINE_EXCEEDED]: 504,
  };
  return { status: map[code] || 502, body: { error: message } };
}

function unary(client, method, request, metadata) {
  return new Promise((resolve, reject) => {
    client[method](request, metadata || new grpc.Metadata(), (err, resp) => {
      if (err) return reject(err);
      resolve(resp);
    });
  });
}

module.exports = { grpcErrorToHttp, unary, grpc };
