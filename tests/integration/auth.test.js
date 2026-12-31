import {afterAll, afterEach, beforeEach, expect, it} from 'vitest';
import request from 'supertest'; 
import { prisma } from '../../lib/prisma.js';
import app from '../../index.js'; 
import { loginLimiter } from '../../middleware/rateLimiters.js';

const testEmail = 'auth-test@example.com'; 
const concurrentTestEmail = `auth-concurrent-${Date.now()}@example.com`;
const testClientIp = '127.0.0.1';

beforeEach(() => {
    loginLimiter.resetKey(testClientIp);
});

afterEach(() => {
    loginLimiter.resetKey(testClientIp);
});

afterAll(async () => {
    // delete test user from db after tests complete
    await prisma.user.deleteMany({
        where: { email: { in: [testEmail, concurrentTestEmail] } },
    });
    await prisma.$disconnect(); 
}); 

it('should register a new user and return token', async () => {
    const response = await request(app)
    .post('/api/auth/register')
     .send({
        email: testEmail, 
        password: 'password123',
        name: 'Test User', 
    })
     .expect(201);

    expect(response.body.user).toMatchObject({
        email: testEmail,
        name: 'Test User',
     });
    expect(response.body.user.passwordHash).toBeUndefined();
    expect(response.body.token).toBeTypeOf('string');
});

it('returns a conflict when concurrent registrations use the same email', async () => {
    const responses = await Promise.all(
        Array.from({ length: 2 }, () =>
            request(app)
                .post('/api/auth/register')
                .send({ email: concurrentTestEmail, password: 'password123' })
        )
    );

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(responses.find((response) => response.status === 409).body).toEqual({
        error: 'Email already in use',
    });
});

it('should login an existing user and return a token', async () => {
    const response = await request(app)
        .post('/api/auth/login')
        .send({ email: testEmail, password: 'password123'})
        .expect(200);
    
    expect(response.body.user).toMatchObject({ email: testEmail });
    expect(response.body.user.passwordHash).toBeUndefined();
    expect(response.body.token).toBeTypeOf('string');

    const me = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${response.body.token}`)
        .expect(200); 
    expect(me.body.user.email).toBe(testEmail); 
});

it('rejects malformed bearer tokens', async () => {
    await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer malformed-token')
        .expect(401);
});

it('should rate limit repeated login attempts', async () => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
        await request(app)
            .post('/api/auth/login')
            .send({})
            .expect(400);
    }

    const response = await request(app)
        .post('/api/auth/login')
        .send({})
        .expect(429);

    expect(response.body).toEqual({
        error: 'Too many login attempts, please try again later',
    });
});