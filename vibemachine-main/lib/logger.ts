const LOG_PREFIX = 'VmConsoleLog';

const levelPriority = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
} as const;

type LogLevel = keyof typeof levelPriority;

const getMinimumLevel = (): LogLevel => {
  const raw = process.env.EXPO_PUBLIC_LOG_LEVEL?.toLowerCase();
  if (!raw) {
    return 'debug';
  }

  if (raw === 'debug' || raw === 'info' || raw === 'warn' || raw === 'error') {
    return raw;
  }

  return 'debug';
};

let minimumLevel = getMinimumLevel();

const shouldLog = (level: LogLevel) => levelPriority[level] >= levelPriority[minimumLevel];

const emit = (level: LogLevel, message: string, ...args: unknown[]) => {
  if (!shouldLog(level)) {
    return;
  }

  const timestamp = new Date().toISOString();
  const prefix = `[${LOG_PREFIX}][${level.toUpperCase()}][${timestamp}]`;

  switch (level) {
    case 'debug':
      console.debug(prefix, message, ...args);
      break;
    case 'info':
      console.info(prefix, message, ...args);
      break;
    case 'warn':
      console.warn(prefix, message, ...args);
      break;
    case 'error':
      console.error(prefix, message, ...args);
      break;
    default:
      console.log(prefix, message, ...args);
      break;
  }
};

export const log = {
  setLevel(level: LogLevel) {
    minimumLevel = level;
  },
  debug(message: string, ...args: unknown[]) {
    emit('debug', message, ...args);
  },
  info(message: string, ...args: unknown[]) {
    emit('info', message, ...args);
  },
  warn(message: string, ...args: unknown[]) {
    emit('warn', message, ...args);
  },
  error(message: string, ...args: unknown[]) {
    emit('error', message, ...args);
  },
};

export type Logger = typeof log;
