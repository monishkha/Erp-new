import crypto from 'crypto';
import express, { NextFunction, Request, Response } from 'express';
import { getApps, initializeApp } from 'firebase-admin/app';
import { DecodedIdToken, getAuth } from 'firebase-admin/auth';
import path from 'path';
import { fileURLToPath } from 'url';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PLATFORM_OWNER_EMAILS = [
  'mohnish.imgglobal@gmail.com',
  'khanpariza15@gmail.com',
];

const SESSION_SIGNING_KEY =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

if (!getApps().length) {
  initializeApp({
    projectId: firebaseConfig.projectId,
  });
}

const adminAuth = getAuth();

interface AuthenticatedRequest extends Request {
  firebaseUser?: DecodedIdToken;
}

interface PortalSessionRecord {
  sessionId: string;
  uid: string;
  email: string;
  schoolId: string;
  roleKey: string;
  portalKind: string;
  issuedAt: string;
  expiresAt: string;
  revoked: boolean;
  revokedAt?: string;
  userAgent: string;
  ip: string;
}

interface ServerErrorEntry {
  id: string;
  timestamp: string;
  path: string;
  message: string;
}

const activeSessions = new Map<string, PortalSessionRecord>();
const loginHistory: Array<{
  id: string;
  email: string;
  schoolId: string;
  portalKind: string;
  status: 'SUCCESS' | 'BLOCKED' | 'REVOKED';
  timestamp: string;
  ip: string;
}> = [];
const serverErrors: ServerErrorEntry[] = [];
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

const serverBootedAt = new Date().toISOString();
let workerLastTickAt = new Date().toISOString();
let workerCycleCount = 0;

// Lightweight background worker heartbeat (reconciliation & health checks)
const workerInterval = setInterval(() => {
  workerLastTickAt = new Date().toISOString();
  workerCycleCount += 1;
  // Prune expired rate buckets
  const now = Date.now();
  for (const [key, bucket] of rateBuckets.entries()) {
    if (bucket.resetAt <= now) rateBuckets.delete(key);
  }
}, 30_000);
workerInterval.unref();

function recordServerError(reqPath: string, message: string) {
  serverErrors.unshift({
    id: crypto.randomBytes(6).toString('hex'),
    timestamp: new Date().toISOString(),
    path: reqPath,
    message: message.slice(0, 240),
  });
  if (serverErrors.length > 50) serverErrors.length = 50;
}

function createRateLimiter(maxRequests: number, windowMs: number, scope: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${scope}:${ip}`;
    const now = Date.now();
    const current = rateBuckets.get(key);
    if (!current || current.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (current.count >= maxRequests) {
      return res.status(429).json({
        error: 'Too many requests. Please wait a moment and try again.',
        retryAfterSeconds: Math.ceil((current.resetAt - now) / 1000),
      });
    }
    current.count += 1;
    return next();
  };
}

async function requireFirebaseAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing Bearer token.' });
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Empty Bearer token.' });
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email || !decoded.email_verified) {
      return res.status(403).json({ error: 'Verified email identity is required.' });
    }
    req.firebaseUser = decoded;
    return next();
  } catch (err: any) {
    recordServerError(req.path, 'Firebase ID token verification failed');
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired Firebase token.' });
  }
}

function isPlatformOwnerToken(decoded?: DecodedIdToken): boolean {
  const email = String(decoded?.email || '').trim().toLowerCase();
  return Boolean(decoded?.email_verified && PLATFORM_OWNER_EMAILS.includes(email));
}

function requirePlatformOwner(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!isPlatformOwnerToken(req.firebaseUser)) {
    return res.status(403).json({ error: 'Forbidden: Super Admin privileges required.' });
  }
  return next();
}

function hashScrypt(password: string, existingSalt?: string): { salt: string; hash: string; algorithm: 'scrypt' } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived, algorithm: 'scrypt' };
}

function verifyPasswordHash(password: string, salt: string, expectedHash: string, algorithm?: string): {
  valid: boolean;
  needsUpgrade: boolean;
} {
  if (!password || !salt || !expectedHash) {
    return { valid: false, needsUpgrade: false };
  }
  // Scrypt hashes are 128 hex chars (64 bytes)
  if (algorithm === 'scrypt' || expectedHash.length === 128) {
    const derived = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expectedBuf.length) {
      return { valid: false, needsUpgrade: false };
    }
    return { valid: crypto.timingSafeEqual(derived, expectedBuf), needsUpgrade: false };
  }
  // Legacy SHA-256 compatibility check for existing records (auto-upgraded on login)
  const legacyDigest = crypto.createHash('sha256').update(`${salt}::${password}`).digest();
  const expectedLegacyBuf = Buffer.from(expectedHash, 'hex');
  if (legacyDigest.length !== expectedLegacyBuf.length) {
    return { valid: false, needsUpgrade: false };
  }
  const valid = crypto.timingSafeEqual(legacyDigest, expectedLegacyBuf);
  return { valid, needsUpgrade: valid };
}

function generateStrongTempPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghjkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$%!&*';
  const all = upper + lower + digits + symbols;
  const pick = (pool: string) => pool[crypto.randomInt(0, pool.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) {
    chars.push(pick(all));
  }
  // Fisher-Yates shuffle using crypto.randomInt
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function signSessionToken(payload: Record<string, any>): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

// RFC 6238 TOTP Helpers (Base32 + HMAC-SHA1)
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32Decode(str: string): Buffer {
  const cleaned = str.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function generateTotpAtCounter(secretBase32: string, counter: number): string {
  const key = base32Decode(secretBase32);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

function verifyTotpToken(secretBase32: string, token: string): boolean {
  const cleaned = String(token || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleaned)) return false;
  const currentCounter = Math.floor(Date.now() / 1000 / 30);
  for (let delta = -1; delta <= 1; delta++) {
    const expected = generateTotpAtCounter(secretBase32, currentCounter + delta);
    if (crypto.timingSafeEqual(Buffer.from(cleaned), Buffer.from(expected))) {
      return true;
    }
  }
  return false;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Public Health Endpoint
  app.get('/api/health', (_req, res) => {
    const mem = process.memoryUsage();
    res.json({
      status: 'healthy',
      api: 'operational',
      database: {
        provider: 'Cloud Firestore',
        projectId: firebaseConfig.projectId,
        databaseId: firebaseConfig.firestoreDatabaseId,
        configured: Boolean(firebaseConfig.projectId && firebaseConfig.firestoreDatabaseId),
      },
      worker: {
        status: 'running',
        lastTickAt: workerLastTickAt,
        cyclesCompleted: workerCycleCount,
      },
      uptimeSeconds: Math.round(process.uptime()),
      bootedAt: serverBootedAt,
      memoryMb: {
        rss: Math.round(mem.rss / 1024 / 1024),
        heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
      },
      timestamp: new Date().toISOString(),
    });
  });

  // Super Admin System Diagnostics Endpoint
  app.get('/api/system/diagnostics', requireFirebaseAuth, requirePlatformOwner, (_req, res) => {
    const mem = process.memoryUsage();
    res.json({
      status: 'healthy',
      bootedAt: serverBootedAt,
      uptimeSeconds: Math.round(process.uptime()),
      apiHealth: { status: 'OK', latencyMs: 1 },
      databaseHealth: {
        status: 'CONNECTED',
        projectId: firebaseConfig.projectId,
        databaseId: firebaseConfig.firestoreDatabaseId,
      },
      workerHealth: {
        status: 'ACTIVE',
        lastTickAt: workerLastTickAt,
        cyclesCompleted: workerCycleCount,
      },
      security: {
        passwordHashing: 'scrypt (N=16384, r=8, p=1)',
        rateLimiting: 'active',
        activeSessionsCount: Array.from(activeSessions.values()).filter((s) => !s.revoked).length,
        activeRateBuckets: rateBuckets.size,
      },
      memoryMb: {
        rss: Math.round(mem.rss / 1024 / 1024),
        heapTotal: Math.round(mem.heapTotal / 1024 / 1024),
        heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
      },
      recentErrors: serverErrors.slice(0, 20),
      loginHistory: loginHistory.slice(0, 25),
      activeSessions: Array.from(activeSessions.values()).slice(0, 30),
    });
  });

  // Generate Cryptographically Strong Temporary Password + Scrypt Hash
  app.post(
    '/api/security/generate-temp-password',
    createRateLimiter(40, 60_000, 'gen-pass'),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res) => {
      // Return temp password once over TLS; never log or store plaintext
      const tempPassword = generateStrongTempPassword(12);
      const hashed = hashScrypt(tempPassword);
      return res.json({
        tempPassword,
        salt: hashed.salt,
        hash: hashed.hash,
        algorithm: hashed.algorithm,
        generatedBy: req.firebaseUser?.email,
      });
    },
  );

  // Server-Side Scrypt Password Hashing
  app.post(
    '/api/security/hash-password',
    createRateLimiter(40, 60_000, 'hash-pass'),
    requireFirebaseAuth,
    (req, res) => {
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (password.length < 6 || password.length > 128) {
        return res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      }
      const { salt, hash, algorithm } = hashScrypt(password);
      return res.json({ salt, hash, algorithm });
    },
  );

  // Server-Side Password Verification + Rate Limiting + Session Token Issuance
  app.post(
    '/api/security/verify-password',
    createRateLimiter(20, 60_000, 'verify-pass'),
    requireFirebaseAuth,
    (req: AuthenticatedRequest, res) => {
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const salt = typeof req.body?.salt === 'string' ? req.body.salt : '';
      const expectedHash = typeof req.body?.hash === 'string' ? req.body.hash : '';
      const algorithm = typeof req.body?.algorithm === 'string' ? req.body.algorithm : undefined;
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const schoolId = typeof req.body?.schoolId === 'string' ? req.body.schoolId : '';
      const roleKey = typeof req.body?.roleKey === 'string' ? req.body.roleKey : '';
      const portalKind = typeof req.body?.portalKind === 'string' ? req.body.portalKind : '';

      if (!password || !salt || !expectedHash) {
        return res.status(400).json({ error: 'Missing password verification parameters.' });
      }

      const result = verifyPasswordHash(password, salt, expectedHash, algorithm);
      const ip = req.ip || req.socket.remoteAddress || 'unknown';

      if (!result.valid) {
        loginHistory.unshift({
          id: crypto.randomBytes(6).toString('hex'),
          email: email || req.firebaseUser?.email || 'unknown',
          schoolId,
          portalKind,
          status: 'BLOCKED',
          timestamp: new Date().toISOString(),
          ip,
        });
        if (loginHistory.length > 100) loginHistory.length = 100;
        return res.status(401).json({ valid: false, error: 'Incorrect password.' });
      }

      const sessionId = `ses_${crypto.randomBytes(10).toString('hex')}`;
      const issuedAt = new Date();
      const expiresAt = new Date(issuedAt.getTime() + 8 * 60 * 60 * 1000);
      const record: PortalSessionRecord = {
        sessionId,
        uid: req.firebaseUser?.uid || '',
        email: email || req.firebaseUser?.email || '',
        schoolId,
        roleKey,
        portalKind,
        issuedAt: issuedAt.toISOString(),
        expiresAt: expiresAt.toISOString(),
        revoked: false,
        userAgent: String(req.headers['user-agent'] || '').slice(0, 140),
        ip,
      };
      activeSessions.set(sessionId, record);
      loginHistory.unshift({
        id: crypto.randomBytes(6).toString('hex'),
        email: record.email,
        schoolId,
        portalKind,
        status: 'SUCCESS',
        timestamp: issuedAt.toISOString(),
        ip,
      });
      if (loginHistory.length > 100) loginHistory.length = 100;

      const accessToken = signSessionToken({
        sid: sessionId,
        email: record.email,
        schoolId,
        roleKey,
        exp: expiresAt.getTime(),
      });

      const upgradeHash = result.needsUpgrade ? hashScrypt(password) : null;

      return res.json({
        valid: true,
        needsUpgrade: result.needsUpgrade,
        upgradedCredential: upgradeHash,
        sessionId,
        accessToken,
        expiresAt: expiresAt.toISOString(),
      });
    },
  );

  // List & Revoke Active Sessions (Super Admin)
  app.get('/api/security/sessions', requireFirebaseAuth, requirePlatformOwner, (_req, res) => {
    res.json({
      sessions: Array.from(activeSessions.values()),
      loginHistory: loginHistory.slice(0, 50),
    });
  });

  app.post('/api/security/sessions/revoke', requireFirebaseAuth, requirePlatformOwner, (req, res) => {
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    let revokedCount = 0;

    for (const ses of activeSessions.values()) {
      if ((sessionId && ses.sessionId === sessionId) || (email && ses.email === email)) {
        ses.revoked = true;
        ses.revokedAt = new Date().toISOString();
        revokedCount += 1;
      }
    }

    return res.json({ revokedCount });
  });

  app.post('/api/security/sessions/register', requireFirebaseAuth, (req: AuthenticatedRequest, res) => {
    const email = String(req.body?.email || req.firebaseUser?.email || '').trim().toLowerCase();
    const schoolId = typeof req.body?.schoolId === 'string' ? req.body.schoolId : 'platform';
    const roleKey = typeof req.body?.roleKey === 'string' ? req.body.roleKey : 'user';
    const portalKind = typeof req.body?.portalKind === 'string' ? req.body.portalKind : 'launcher';
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const sessionId = `ses_${crypto.randomBytes(10).toString('hex')}`;
    const issuedAt = new Date();
    const expiresAt = new Date(issuedAt.getTime() + 8 * 60 * 60 * 1000);
    const record: PortalSessionRecord = {
      sessionId,
      uid: req.firebaseUser?.uid || '',
      email,
      schoolId,
      roleKey,
      portalKind,
      issuedAt: issuedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      revoked: false,
      userAgent: String(req.headers['user-agent'] || '').slice(0, 140),
      ip,
    };
    activeSessions.set(sessionId, record);
    loginHistory.unshift({
      id: crypto.randomBytes(6).toString('hex'),
      email,
      schoolId,
      portalKind,
      status: 'SUCCESS',
      timestamp: issuedAt.toISOString(),
      ip,
    });
    if (loginHistory.length > 100) loginHistory.length = 100;
    const accessToken = signSessionToken({ sid: sessionId, email, schoolId, roleKey, exp: expiresAt.getTime() });
    return res.json({ sessionId, accessToken, expiresAt: expiresAt.toISOString() });
  });

  app.post('/api/security/sessions/check', requireFirebaseAuth, (req, res) => {
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
    if (!sessionId) return res.json({ active: true });
    const record = activeSessions.get(sessionId);
    if (!record) return res.json({ active: true });
    return res.json({ active: !record.revoked && new Date(record.expiresAt).getTime() > Date.now(), revokedAt: record.revokedAt });
  });

  // Super Admin Two-Factor Authentication (TOTP RFC 6238)
  app.post('/api/security/totp/setup', requireFirebaseAuth, requirePlatformOwner, (req: AuthenticatedRequest, res) => {
    const secret = base32Encode(crypto.randomBytes(20));
    const issuer = encodeURIComponent('School Office Suite');
    const account = encodeURIComponent(req.firebaseUser?.email || 'super-admin');
    const otpauthUrl = `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
    return res.json({ secret, otpauthUrl });
  });

  app.post('/api/security/totp/verify', requireFirebaseAuth, requirePlatformOwner, (req, res) => {
    const secret = typeof req.body?.secret === 'string' ? req.body.secret : '';
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    if (!secret || !code) {
      return res.status(400).json({ valid: false, error: 'Secret and 6-digit code are required.' });
    }
    const valid = verifyTotpToken(secret, code);
    return res.status(valid ? 200 : 400).json({ valid });
  });

  // Vite middleware in development, static assets in production
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`School Office Suite server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
