const logger = require('./logger');
const { startGrpcServer } = require('./grpc');

const PORT = process.env.PORT || 3004;
const GRPC_PORT = process.env.GRPC_PORT || 50054;

logger.info({ grpcPort: GRPC_PORT }, 'order-service starting');
startGrpcServer(GRPC_PORT);
logger.info({ port: PORT, note: 'REST disabled; use gRPC' }, 'order-service ready');
