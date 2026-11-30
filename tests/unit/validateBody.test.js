import { describe, expect, it } from 'vitest';
import { validateBody } from '../../middleware/validateBody.js';
import {
  createClothingBodySchema,
  createOutfitBodySchema,
  registerBodySchema,
} from '../../lib/validationSchemas.js';

const runValidation = (schema, body) => {
  const req = { body };
  const res = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    },
  };
  let nextCalled = false;

  validateBody(schema)(req, res, () => {
    nextCalled = true;
  });

  return { req, res, nextCalled };
};

describe('validateBody middleware', () => {
  it('normalizes valid request data before continuing', () => {
    const result = runValidation(registerBodySchema, {
      email: '  USER@example.com ',
      password: 'password123',
      name: '  Test User  ',
    });

    expect(result.nextCalled).toBe(true);
    expect(result.req.body).toEqual({
      email: 'user@example.com',
      password: 'password123',
      name: 'Test User',
    });
  });

  it('returns a consistent client error for fields with invalid types', () => {
    const result = runValidation(createClothingBodySchema, {
      name: 42,
      categoryId: 'not-an-id',
    });

    expect(result.nextCalled).toBe(false);
    expect(result.res.statusCode).toBe(400);
    expect(result.res.payload.error).toBe('Invalid request body');
    expect(result.res.payload.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'name' }),
        expect.objectContaining({ field: 'categoryId' }),
      ])
    );
  });

  it('rejects malformed dates and blank tagged item names', () => {
    const result = runValidation(createOutfitBodySchema, {
      title: 'Weekend outfit',
      wornOn: 'not-a-date',
      itemNames: ['T-shirt', '   '],
    });

    expect(result.nextCalled).toBe(false);
    expect(result.res.statusCode).toBe(400);
    expect(result.res.payload.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'wornOn' }),
        expect.objectContaining({ field: 'itemNames.1' }),
      ])
    );
  });
});