// routes/auth.js
import express from 'express';
import bcrypt from 'bcrypt';
import { prisma } from '../lib/prisma.js';
import { createToken } from '../lib/jwt.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { sanitizeUser } from '../lib/sanitize.js'; 
import { loginLimiter } from '../middleware/rateLimiters.js';
import { validateBody } from '../middleware/validateBody.js';
import { loginBodySchema, registerBodySchema } from '../lib/validationSchemas.js';

const router = express.Router();

// POST /api/auth/register
router.post('/register', validateBody(registerBodySchema), async (req, res) => {
  try {
    const { email, password, name } = req.body;

    const existing = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });
    if (existing) {
      return res.status(409).json({ error: 'Email already in use' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        email: email.toLowerCase(),
        passwordHash,
        name: name?.trim() || null,
      },
    });

    const token = createToken(user.id);

    res.status(201).json({
      user: sanitizeUser(user),
      token,
    });
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'Email already in use' });
    }
    console.error('Register error', err);
    res.status(500).json({ error: 'Failed to register' });
  }
});

// POST /api/auth/login
router.post('/login', loginLimiter, validateBody(loginBodySchema), async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = createToken(user.id);

    res.json({
      user: sanitizeUser(user),
      token,
    });
  } catch (err) {
    console.error('Login error', err);
    res.status(500).json({ error: 'Failed to login' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ user: sanitizeUser(user) });
  } catch (err) {
    console.error('Me error', err);
    res.status(500).json({ error: 'Failed to load user' });
  }
});

export default router;
