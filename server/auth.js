import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { ValidationError } from './store.js';

const JWT_SECRET = process.env.JWT_SECRET || 'dev-only-change-me-fintrack-secret';
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in production (e.g. `openssl rand -hex 32`).');
}
const TOKEN_TTL = '7d';

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function validateRegistration(payload) {
  const name = String(payload?.name || '').trim();
  const email = normalizeEmail(payload?.email);
  const password = String(payload?.password || '');
  if (!name || name.length > 80) throw new ValidationError('Name is required (max 80 characters).');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
    throw new ValidationError('A valid email address is required.');
  }
  if (password.length < 8 || password.length > 72) {
    throw new ValidationError('Password must be 8–72 characters.');
  }
  return { name, email, password };
}

export function validateLogin(payload) {
  const email = normalizeEmail(payload?.email);
  const password = String(payload?.password || '');
  if (!email || !password) throw new ValidationError('Email and password are required.');
  return { email, password };
}

export async function hashPassword(password) {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

export function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email }, JWT_SECRET, { expiresIn: TOKEN_TTL });
}

export function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

export function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, createdAt: user.createdAt };
}

export function requireAuth(req, res, next) {
  const header = String(req.headers.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return res.status(401).json({ error: 'Authentication required.' });
  try {
    const payload = verifyToken(token);
    req.user = { id: String(payload.sub), email: String(payload.email || '') };
    return next();
  } catch {
    return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
}
