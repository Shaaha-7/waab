import pino from 'pino';

/** Structured JSON logs. Secrets are redacted before they reach any sink. */
export function createLogger(level: string) {
  return pino({
    level,
    base: { service: 'waab-api' },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]', '*.password', '*.passwordHash', '*.signature', '*.photos'],
      censor: '[redacted]',
    },
  });
}

export type Logger = ReturnType<typeof createLogger>;
