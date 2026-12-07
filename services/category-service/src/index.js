const logger = require('./logger');
const { startGrpcServer } = require('./grpc');

const PORT = process.env.PORT || 3005;
const GRPC_PORT = process.env.GRPC_PORT || 50055;

logger.info({ grpcPort: GRPC_PORT }, 'category-service starting');
startGrpcServer(GRPC_PORT);
logger.info({ port: PORT, note: 'REST disabled; use gRPC' }, 'category-service ready');
