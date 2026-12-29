// routes/outfits.js
import express from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { validateBody } from '../middleware/validateBody.js';
import { createOutfitBodySchema, updateOutfitBodySchema } from '../lib/validationSchemas.js';
import { cleanupImageAfterRecordChange } from '../lib/imageStorage.js';

const router = express.Router();

// All routes here require auth
router.use(requireAuth);

/**
 * A helper function to find or create clothing items for a user.
 * This implements the "tag-to-item" logic where we can create items on the fly.
 * @param {string[]} itemNames - An array of names for the clothing items.
 * @param {number} userId - The ID of the user.
 * @returns {Promise<Array<{id: number}>>} - An array of objects to be used in a Prisma connect query.
 */
const findOrCreateItems = async (itemNames, itemCategories, userId, client) => {
  const itemConnects = [];
  const categoriesByName = new Map(
    (itemCategories || []).map((item) => [item.name.toLowerCase(), item.categoryId])
  );

  const defaultCategory = await client.category.upsert({
    where: { name: 'Uncategorized' },
    update: {},
    create: { name: 'Uncategorized' },
  });

  for (const name of itemNames) {
    const requestedCategoryId = categoriesByName.get(name.toLowerCase());
    let categoryId = requestedCategoryId || defaultCategory.id;

    if (requestedCategoryId) {
      const category = await client.category.findUnique({
        where: { id: requestedCategoryId },
      });
      if (!category) {
        const error = new Error('Category not found');
        error.status = 400;
        throw error;
      }
      categoryId = category.id;
    }

    let item = await client.clothingItem.findFirst({
      where: { name, userId },
    });

    if (!item) {
      item = await client.clothingItem.create({
        data: {
          name,
          userId,
          categoryId,
        },
      });
    } else if (requestedCategoryId && item.categoryId !== categoryId) {
      item = await client.clothingItem.update({
        where: { id: item.id },
        data: { categoryId },
      });
    }
    itemConnects.push({ id: item.id });
  }

  return itemConnects;
};

// GET /api/outfits
router.get('/', async (req, res) => {
  try {
    const outfits = await prisma.outfit.findMany({
      where: { userId: req.user.id },
      orderBy: { wornOn: 'desc' },
      include: {
        items: true, // Include the related clothing items
      },
    });
    res.json(outfits);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load outfits' });
  }
});

// POST /api/outfits
router.post('/', validateBody(createOutfitBodySchema), async (req, res) => {
  try {
    const { title, imageUrl, wornOn, itemNames, itemCategories } = req.body;

    const created = await prisma.$transaction(async (tx) => {
      const itemConnects = await findOrCreateItems(
        itemNames || [],
        itemCategories,
        req.user.id,
        tx
      );

      return tx.outfit.create({
        data: {
          title,
          imageUrl: typeof imageUrl === 'string' ? imageUrl : '',
          wornOn: wornOn ? new Date(wornOn) : new Date(),
          userId: req.user.id,
          items: {
            connect: itemConnects,
          },
        },
        include: {
          items: true,
        },
      });
    });

    res.status(201).json(created);
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error(err);
    res.status(500).json({ error: 'Failed to create outfit' });
  }
});

// PUT /api/outfits/:id
router.put('/:id', validateBody(updateOutfitBodySchema), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { title, imageUrl, wornOn, itemNames, itemCategories } = req.body;

    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Invalid id' });
    }
    const { updated, previousImageUrl } = await prisma.$transaction(async (tx) => {
      const existing = await tx.outfit.findFirst({
        where: { id, userId: req.user.id },
      });
      if (!existing) {
        const error = new Error('Outfit not found');
        error.status = 404;
        throw error;
      }

      const data = {
        title,
        imageUrl: imageUrl === null
          ? ''
          : typeof imageUrl === 'string'
            ? imageUrl
            : existing.imageUrl,
        wornOn: wornOn ? new Date(wornOn) : existing.wornOn,
      };

      if (itemNames !== undefined) {
        const itemConnects = await findOrCreateItems(
          itemNames,
          itemCategories,
          req.user.id,
          tx
        );
        data.items = { set: itemConnects };
      }

      const updated = await tx.outfit.update({
        where: { id },
        data,
        include: {
          items: true,
        },
      });

      return { updated, previousImageUrl: existing.imageUrl };
    });

    if (previousImageUrl !== updated.imageUrl) {
      await cleanupImageAfterRecordChange(previousImageUrl, req.user.id);
    }

    res.json(updated);
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'Outfit not found' });
    }
    console.error(err);
    res.status(500).json({ error: 'Failed to update outfit' });
  }
});

// DELETE /api/outfits/:id
router.delete('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Invalid id' });
    }

    const deleted = await prisma.$transaction(async (tx) => {
      const existing = await tx.outfit.findFirst({
        where: { id, userId: req.user.id },
      });
      if (!existing) {
        const error = new Error('Outfit not found');
        error.status = 404;
        throw error;
      }

      await tx.outfit.delete({ where: { id } });
      return existing;
    });

    await cleanupImageAfterRecordChange(deleted.imageUrl, req.user.id);
    res.status(204).send(); // Send a 204 No Content response for successful deletion
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'Outfit not found' });
    }
    console.error(err);
    res.status(500).json({ error: 'Failed to delete outfit' });
  }
});

export default router;
