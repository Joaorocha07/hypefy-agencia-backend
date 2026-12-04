const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const blogService = require('../services/blog.service');

const listPublished = asyncHandler(async (req, res) => {
  success(res, await blogService.listPublished(req.query));
});

const getPublished = asyncHandler(async (req, res) => {
  success(res, await blogService.getPublishedBySlug(req.params.slug));
});

const listAll = asyncHandler(async (req, res) => {
  success(res, await blogService.listAll(req.query));
});

const getById = asyncHandler(async (req, res) => {
  success(res, await blogService.getById(req.params.id));
});

const create = asyncHandler(async (req, res) => {
  const post = await blogService.createPost(req.body, req.file);
  success(res, post, 'Artigo criado com sucesso', 201);
});

const update = asyncHandler(async (req, res) => {
  const post = await blogService.updatePost(req.params.id, req.body, req.file);
  success(res, post, 'Artigo atualizado com sucesso');
});

const remove = asyncHandler(async (req, res) => {
  await blogService.deletePost(req.params.id);
  success(res, null, 'Artigo removido com sucesso');
});

module.exports = { listPublished, getPublished, listAll, getById, create, update, remove };
