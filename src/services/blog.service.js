const prisma = require('../config/db');
const AppError = require('../utils/appError');
const storageService = require('./storage.service');

function slugify(value) {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .split('-')
    .slice(0, 10)
    .join('-');
}

// Na listagem não vai o conteúdo inteiro (pode ser grande).
const listSelect = {
  id: true,
  slug: true,
  title: true,
  excerpt: true,
  coverImageUrl: true,
  isPublished: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
};

async function ensureUniqueSlug(slug, ignoreId) {
  const existing = await prisma.blogPost.findUnique({ where: { slug }, select: { id: true } });
  if (existing && existing.id !== ignoreId) {
    throw new AppError('Já existe um artigo com esse endereço (slug). Escolha outro.', 409);
  }
}

async function paginate(where, { page = 1, limit = 12 }) {
  const [items, total] = await Promise.all([
    prisma.blogPost.findMany({
      where,
      select: listSelect,
      orderBy: [{ publishedAt: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.blogPost.count({ where }),
  ]);
  return { items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) };
}

function listPublished(query) {
  return paginate({ isPublished: true }, query);
}

function listAll(query) {
  return paginate({}, query);
}

async function getPublishedBySlug(slug) {
  const post = await prisma.blogPost.findUnique({ where: { slug } });
  if (!post || !post.isPublished) throw new AppError('Artigo não encontrado', 404);
  return post;
}

async function getById(id) {
  const post = await prisma.blogPost.findUnique({ where: { id } });
  if (!post) throw new AppError('Artigo não encontrado', 404);
  return post;
}

async function createPost(data, file) {
  const slug = data.slug || slugify(data.title);
  if (!slug) throw new AppError('Não foi possível gerar o endereço do artigo a partir do título', 422);
  await ensureUniqueSlug(slug);

  let coverImageUrl = null;
  if (file) coverImageUrl = (await storageService.uploadImage(file, 'blog')).url;

  return prisma.blogPost.create({
    data: {
      slug,
      title: data.title,
      excerpt: data.excerpt,
      content: data.content,
      coverImageUrl,
      isPublished: Boolean(data.isPublished),
      publishedAt: data.isPublished ? new Date() : null,
    },
  });
}

async function updatePost(id, data, file) {
  const post = await getById(id);

  if (data.slug && data.slug !== post.slug) await ensureUniqueSlug(data.slug, id);

  let coverImageUrl = post.coverImageUrl;
  if (file) {
    coverImageUrl = (await storageService.uploadImage(file, 'blog')).url;
  } else if (data.removeCover) {
    coverImageUrl = null;
  }

  const isPublished = data.isPublished ?? post.isPublished;
  const updated = await prisma.blogPost.update({
    where: { id },
    data: {
      title: data.title,
      slug: data.slug,
      excerpt: data.excerpt,
      content: data.content,
      coverImageUrl,
      isPublished,
      // A data de publicação é a da primeira vez que foi ao ar; despublicar e
      // publicar de novo não muda a data (senão o artigo "pula" para o topo).
      publishedAt: isPublished ? post.publishedAt ?? new Date() : post.publishedAt,
    },
  });

  if (coverImageUrl !== post.coverImageUrl && post.coverImageUrl) {
    await storageService.deleteImage(post.coverImageUrl).catch(() => {});
  }
  return updated;
}

async function deletePost(id) {
  const post = await getById(id);
  await prisma.blogPost.delete({ where: { id } });
  if (post.coverImageUrl) await storageService.deleteImage(post.coverImageUrl).catch(() => {});
}

module.exports = { listPublished, listAll, getPublishedBySlug, getById, createPost, updatePost, deletePost, slugify };
