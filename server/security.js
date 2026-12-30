import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';

export function getAllowedOrigins() {
  return (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function securityMiddleware() {
  const origins = getAllowedOrigins();

  return [
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'", ...origins],
        },
      },
      crossOriginEmbedderPolicy: false,
    }),
    cors({
      origin(origin, callback) {
        if (!origin || origins.includes(origin)) return callback(null, true);
        return callback(new Error('Origin not allowed by CORS'));
      },
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      maxAge: 600,
    }),
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 500,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      skip: () => process.env.NODE_ENV === 'test',
      message: { error: 'Too many requests. Please try again later.' },
    }),
  ];
}
