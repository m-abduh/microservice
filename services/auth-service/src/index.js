const logger = require('./logger');
const { startGrpcServer } = require('./grpc');

const PORT = process.env.PORT || 3001;
const GRPC_PORT = process.env.GRPC_PORT || 50051;

logger.info({ grpcPort: GRPC_PORT }, 'auth-service starting');
startGrpcServer(GRPC_PORT);
logger.info({ port: PORT, note: 'REST disabled; use gRPC' }, 'auth-service ready');
