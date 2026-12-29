import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

const { s3Send } = vi.hoisted(() => ({
  s3Send: vi.fn(),
}));

vi.mock('@aws-sdk/client-s3', () => ({
  S3Client: class {
    send(command) {
      return s3Send(command);
    }
  },
  PutObjectCommand: class {
    constructor(input) {
      this.input = input;
    }
  },
  DeleteObjectCommand: class {
    constructor(input) {
      this.input = input;
    }
  },
}));

import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import app from '../../index.js';
import { prisma } from '../../lib/prisma.js';
import { config } from '../../lib/config.js';

const testEmail = `upload-test-${Date.now()}@example.com`;
const pngHeader = Buffer.from('89504e470d0a1a0a', 'hex');
let authToken;
let userId;

async function uploadPng() {
  const response = await request(app)
    .post('/api/upload')
    .set('Authorization', `Bearer ${authToken}`)
    .attach('image', pngHeader, {
      filename: 'submitted-as-text.txt',
      contentType: 'text/plain',
    })
    .expect(201);

  return response.body.imageUrl;
}

beforeAll(async () => {
  const response = await request(app)
    .post('/api/auth/register')
    .send({ email: testEmail, password: 'password123' })
    .expect(201);

  authToken = response.body.token;
  userId = response.body.user.id;
});

beforeEach(() => {
  s3Send.mockReset();
  s3Send.mockResolvedValue({});
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: userId } });
  await prisma.$disconnect();
});

describe('image uploads', () => {
  it('requires an uploaded file', async () => {
    await request(app)
      .post('/api/upload')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(400)
      .expect(({ body }) => {
        expect(body.error).toBe('No file uploaded.');
      });

    expect(s3Send).not.toHaveBeenCalled();
  });

  it('rejects unsupported image content even when the submitted MIME type claims it is an image', async () => {
    await request(app)
      .post('/api/upload')
      .set('Authorization', `Bearer ${authToken}`)
      .attach('image', Buffer.from('not an image'), {
        filename: 'fake.png',
        contentType: 'image/png',
      })
      .expect(415);

    expect(s3Send).not.toHaveBeenCalled();
  });

  it('returns 413 for files over the upload size limit', async () => {
    await request(app)
      .post('/api/upload')
      .set('Authorization', `Bearer ${authToken}`)
      .attach('image', Buffer.alloc(5 * 1024 * 1024 + 1), {
        filename: 'large.png',
        contentType: 'image/png',
      })
      .expect(413);

    expect(s3Send).not.toHaveBeenCalled();
  });

  it('stores the detected type under a user-owned key and cleans up replaced/deleted images', async () => {
    const firstImageUrl = await uploadPng();
    const firstUploadCommand = s3Send.mock.calls[0][0];
    expect(firstUploadCommand.input).toMatchObject({
      Bucket: config.aws.bucket,
      ContentType: 'image/png',
    });
    expect(firstUploadCommand.input.Key).toMatch(
      new RegExp(`^uploads/${userId}/[a-f0-9]{32}\\.png$`)
    );
    expect(firstImageUrl.endsWith(`/${firstUploadCommand.input.Key}`)).toBe(true);

    const outfit = await request(app)
      .post('/api/outfits')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ title: 'Image cleanup test', imageUrl: firstImageUrl, itemNames: [] })
      .expect(201);

    await request(app)
      .delete('/api/upload')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ imageUrl: firstImageUrl })
      .expect(409);
    expect(s3Send).toHaveBeenCalledTimes(1);

    const secondImageUrl = await uploadPng();
    await request(app)
      .put(`/api/outfits/${outfit.body.id}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ title: 'Image cleanup test', imageUrl: secondImageUrl })
      .expect(200);

    expect(s3Send.mock.calls[2][0]).toBeInstanceOf(DeleteObjectCommand);
    expect(s3Send.mock.calls[2][0].input.Key).toBe(firstUploadCommand.input.Key);

    await request(app)
      .delete(`/api/outfits/${outfit.body.id}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(204);

    expect(s3Send.mock.calls[3][0]).toBeInstanceOf(DeleteObjectCommand);
    expect(s3Send.mock.calls[3][0].input.Key).toBe(
      secondImageUrl.split('.amazonaws.com/')[1]
    );
  });

  it('deletes an unattached upload after a failed save', async () => {
    const imageUrl = await uploadPng();

    await request(app)
      .delete('/api/upload')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ imageUrl })
      .expect(204);

    expect(s3Send).toHaveBeenCalledTimes(2);
    expect(s3Send.mock.calls[1][0]).toBeInstanceOf(DeleteObjectCommand);
  });

  it('does not delete an image key owned by another user', async () => {
    const otherUsersImage =
      `https://${config.aws.bucket}.s3.${config.aws.region}.amazonaws.com/`
      + `uploads/${userId + 1}/${'a'.repeat(32)}.png`;

    await request(app)
      .delete('/api/upload')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ imageUrl: otherUsersImage })
      .expect(404);

    expect(s3Send).not.toHaveBeenCalled();
  });

  it('returns a server error when S3 upload fails', async () => {
    s3Send.mockRejectedValueOnce(new Error('S3 unavailable'));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await request(app)
      .post('/api/upload')
      .set('Authorization', `Bearer ${authToken}`)
      .attach('image', pngHeader, { filename: 'image.png', contentType: 'image/png' })
      .expect(500)
      .expect(({ body }) => {
        expect(body.error).toBe('Failed to upload image');
      });
  });
});
