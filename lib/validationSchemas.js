import { z } from 'zod';

const emailSchema = z.string().trim().toLowerCase().email();
const imageUrlSchema = z.string().nullish();
const dateStringSchema = z.string().refine((value) => !Number.isNaN(Date.parse(value)), {
  message: 'Must be a valid date',
});

export const registerBodySchema = z.object({
  email: emailSchema,
  password: z.string().min(6),
  name: z.string().trim().max(100).nullable().optional(),
});

export const loginBodySchema = z.object({
  email: emailSchema,
  password: z.string().min(1),
});

export const createClothingBodySchema = z.object({
  name: z.string().trim().min(1),
  imageUrl: imageUrlSchema,
  categoryId: z.number().int().positive(),
});

export const updateClothingBodySchema = z
  .object({
    name: z.string().trim().min(1).optional(),
    imageUrl: imageUrlSchema,
    categoryId: z.number().int().positive().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: 'At least one field must be provided',
  });

const itemCategoriesSchema = z.array(
  z.object({
    name: z.string().trim().min(1).max(100),
    categoryId: z.number().int().positive(),
  })
).max(50).optional();

export const createOutfitBodySchema = z.object({
  title: z.string().trim().min(1),
  imageUrl: imageUrlSchema,
  wornOn: dateStringSchema.optional(),
  itemNames: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
  itemCategories: itemCategoriesSchema,
});

export const updateOutfitBodySchema = z.object({
  title: z.string().trim().min(1),
  imageUrl: imageUrlSchema,
  wornOn: dateStringSchema.optional(),
  itemNames: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
  itemCategories: itemCategoriesSchema,
});

export const deleteUploadBodySchema = z.object({
  imageUrl: z.string().url(),
});