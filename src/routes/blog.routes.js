const { Router } = require('express');
const controller = require('../controllers/blog.controller');
const validate = require('../middlewares/validate');
const upload = require('../middlewares/upload');
const { authenticate, authorize, attachMenu } = require('../middlewares/auth');
const { createPostSchema, updatePostSchema, listPostsSchema } = require('../validators/blog.validator');

const router = Router();

router.use(attachMenu('blog'));

/**
 * @swagger
 * /blog:
 *   get:
 *     tags: [Blog]
 *     summary: Listar artigos publicados
 *     security: []
 *     parameters:
 *       - { in: query, name: page, schema: { type: integer } }
 *       - { in: query, name: limit, schema: { type: integer, maximum: 50 } }
 *     responses:
 *       200: { description: Lista paginada de artigos publicados (sem o conteúdo) }
 */
router.get('/', validate(listPostsSchema), controller.listPublished);

/**
 * @swagger
 * /blog/admin:
 *   get:
 *     tags: [Blog]
 *     summary: Listar todos os artigos, inclusive rascunhos — ADM/FUNC
 *   post:
 *     tags: [Blog]
 *     summary: Criar artigo (multipart, campo "cover" para a capa) — ADM/FUNC
 */
router.get('/admin', authenticate, authorize('ADM', 'FUNC'), validate(listPostsSchema), controller.listAll);
router.post('/admin', authenticate, authorize('ADM', 'FUNC'), upload.single('cover'), validate(createPostSchema), controller.create);

/**
 * @swagger
 * /blog/admin/{id}:
 *   get:
 *     tags: [Blog]
 *     summary: Buscar artigo (inclusive rascunho) — ADM/FUNC
 *   put:
 *     tags: [Blog]
 *     summary: Editar artigo (multipart, campo "cover" para trocar a capa) — ADM/FUNC
 *   delete:
 *     tags: [Blog]
 *     summary: Excluir artigo — ADM/FUNC
 */
router.get('/admin/:id', authenticate, authorize('ADM', 'FUNC'), controller.getById);
router.put('/admin/:id', authenticate, authorize('ADM', 'FUNC'), upload.single('cover'), validate(updatePostSchema), controller.update);
router.delete('/admin/:id', authenticate, authorize('ADM', 'FUNC'), controller.remove);

/**
 * @swagger
 * /blog/{slug}:
 *   get:
 *     tags: [Blog]
 *     summary: Buscar artigo publicado pelo endereço (slug)
 *     security: []
 */
router.get('/:slug', controller.getPublished);

module.exports = router;
