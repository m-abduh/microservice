const pino = require('pino');

const serviceName = process.env.SERVICE_NAME || process.env.OTEL_SERVICE_NAME || 'service';

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  base: { service: serviceName },
  formatters: {
    level(label) {
      return { level: label };
    },
  },
});

module.exports = logger;
