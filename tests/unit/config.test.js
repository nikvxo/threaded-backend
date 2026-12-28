import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const runConfig = (jwtSecret) =>
  spawnSync(process.execPath, ['--input-type=module', '-e', "import './lib/config.js'"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      DATABASE_URL: 'postgresql://threaded:pass@localhost:5432/threaded',
      JWT_SECRET: jwtSecret,
      AWS_ACCESS_KEY_ID: 'test-key',
      AWS_SECRET_ACCESS_KEY: 'test-secret',
      AWS_REGION: 'us-west-1',
      AWS_BUCKET_NAME: 'test-bucket',
    },
    encoding: 'utf8',
  });

describe('application configuration', () => {
  it('rejects JWT secrets shorter than 32 characters', () => {
    const result = runConfig('short-secret');

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('JWT_SECRET must be at least 32 characters');
  });

  it('accepts a JWT secret at least 32 characters long', () => {
    const result = runConfig('test-only-not-a-real-jwt-secret-123456');

    expect(result.status).toBe(0);
  });
});
