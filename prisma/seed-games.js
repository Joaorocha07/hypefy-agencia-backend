// Cria a categoria GAMES, a plataforma PLAYSTATION e os três produtos PS Plus,
// com a capa da loja (5:3) e a capa quadrada da página do produto.
//
//   node prisma/seed-games.js
//
// Pode rodar mais de uma vez: o que já existe (mesmo nome/título) é pulado.
// Os produtos nascem sem estoque ("Esgotado" na loja) — cadastre as contas em
// /admin/estoque para liberar a venda.
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const prisma = require('../src/config/db');
const categoryService = require('../src/services/category.service');
const storageService = require('../src/services/storage.service');

const ASSETS_DIR = path.join(__dirname, 'assets', 'games');

function describe({ plan, summary, benefits }) {
  return `🎮 PS Plus ${plan} – 30 dias de suporte (Conta Exclusiva)
Entrega automática — compre e receba na hora. ${summary}

✨ Benefícios:
${benefits.map((benefit) => `✔️ ${benefit}`).join('\n')}
✔️ Totalmente pronta para jogar
✔️ Full acesso para alterar e-mail, senha e login
✔️ Jogue sem limites durante 30 dias, com garantia de suporte de 30 dias

📦 Entrega imediata:
Receba login e senha automaticamente após a compra.

🛠️ Suporte 30 dias:
Contas verificadas diariamente. Qualquer problema, basta chamar no chat — se necessário, trocamos a conta. (Não trocamos por senha digitada incorretamente.)`;
}

const products = [
  {
    title: 'Playstation Plus Essential - Contas Privadas [Ps4 & Ps5] | 30 dias',
    price: 39.9,
    image: 'ps-plus-essential',
    description: describe({
      plan: 'Essential',
      summary: 'Jogue online no PS4 ou PS5 e aproveite os jogos mensais do plano Essential.',
      benefits: ['Multiplayer online liberado', 'Jogos mensais do plano', 'Descontos exclusivos na PlayStation Store'],
    }),
  },
  {
    title: 'Playstation Plus Extra - Contas Privadas [Ps4 & Ps5] | 30 dias',
    price: 59.9,
    image: 'ps-plus-extra',
    description: describe({
      plan: 'Extra',
      summary: 'Jogue no PS4 ou PS5 com acesso ao catálogo de jogos do plano Extra, incluindo exclusivos PlayStation.',
      benefits: ['Catálogo de jogos Extra liberado', 'Jogos + exclusivos PlayStation', 'Multiplayer online e jogos mensais'],
    }),
  },
  {
    title: 'Playstation Plus Deluxe - Contas Privadas [Ps4 & Ps5] | 30 dias',
    price: 69.9,
    image: 'ps-plus-deluxe',
    description: describe({
      plan: 'Deluxe',
      summary:
        'Jogue no PS4 ou PS5 com acesso ao catálogo Deluxe completo, incluindo jogos novos, clássicos e exclusivos.',
      benefits: [
        'Catálogo Deluxe completo liberado',
        'Jogos + exclusivos PlayStation',
        'Catálogo de clássicos e testes de jogos',
        'Multiplayer online e jogos mensais',
      ],
    }),
  },
];

async function uploadAsset(fileName) {
  const { url } = await storageService.uploadImage({
    originalname: fileName,
    mimetype: 'image/jpeg',
    buffer: fs.readFileSync(path.join(ASSETS_DIR, fileName)),
  });
  return url;
}

async function main() {
  const category =
    (await prisma.category.findUnique({ where: { name: 'GAMES' } })) ??
    (await categoryService.createCategory({ name: 'GAMES' }));
  const platform = await prisma.platform.upsert({
    where: { name: 'PLAYSTATION' },
    update: {},
    create: { name: 'PLAYSTATION', color: '#0070D1' },
  });

  for (const { image, ...data } of products) {
    const existing = await prisma.product.findFirst({ where: { title: data.title }, select: { id: true } });
    if (existing) {
      console.log(`já existe, pulado: ${data.title}`);
      continue;
    }

    const [imageUrl, pageImageUrl] = await Promise.all([
      uploadAsset(`${image}-card.jpg`),
      uploadAsset(`${image}-pagina.jpg`),
    ]);
    await prisma.product.create({
      data: {
        ...data,
        imageUrl,
        pageImageUrl,
        categoryId: category.id,
        platformId: platform.id,
        accessDurationDays: 30,
        // Conta inteira do comprador: sem telas/PIN e sem código de acesso.
        hasScreens: false,
        isManualDelivery: false,
      },
    });
    console.log(`criado: ${data.title}`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
