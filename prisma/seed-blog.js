// Cria os primeiros artigos do blog como RASCUNHO (não aparecem no site).
// Revise cada um em /admin/blog — principalmente os trechos marcados com
// [CONFIRMAR: ...] — e publique pelo próprio admin.
//
//   node prisma/seed-blog.js
//
// Pode rodar mais de uma vez: artigos com o mesmo endereço (slug) são pulados.
require('dotenv').config({ quiet: true });
const prisma = require('../src/config/db');

const posts = [
  {
    slug: 'comprar-seguidores-precisa-de-senha',
    title: 'Comprar seguidores precisa de senha? Como funciona de verdade',
    excerpt:
      'Não, você não precisa passar a senha para comprar seguidores, curtidas ou views. Entenda como funciona, o que é seguro e o que evitar.',
    content: `Essa é a dúvida número 1 de quem pensa em comprar seguidores: **"vou ter que passar a minha senha?"**. A resposta curta é **não** — e se algum site pedir, desconfie.

## Por que não precisa de senha

Seguidores, curtidas e visualizações são entregues **no seu perfil ou na sua publicação**, e para isso basta saber *onde* entregar. Por isso o pedido só precisa de:

- o **@ do perfil**, para seguidores;
- o **link da publicação**, para curtidas, views e comentários.

Ninguém precisa entrar na sua conta para isso acontecer.

> Regra de ouro: nenhum serviço de engajamento sério pede senha, código de verificação ou acesso ao seu e-mail.

## O que você precisa fazer antes de comprar

1. **Deixe o perfil público** durante a entrega. [CONFIRMAR: o perfil precisa ficar público em todos os serviços?]
2. **Confira o @ ou o link** antes de pagar — um erro de digitação manda a entrega para o lugar errado.
3. **Não mude o @** enquanto o pedido estiver em andamento.

## Como sei que o site é confiável?

Alguns sinais simples:

- **Não pede senha** em nenhum momento.
- Mostra **preço claro** antes de pagar.
- Tem **suporte** que responde (chat, WhatsApp).
- Tem **avaliações** de clientes reais.

Na Hypefy o pagamento é via PIX, o pedido aparece em "Meus pedidos" e o suporte atende pelo chat e pelo WhatsApp.

## Seguidores brasileiros ou mundiais?

Depende do seu objetivo. Se o seu público é do Brasil, seguidores brasileiros combinam mais com o seu perfil. Explicamos a diferença em detalhes em [Seguidores brasileiros ou mundiais: qual escolher?](/blog/seguidores-brasileiros-ou-mundiais).

## Onde comprar

Veja as opções para cada rede:

- [Seguidores e curtidas para Instagram](/plataforma/instagram)
- [Seguidores e views para TikTok](/plataforma/tiktok)
- [Seguidores e views para Kwai](/plataforma/kwai)
- [Inscritos e views para YouTube](/plataforma/youtube)`,
  },
  {
    slug: 'seguidores-brasileiros-ou-mundiais',
    title: 'Seguidores brasileiros ou mundiais: qual a diferença e qual escolher?',
    excerpt:
      'Seguidores brasileiros ou mundiais? Veja a diferença de preço, de resultado e qual combina com o seu perfil antes de comprar.',
    content: `Na hora de comprar seguidores aparecem duas opções: **brasileiros** e **mundiais**. A diferença vai além do preço — e escolher errado pode deixar o seu perfil com cara de "comprado".

## Seguidores mundiais

São perfis de vários países.

- **Vantagem:** preço mais baixo por seguidor.
- **Melhor para:** quem quer aumentar o número rápido, perfis com público internacional ou conteúdo sem idioma (memes, música, arte).

## Seguidores brasileiros

São perfis do Brasil.

- **Vantagem:** combinam com um perfil em português, com público daqui.
- **Melhor para:** comércio local, prestador de serviço, criador de conteúdo brasileiro, loja que vende no Brasil.
- **Ponto de atenção:** costumam custar mais.

[CONFIRMAR: diferenças reais entre os seus pacotes — ex.: reposição, velocidade de entrega, garantia.]

## Qual escolher?

Use esta regra simples:

- **Fala com o público brasileiro** (loja, serviço, criador BR) → **brasileiros**.
- **Quer só aumentar o número gastando menos** → **mundiais**.
- **Está em dúvida** → comece com um pacote pequeno de brasileiros e veja o resultado.

## Dicas para o perfil parecer natural

1. **Cresça aos poucos:** vários pacotes menores parecem mais naturais do que um salto enorme de uma vez.
2. **Combine com curtidas e views:** muitos seguidores e poucas curtidas chamam atenção.
3. **Continue postando:** seguidores ajudam na primeira impressão, mas é o conteúdo que segura o público.

## Veja os pacotes

- [Seguidores para Instagram](/plataforma/instagram)
- [Todos os serviços de engajamento](/categoria/engajamento)`,
  },
  {
    slug: 'netflix-perfil-privado-com-pin-como-funciona',
    title: 'Netflix com perfil privado e PIN: como funciona a conta compartilhada',
    excerpt:
      'Entenda como funciona um perfil privado com PIN numa conta Netflix compartilhada: o que você recebe, como acessar e cuidados para não perder o acesso.',
    content: `Assinar a Netflix pagando menos é possível com um **perfil privado** dentro de uma conta compartilhada. Aqui explicamos como funciona, passo a passo.

## O que é um perfil privado com PIN

Uma conta Netflix tem vários perfis. No modelo compartilhado, **você fica com um perfil só seu**, protegido por um **PIN** (uma senha de 4 números) — assim ninguém mais entra nele, e a sua lista e o seu histórico ficam separados.

## Como recebo o acesso

1. Escolha o plano na [página da Netflix](/plataforma/netflix) e pague via PIX.
2. Depois da confirmação, os dados de acesso aparecem em **"Meus pedidos"** no site.
3. Entre na conta, escolha **o seu perfil** e digite o PIN.

[CONFIRMAR: o código de acesso é solicitado pelo chat em todos os planos de Netflix? Qual o horário de atendimento?]

## Cuidados para não perder o acesso

- **Use só o seu perfil.** Não entre nem altere os perfis dos outros.
- **Não troque a senha nem o e-mail** da conta.
- **Não mude o plano** nem as configurações da conta.
- Se aparecer algum aviso ou pedido de código, **chame o suporte** antes de clicar em qualquer coisa.

> Mexer em configurações da conta pode bloquear o acesso de todo mundo — inclusive o seu.

## Em quantos aparelhos posso assistir?

[CONFIRMAR: quantas telas/aparelhos ao mesmo tempo cada perfil permite.]

## E se der problema?

O suporte atende pelo chat do site e pelo WhatsApp. Tenha o número do pedido em mãos.

## Outros streamings

Veja também [Crunchyroll](/plataforma/crunchyroll), [HBO Max](/plataforma/hbo), [Apple TV+](/plataforma/apple-tv) e [todos os streamings](/categoria/streaming).`,
  },
  {
    slug: 'chatgpt-plus-vale-a-pena',
    title: 'ChatGPT Plus vale a pena? O que muda em relação à versão grátis',
    excerpt:
      'Veja o que o ChatGPT Plus tem a mais que a versão grátis, para quem vale a pena assinar e como ter acesso pagando menos.',
    content: `O ChatGPT grátis já ajuda bastante. Mas quem usa todo dia logo esbarra nos limites. Será que o **ChatGPT Plus** compensa?

[CONFIRMAR: recursos e limites mudam com frequência — revise esta lista com o que vale hoje antes de publicar.]

## O que muda no Plus

- **Modelos mais avançados**, que entendem melhor pedidos longos e erram menos.
- **Limites maiores** de uso ao longo do dia.
- **Geração de imagens** com mais folga.
- **Análise de arquivos** (PDF, planilhas, imagens) com mais capacidade.
- **Respostas mais rápidas** nos horários de pico.

## Para quem vale a pena

- **Quem trabalha com texto:** legendas, roteiros, e-mails, anúncios.
- **Criadores de conteúdo:** ideias de posts, roteiros de vídeo, títulos.
- **Estudantes:** resumos, explicações e correção de textos.
- **Quem vende online:** descrições de produtos, respostas para clientes.

Se você usa poucas vezes por semana, a versão grátis provavelmente resolve.

## Dicas para tirar mais proveito

1. **Dê contexto:** diga quem você é, para quem é o texto e o tom que quer.
2. **Peça exemplos:** "me dê 5 opções de legenda" funciona melhor que "faça uma legenda".
3. **Ajuste em conversa:** peça "mais curto", "mais informal", "com emojis".

> Quer prompts prontos? Conheça o [Prompt Secreto](/prompt-secreto).

## Como ter acesso pagando menos

Na Hypefy você encontra [planos de ChatGPT](/plataforma/chatgpt) com pagamento via PIX e acesso pelo próprio site.

[CONFIRMAR: o acesso é compartilhado ou individual? Explique aqui de forma clara o que o cliente recebe.]

Veja também outras [ferramentas premium](/categoria/ferramenta) como Canva e CapCut.`,
  },
  {
    slug: 'canva-pro-vs-canva-gratis',
    title: 'Canva Pro x Canva grátis: o que você ganha com a versão paga',
    excerpt:
      'Comparamos o Canva Pro com o Canva grátis: recursos, para quem vale a pena e como usar o Pro para criar posts e artes mais rápido.',
    content: `O Canva grátis já faz muita coisa. Mas se você cria conteúdo com frequência, o **Canva Pro** economiza horas por semana. Veja o que muda.

[CONFIRMAR: revise os recursos com o que o Canva oferece hoje antes de publicar.]

## O que o Canva Pro tem a mais

- **Removedor de fundo** com um clique — ótimo para foto de produto.
- **Redimensionar mágico:** transforma um post em story, capa ou banner sem refazer.
- **Kit de marca:** suas cores, fontes e logo salvos para usar em tudo.
- **Biblioteca premium** de modelos, fotos, vídeos e elementos.
- **Mais espaço** de armazenamento.
- **Agendamento** de posts para as redes sociais.

## Para quem vale a pena

- **Lojas e pequenos negócios** que postam toda semana.
- **Social media** que cuida de vários perfis.
- **Criadores de conteúdo** que precisam de capas e thumbnails.

## 3 jeitos de usar o Pro para ganhar tempo

1. **Crie um modelo de post** com o seu kit de marca e só troque texto e foto.
2. **Use o removedor de fundo** em fotos de produto para deixar tudo com o mesmo padrão.
3. **Redimensione** cada post para story e capa de Reels de uma vez.

## Como ter o Canva Pro pagando menos

Veja os planos na [página do Canva](/plataforma/canva), com pagamento via PIX.

Para editar vídeos, combine com o [CapCut Pro](/plataforma/capcut). E veja todas as [ferramentas premium](/categoria/ferramenta).`,
  },
  {
    slug: 'como-viralizar-no-kwai-e-no-tiktok',
    title: 'Como viralizar no Kwai e no TikTok: o que realmente funciona',
    excerpt:
      'Dicas práticas para viralizar no Kwai e no TikTok: gancho nos primeiros segundos, frequência, tendências e como dar o primeiro empurrão nos vídeos.',
    content: `Não existe fórmula mágica para viralizar, mas existem coisas que **aumentam muito as chances**. Estas são as que mais fazem diferença no Kwai e no TikTok.

## 1. Prenda nos primeiros 2 segundos

O algoritmo mede quanto tempo as pessoas assistem. Se elas passam o vídeo no começo, ele para de ser mostrado.

- Comece com **a parte mais interessante**, não com "oi, gente".
- Use **texto na tela** com uma promessa: "olha o que aconteceu no final".
- Faça uma **pergunta** que a pessoa queira ver respondida.

## 2. Vídeos curtos e com final forte

Vídeos curtos são assistidos até o fim com mais frequência — e assistir até o fim (ou rever) é um dos sinais mais fortes.

## 3. Poste com frequência

Quanto mais vídeos, mais chances de um deles estourar. Tente **pelo menos 1 por dia** por algumas semanas e veja quais formatos funcionam melhor.

## 4. Use tendências a seu favor

- Use **sons em alta** (aparecem com uma setinha ou como "em alta").
- Adapte **trends** para o seu assunto, em vez de só copiar.
- Use **poucas hashtags**, mas relacionadas ao vídeo.

## 5. Converse com quem comenta

Responder comentários — inclusive **em vídeo** — gera mais conteúdo e mostra para o algoritmo que o seu perfil tem conversa.

## 6. Dê o primeiro empurrão

Vídeo sem nenhuma visualização ou curtida demora mais para "pegar". Um pouco de **engajamento inicial** ajuda o vídeo a parecer relevante para quem chega nele.

[CONFIRMAR: descreva aqui como funcionam os seus pacotes de views/curtidas para Kwai e TikTok — prazo, se é gradual, etc.]

- [Views, curtidas e seguidores para TikTok](/plataforma/tiktok)
- [Views, curtidas e seguidores para Kwai](/plataforma/kwai)

> Engajamento ajuda no começo, mas quem segura o público é o conteúdo. Use os dois juntos.

## Resumo

1. Gancho forte nos 2 primeiros segundos.
2. Vídeos curtos com final que vale a pena.
3. Frequência: 1 por dia.
4. Sons e trends em alta, adaptados ao seu nicho.
5. Responda comentários.
6. Dê o primeiro empurrão nos vídeos mais importantes.`,
  },
];

async function main() {
  let created = 0;
  for (const post of posts) {
    const exists = await prisma.blogPost.findUnique({ where: { slug: post.slug }, select: { id: true } });
    if (exists) {
      console.log(`Pulado (já existe): ${post.slug}`);
      continue;
    }
    await prisma.blogPost.create({ data: { ...post, isPublished: false } });
    created += 1;
    console.log(`Rascunho criado: ${post.slug}`);
  }
  console.log(`\n${created} rascunho(s) criado(s). Revise e publique em /admin/blog.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
