const logger = require('./logger');
const { startGrpcServer } = require('./grpc');

const PORT = process.env.PORT || 3003;
const GRPC_PORT = process.env.GRPC_PORT || 50053;

logger.info({ grpcPort: GRPC_PORT }, 'product-service starting');
startGrpcServer(GRPC_PORT);
logger.info({ port: PORT, note: 'REST disabled; use gRPC' }, 'product-service ready');
