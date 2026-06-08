// backend/logger.js - with file logging enabled
import fs from 'fs';

const RESET = "\x1b[0m";
const DIM = "\x1b[2m";
const RED = "\x1b[31m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";
const BLUE = "\x1b[34m";
const CYAN = "\x1b[36m";

const levels = {
  info:  { color: BLUE,    label: "INFO " },
  warn:  { color: YELLOW,  label: "WARN " },
  error: { color: RED,     label: "ERROR" },
  debug: { color: CYAN,    label: "DEBUG" },
  http:  { color: GREEN,   label: " HTTP " },
};

function formatTime() {
  return new Date().toISOString().replace("T", " ").slice(0, 19);
}

function log(level, ...args) {
  const { color, label } = levels[level] || levels.info;
  const time = formatTime();
  const msg = args.map(x => typeof x === "object" ? JSON.stringify(x, null, 2) : x).join(" ");

  console.log(`${DIM}${time}${RESET} ${color}${label}${RESET} ${msg}`);

  // File logging - append to logs/combined.log
  if (!fs.existsSync('../logs')) fs.mkdirSync('../logs');
  fs.appendFileSync('../logs/combined.log', `${time} ${label} ${msg}\n`);
}

export const logger = {
  info:  (...args) => log("info",  ...args),
  warn:  (...args) => log("warn",  ...args),
  error: (...args) => log("error", ...args),
  debug: (...args) => log("debug", ...args),
  http:  (...args)  => log("http",  ...args),
};

export function requestLogger(req, res, next) {
  const start = Date.now();
  res.on("finish", () => {
    const duration = Date.now() - start;
    const status = res.statusCode;
    logger.http(`${req.method} ${req.originalUrl} ${status} ${duration}ms`);
  });
  next();
}