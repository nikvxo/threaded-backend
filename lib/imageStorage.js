import { DeleteObjectCommand, S3Client } from '@aws-sdk/client-s3';
import crypto from 'crypto';
import { config } from './config.js';
import { prisma } from './prisma.js';

export const s3Client = new S3Client({
  region: config.aws.region,
  credentials: {
    accessKeyId: config.aws.accessKeyId,
    secretAccessKey: config.aws.secretAccessKey,
  },
});

export function createImageKey(userId, extension) {
  const fileName = `${crypto.randomBytes(16).toString('hex')}${extension}`;
  return `uploads/${userId}/${fileName}`;
}

export function getImageUrl(key) {
  return `https://${config.aws.bucket}.s3.${config.aws.region}.amazonaws.com/${key}`;
}

function getOwnedImageKey(imageUrl, userId) {
  if (typeof imageUrl !== 'string') return null;

  let url;
  try {
    url = new URL(imageUrl);
  } catch {
    return null;
  }

  const expectedHost = `${config.aws.bucket}.s3.${config.aws.region}.amazonaws.com`;
  const prefix = `/uploads/${userId}/`;
  if (
    url.protocol !== 'https:'
    || url.hostname !== expectedHost
    || url.port
    || url.username
    || url.password
    || url.search
    || url.hash
    || !url.pathname.startsWith(prefix)
  ) {
    return null;
  }

  const fileName = url.pathname.slice(prefix.length);
  if (!/^[a-f0-9]{32}\.(?:png|jpg|gif)$/.test(fileName)) {
    return null;
  }

  return `uploads/${userId}/${fileName}`;
}

export async function deleteImageIfUnreferenced(imageUrl, userId) {
  const key = getOwnedImageKey(imageUrl, userId);
  if (!key) return 'not_owned';

  const [outfit, clothingItem] = await Promise.all([
    prisma.outfit.findFirst({ where: { imageUrl } }),
    prisma.clothingItem.findFirst({ where: { imageUrl } }),
  ]);
  if (outfit || clothingItem) return 'referenced';

  await s3Client.send(new DeleteObjectCommand({
    Bucket: config.aws.bucket,
    Key: key,
  }));
  return 'deleted';
}

export async function cleanupImageAfterRecordChange(imageUrl, userId) {
  try {
    return await deleteImageIfUnreferenced(imageUrl, userId);
  } catch (error) {
    console.error('Failed to clean up an unreferenced image after a record change', {
      userId,
      error,
    });
    return false;
  }
}
