const logger = require('./logger');
const { startGrpcServer } = require('./grpc');

const PORT = process.env.PORT || 3002;
const GRPC_PORT = process.env.GRPC_PORT || 50052;

logger.info({ grpcPort: GRPC_PORT }, 'user-service starting');
startGrpcServer(GRPC_PORT);
logger.info({ port: PORT, note: 'REST disabled; use gRPC' }, 'user-service ready');
