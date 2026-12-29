import express from 'express';
import multer from 'multer';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { requireAuth } from '../middleware/requireAuth.js';
import { detectImageType } from '../lib/imageValidation.js';
import { config } from '../lib/config.js';
import {
  createImageKey,
  deleteImageIfUnreferenced,
  getImageUrl,
  s3Client,
} from '../lib/imageStorage.js';
import { validateBody } from '../middleware/validateBody.js';
import { deleteUploadBodySchema } from '../lib/validationSchemas.js';

const router = express.Router();

// All routes here require auth
router.use(requireAuth);

// Configure multer to store files in memory
const upload = multer({ 
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
});

router.post('/', upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).send({ error: 'No file uploaded.' });
    }

    const imageType = detectImageType(req.file.buffer);
    if (!imageType) {
      return res.status(415).send({ error: 'Only PNG, JPEG, and GIF images are supported.' });
    }

    const key = createImageKey(req.user.id, imageType.extension);

    const command = new PutObjectCommand({
      Bucket: config.aws.bucket,
      Key: key,
      Body: req.file.buffer,
      ContentType: imageType.mimeType,
    });

    await s3Client.send(command);

    res.status(201).send({ imageUrl: getImageUrl(key) });
  } catch (error) {
    console.error('S3 upload error:', error);
    res.status(500).send({ error: 'Failed to upload image' });
  }
});

router.delete('/', validateBody(deleteUploadBodySchema), async (req, res) => {
  try {
    const result = await deleteImageIfUnreferenced(req.body.imageUrl, req.user.id);
    if (result === 'not_owned') {
      return res.status(404).json({ error: 'Image not found' });
    }
    if (result === 'referenced') {
      return res.status(409).json({ error: 'Image is still in use' });
    }

    res.status(204).send();
  } catch (error) {
    console.error('S3 image cleanup error:', error);
    res.status(500).send({ error: 'Failed to clean up image' });
  }
});

export default router;