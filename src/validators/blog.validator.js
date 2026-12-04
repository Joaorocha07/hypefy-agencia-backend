const { z } = require('zod');

// Os campos chegam como multipart/form-data (por causa da capa), então tudo
// vem como string — o boolean é convertido aqui.
const boolFromForm = z
  .union([z.boolean(), z.enum(['true', 'false'])])
  .transform((value) => value === true || value === 'true');

const slugSchema = z
  .string()
  .trim()
  .min(3)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use só letras minúsculas, números e hífens (ex: como-ganhar-seguidores)');

const postFields = {
  title: z.string().trim().min(5).max(160),
  slug: slugSchema.optional(),
  excerpt: z.string().trim().min(20).max(300),
  content: z.string().trim().min(50),
  isPublished: boolFromForm.optional(),
  removeCover: boolFromForm.optional(),
};

const createPostSchema = z.object({ body: z.object(postFields) });

const updatePostSchema = z.object({
  body: z.object({
    ...postFields,
    title: postFields.title.optional(),
    excerpt: postFields.excerpt.optional(),
    content: postFields.content.optional(),
  }),
});

const listPostsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(50).optional(),
  }),
});

module.exports = { createPostSchema, updatePostSchema, listPostsSchema };
