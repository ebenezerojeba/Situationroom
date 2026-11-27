import mongoose from 'mongoose';
import { ApiError } from '../utils/http.js';
import env from '../config/env.js';

export function notFoundHandler(req, res) {
  res.status(404).json({ error: { message: `Route not found: ${req.method} ${req.originalUrl}` } });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let status = 500;
  let message = 'An unexpected error occurred. The incident has been logged.';
  let details;

  if (err instanceof ApiError) {
    status = err.status;
    message = err.message;
    details = err.details;
  } else if (err instanceof mongoose.Error.ValidationError) {
    status = 400;
    message = 'Validation failed';
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400;
    message = `Invalid value for ${err.path}`;
  } else if (err?.code === 11000) {
    status = 409;
    message = `Duplicate record: ${Object.keys(err.keyValue || {}).join(', ') || 'unique field'} already exists`;
  } else if (err?.type === 'entity.too.large') {
    status = 413;
    message = 'Request payload is too large';
  } else if (err?.name === 'MulterError') {
    status = 400;
    message = err.message;
  }

  if (status >= 500) console.error('[error]', err);
  res.status(status).json({
    error: { message, ...(details ? { details } : {}), ...(env.NODE_ENV === 'development' && status >= 500 ? { debug: err.message } : {}) },
  });
}
