const prisma = require('../config/db');
const AppError = require('../utils/appError');
const couponService = require('./coupon.service');
const engagementService = require('./engagement.service');
const paymentService = require('./payment.service');
const { syncProductStockQuantity } = require('./stock.service');
const { sendMail } = require('../config/mailer');
const { isGuestCheckoutProduct } = require('../utils/guestCheckout');

// Status da Orders API do Mercado Pago (não confundir com o status do Payment legado).
// Compartilhado pelo webhook e pelo job de reconciliação (reconcilePendingPixOrders).
const PAID_ORDER_STATUSES = ['processed'];
const FAILED_ORDER_STATUSES = ['failed', 'canceled', 'expired'];

function splitName(fullName) {
  const parts = (fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: undefined, lastName: undefined };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') || undefined };
}

// category_id da Orders API não tem enum fechado; usamos um mapeamento aproximado por setor.
function mercadoPagoCategoryId(categoryName) {
  return categoryName === 'ENGAJAMENTO' ? 'services' : 'games';
}

async function computePricing(product, quantity) {
  if (product.category.name === 'ENGAJAMENTO') {
    const services = await engagementService.getExternalServices();
    const external = Array.isArray(services)
      ? services.find((s) => String(s.service) === String(product.baratosSociaisServiceId))
      : null;

    if (!external) {
      throw new AppError('Serviço de engajamento indisponível no momento', 503);
    }

    if (quantity < Number(external.min) || quantity > Number(external.max)) {
      throw new AppError(`Quantidade deve estar entre ${external.min} e ${external.max}`, 422);
    }

    const totalPrice = engagementService.computeSellPrice(external.rate, quantity, product.profitMarginPercent);
    return { unitPrice: totalPrice / quantity, totalPrice };
  }

  return { unitPrice: Number(product.price), totalPrice: Number(product.price) * quantity };
}

async function createOrder(userId, data) {
  const {
    productId,
    couponCode,
    targetUsername,
    targetUrl,
    deviceId,
    customComments,
    paymentMethod = 'PIX',
    cardToken,
    cardPaymentMethodId,
    cardIssuerId,
    cardPaymentTypeId,
    installments,
    // Só o checkout sem login (guestOrder.service.js) envia — lá o CPF vem do
    // formulário e não é gravado em contas já existentes.
    payerCpf,
  } = data;
  let { quantity } = data;

  // paymentMethod (PIX/CREDIT_CARD) é a escolha de alto nível feita no
  // formulário; pra cartão, o Brick também informa se é crédito ou débito
  // (cardPaymentTypeId) — é isso que decide o valor final gravado no pedido
  // e o payment_method.type declarado pro Mercado Pago.
  const resolvedPaymentMethod =
    paymentMethod === 'CREDIT_CARD' && cardPaymentTypeId === 'debit_card' ? 'DEBIT_CARD' : paymentMethod;

  const product = await prisma.product.findUnique({ where: { id: productId }, include: { category: true } });
  if (!product || !product.isActive) throw new AppError('Produto não encontrado ou indisponível', 404);

  const user = await prisma.user.findUnique({ where: { id: userId } });

  if (product.category.name === 'ENGAJAMENTO') {
    if (!targetUsername && !targetUrl) {
      throw new AppError('Informe o @usuário ou link do perfil/post alvo', 422);
    }
    if (product.acceptsCustomComments) {
      const lines = (customComments || '').split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.length === 0) throw new AppError('Informe pelo menos um comentário', 422);
      quantity = lines.length;
    }
  } else {
    // Checked live against real StockItem rows, not the cached Product.stockQuantity
    // counter — that field can only ever be a snapshot, and trusting it here is
    // exactly what let orders through (or blocked them) on stale data before.
    const available = await prisma.stockItem.count({ where: { productId: product.id, isSold: false } });
    if (available < quantity) {
      throw new AppError('Estoque insuficiente para este produto', 409);
    }
  }

  const { unitPrice, totalPrice: subtotal } = await computePricing(product, quantity);

  let discountAmount = 0;
  let coupon = null;
  if (couponCode) {
    const result = await couponService.validateCoupon(couponCode, subtotal);
    discountAmount = result.discountAmount;
    coupon = result.coupon;
  }

  const totalPrice = Math.max(subtotal - discountAmount, 0);

  const order = await prisma.order.create({
    data: {
      userId,
      productId,
      quantity,
      unitPrice,
      totalPrice,
      discountAmount,
      couponCode: coupon ? coupon.code : null,
      targetUsername,
      targetUrl,
      customComments: product.acceptsCustomComments ? (customComments || null) : null,
      paymentMethod: resolvedPaymentMethod,
      paymentStatus: 'PENDING',
      orderStatus: 'PENDING',
    },
  });

  const { firstName, lastName } = splitName(user.name);

  let payment;
  try {
    payment = await paymentService.createMercadoPagoOrder({
      paymentMethod,
      amount: totalPrice,
      description: product.title,
      payerEmail: user.email,
      payerFirstName: firstName,
      payerLastName: lastName,
      payerCpf: payerCpf || user.cpf || undefined,
      externalReference: order.id,
      deviceId,
      items: [
        {
          title: product.title,
          quantity: 1,
          unitPrice: totalPrice,
          categoryId: mercadoPagoCategoryId(product.category.name),
        },
      ],
      card:
        paymentMethod === 'CREDIT_CARD'
          ? {
              token: cardToken,
              paymentMethodId: cardPaymentMethodId,
              issuerId: cardIssuerId,
              installments,
              type: cardPaymentTypeId,
            }
          : undefined,
    });
  } catch (err) {
    await prisma.order.update({
      where: { id: order.id },
      data: { paymentStatus: 'FAILED', orderStatus: 'CANCELLED' },
    });
    // Loga só a mensagem/erros estruturados do SDK, nunca o objeto de erro
    // completo — ele pode ecoar o payload enviado (email/CPF do comprador).
    console.error('Falha ao criar pagamento no Mercado Pago:', {
      orderId: order.id,
      paymentMethod,
      message: err.message,
      errors: err.errors,
    });
    throw new AppError('Não foi possível gerar o pagamento no momento. Tente novamente em instantes.', 502);
  }

  await prisma.order.update({
    where: { id: order.id },
    data: {
      // mercadoPagoPaymentId guarda o ID da Order da Orders API (ex: ORD01...), usado pelo webhook para reconciliar.
      mercadoPagoPaymentId: payment.paymentId,
      mercadoPagoQrCode: payment.qrCode,
      mercadoPagoQrCodeBase64: payment.qrCodeBase64,
    },
  });

  // Cartão costuma responder aprovado/recusado na própria chamada (ao contrário
  // do PIX, que fica pending até o pagador escanear) — reconcilia na hora em vez
  // de fazer o cliente esperar o polling + webhook pra ver o resultado.
  if (PAID_ORDER_STATUSES.includes(payment.status)) {
    return markOrderAsPaid(order.id);
  }
  if (FAILED_ORDER_STATUSES.includes(payment.status)) {
    return markOrderAsFailed(order.id);
  }

  return prisma.order.findUnique({ where: { id: order.id } });
}

// Monta o link do WhatsApp com mensagem pré-preenchida ("Olá, vim do site e
// comprei X") para o aviso automático de pedidos com entrega manual. Sem
// SUPPORT_WHATSAPP_NUMBER configurado, degrada pra null (sem link) em vez de
// gerar um wa.me quebrado.
function buildManualDeliveryWhatsAppLink(product) {
  const number = process.env.SUPPORT_WHATSAPP_NUMBER;
  if (!number) return null;
  const text = encodeURIComponent(`Olá, vim do site e comprei ${product.title}`);
  return `https://wa.me/${number}?text=${text}`;
}

// StockItem.isManual = vaga sem credenciais reais (content vazio) — usada por
// produtos cuja entrega é sempre feita manualmente pela equipe (ex: Canva por
// convite, contas que não dá pra deixar pré-cadastradas). Nesses pedidos não há
// o que entregar automaticamente: a vaga é consumida (conta pro estoque) mas em
// vez de credenciais o cliente recebe um aviso com link de WhatsApp.
async function fulfillDigitalOrder(order, product) {
  return prisma.$transaction(async (tx) => {
    // Prioriza vagas reais (isManual=false) sobre manuais — só recorre ao manual
    // quando o estoque de credenciais de verdade acabou.
    const stockItems = await tx.stockItem.findMany({
      where: { productId: product.id, isSold: false },
      orderBy: [{ isManual: 'asc' }, { createdAt: 'asc' }],
      take: order.quantity,
    });

    if (stockItems.length < order.quantity) {
      await tx.chatMessage.create({
        data: {
          orderId: order.id,
          sender: 'SYSTEM',
          message:
            'Pagamento confirmado! Estamos preparando sua entrega — nossa equipe irá concluir manualmente em breve.',
          isDelivery: false,
        },
      });
      const updated = await tx.order.update({ where: { id: order.id }, data: { orderStatus: 'PROCESSING' } });
      return { order: updated, usedManualStock: false };
    }

    const ids = stockItems.map((s) => s.id);
    await tx.stockItem.updateMany({
      where: { id: { in: ids } },
      data: { isSold: true, soldToUserId: order.userId, soldAt: new Date(), orderId: order.id },
    });

    await syncProductStockQuantity(tx, product.id);

    // Uma vaga manual no meio já basta pra tratar o pedido inteiro como manual —
    // não faz sentido entregar metade das credenciais automaticamente e deixar
    // a outra metade pendente (ver nota em fulfillDigitalOrder no service).
    const usedManualStock = stockItems.some((s) => s.isManual);

    if (usedManualStock) {
      const waLink = buildManualDeliveryWhatsAppLink(product);
      const message = waLink
        ? `Pagamento confirmado! Este produto tem entrega manual — nossa equipe vai te atender por aqui em breve. Se demorar pra responder pelo chat, pode chamar no WhatsApp: ${waLink}`
        : 'Pagamento confirmado! Este produto tem entrega manual — nossa equipe vai te atender por aqui em breve.';

      await tx.chatMessage.create({
        data: { orderId: order.id, sender: 'SYSTEM', message, isDelivery: false },
      });

      const updated = await tx.order.update({ where: { id: order.id }, data: { orderStatus: 'PROCESSING' } });
      return { order: updated, usedManualStock: true };
    }

    const deliveredContent = stockItems
      .map((s) => (s.pin ? `${s.content}\nPIN: ${s.pin}` : s.content))
      .join('\n---\n');

    await tx.chatMessage.create({
      data: {
        orderId: order.id,
        sender: 'SYSTEM',
        message: deliveredContent,
        isDelivery: true,
      },
    });

    await tx.chatMessage.create({
      data: {
        orderId: order.id,
        sender: 'SYSTEM',
        message: 'Seu acesso está nos dados acima. Qualquer problema, me chame!',
        isDelivery: false,
      },
    });

    const updated = await tx.order.update({
      where: { id: order.id },
      data: { orderStatus: 'COMPLETED', deliveredContent },
    });
    return { order: updated, usedManualStock: false };
  });
}

function computeOrderCost(order, product, usedManualStock = false) {
  if (product.category.name === 'ENGAJAMENTO') {
    // custo da API independe do desconto de cupom aplicado ao cliente
    const subtotal = Number(order.totalPrice) + Number(order.discountAmount);
    const margin = Number(product.profitMarginPercent || 0);
    return subtotal / (1 + margin / 100);
  }
  // Entrega manual pode ter um custo diferente do estoque "normal" (ver
  // Product.manualCostPrice) — cai pra costPrice se nenhum custo manual foi
  // cadastrado ainda, em vez de contabilizar custo zero.
  const unitCost = usedManualStock ? Number(product.manualCostPrice ?? product.costPrice ?? 0) : Number(product.costPrice || 0);
  return unitCost * order.quantity;
}

// Falha no envio desse aviso não deve derrubar a confirmação de um pagamento
// já processado (estoque reservado, transação registrada) — só loga.
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// Produtos do checkout sem login: o comprador pode nunca ter entrado no site,
// então o próprio email leva o acesso (ou avisa que a equipe vai enviar, quando
// a vaga usada foi manual) em vez de só apontar para a página do pedido.
async function notifyGuestOrderPaid(order) {
  const delivery = await prisma.chatMessage.findFirst({
    where: { orderId: order.id, isDelivery: true },
    orderBy: { createdAt: 'desc' },
  });
  const forgotUrl = `${process.env.FRONTEND_URL}/esqueci-senha`;
  const body = delivery
    ? `<p>Aqui está o seu acesso:</p>
       <pre style="white-space:pre-wrap;font-family:inherit;background:#f1f5f9;padding:12px;border-radius:8px">${escapeHtml(delivery.message)}</pre>`
    : '<p>Nossa equipe vai enviar o seu acesso para este email em breve.</p>';
  // Produtos com código de acesso (ex: ChatGPT compartilhado) — quem comprou
  // sem login não tem o chat do pedido, então o pedido do código vai pelo WhatsApp.
  const waLink = buildManualDeliveryWhatsAppLink(order.product);
  const codeNote =
    order.product.isManualDelivery && waLink
      ? `<p>Para entrar na conta você vai precisar de um código de acesso. Peça pelo WhatsApp
         (seg–sex 8h–17h, sáb 8h–14h): <a href="${waLink}">${waLink}</a></p>`
      : '';

  await sendMail({
    to: order.user.email,
    subject: `Seu acesso — ${order.product.title}`,
    html: `<p>Olá${order.user.name ? `, ${escapeHtml(order.user.name)}` : ''}!</p>
           <p>Recebemos o seu pagamento de <strong>${escapeHtml(order.product.title)}</strong>.</p>
           ${body}
           ${codeNote}
           <p>Quer acompanhar seus pedidos pelo site? Crie uma senha com este email em
           <a href="${forgotUrl}">${forgotUrl}</a>.</p>`,
  });
}

async function notifyOrderPaid(order) {
  try {
    // Conta sem senha e sem Google = criada pelo checkout sem login; quem
    // comprou logado continua recebendo o email padrão (acesso pelo chat).
    const isGuestBuyer = !order.user.passwordHash && !order.user.googleId;
    if (isGuestBuyer && isGuestCheckoutProduct(order.product.id)) {
      await notifyGuestOrderPaid(order);
      return;
    }

    const productUrl = `${process.env.FRONTEND_URL}/produtos/${order.product.id}`;
    const orderUrl = `${process.env.FRONTEND_URL}/pedidos/${order.id}`;
    await sendMail({
      to: order.user.email,
      subject: `Compra confirmada — ${order.product.title}`,
      html: `<p>Olá${order.user.name ? `, ${order.user.name}` : ''}!</p>
             <p>Recebemos o seu pagamento e sua compra foi confirmada:</p>
             <p><strong>${order.product.title}</strong></p>
             <p><a href="${productUrl}">${productUrl}</a></p>
             <p>Acompanhe a entrega e o status do seu pedido em:</p>
             <p><a href="${orderUrl}">${orderUrl}</a></p>`,
    });
  } catch (err) {
    console.error('Falha ao enviar email de compra confirmada:', { orderId: order.id, message: err.message });
  }
}

async function markOrderAsPaid(orderId) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      product: { include: { category: true } },
      user: { select: { id: true, email: true, name: true, passwordHash: true, googleId: true } },
    },
  });
  if (!order) throw new AppError('Pedido não encontrado', 404);
  // idempotente — relê sem o include de user (que traz passwordHash) caso o
  // retorno chegue a uma resposta HTTP (createOrder devolve isto).
  if (order.paymentStatus === 'PAID') return prisma.order.findUnique({ where: { id: orderId } });

  await prisma.order.update({ where: { id: orderId }, data: { paymentStatus: 'PAID' } });

  await prisma.transaction.create({
    data: {
      orderId: order.id,
      type: 'SALE',
      amount: order.totalPrice,
      description: `Venda: ${order.product.title}`,
    },
  });

  if (order.couponCode) {
    const coupon = await prisma.coupon.findUnique({ where: { code: order.couponCode } });
    if (coupon) await couponService.registerCouponUse(coupon.id);
  }

  // O custo de um pedido digital depende de qual vaga de estoque atende ele
  // (normal vs manual — ver computeOrderCost), então só dá pra saber isso
  // depois de fulfillDigitalOrder escolher as vagas — por isso o custo é
  // calculado abaixo, depois da entrega, e não logo após a venda.
  let usedManualStock = false;

  if (order.product.category.name === 'ENGAJAMENTO') {
    try {
      const updatedOrder = await engagementService.createExternalOrder(order, order.product);

      let statusInfo = null;
      try {
        statusInfo = await engagementService.getExternalOrderStatus(updatedOrder.baratosSociaisOrderId);
      } catch (_) {}

      const payload = {
        id: updatedOrder.baratosSociaisOrderId,
        link: order.targetUrl || order.targetUsername,
        quantity: order.quantity,
        serviceId: order.product.baratosSociaisServiceId,
        totalPrice: Number(order.totalPrice),
        charge: statusInfo?.charge ?? null,
        startCount: statusInfo?.start_count ?? null,
        status: statusInfo?.status ?? 'Pending',
        remains: statusInfo?.remains ?? String(order.quantity),
      };

      await prisma.chatMessage.create({
        data: {
          orderId: order.id,
          sender: 'SYSTEM',
          message: `ENGAGEMENT_STATUS:${JSON.stringify(payload)}`,
          isDelivery: false,
        },
      });
    } catch (err) {
      await prisma.chatMessage.create({
        data: {
          orderId: order.id,
          sender: 'SYSTEM',
          message: 'Pagamento confirmado! Nossa equipe irá processar seu pedido manualmente em instantes.',
          isDelivery: false,
        },
      });
    }
  } else {
    const result = await fulfillDigitalOrder(order, order.product);
    usedManualStock = result.usedManualStock;
  }

  const cost = computeOrderCost(order, order.product, usedManualStock);
  if (cost > 0) {
    await prisma.transaction.create({
      data: {
        orderId: order.id,
        type: 'COST',
        amount: cost,
        description:
          order.product.category.name === 'ENGAJAMENTO'
            ? `Custo API Baratos Sociais: ${order.product.title}`
            : usedManualStock
              ? `Custo de entrega manual: ${order.product.title}`
              : `Custo de estoque: ${order.product.title}`,
      },
    });
  }

  await notifyOrderPaid(order);

  return prisma.order.findUnique({ where: { id: orderId } });
}

async function markOrderAsFailed(orderId) {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order || order.paymentStatus === 'PAID') return order;

  return prisma.order.update({
    where: { id: orderId },
    data: { paymentStatus: 'FAILED', orderStatus: 'CANCELLED' },
  });
}

// Cobre pedidos entregues fora do fluxo automático (ex: API da Baratos Sociais
// falhou ao criar a ordem — baratosSociaisOrderId nunca é preenchido, então nem
// o webhook nem o job syncProcessingOrders têm como fechar o pedido — e a
// equipe entregou manualmente por outro canal, como WhatsApp).
async function markOrderCompletedManually(orderId) {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) throw new AppError('Pedido não encontrado', 404);
  if (order.paymentStatus !== 'PAID') {
    throw new AppError('Só é possível concluir manualmente um pedido com pagamento confirmado', 422);
  }
  if (order.orderStatus === 'COMPLETED' || order.orderStatus === 'CANCELLED') {
    throw new AppError('Este pedido já está concluído ou cancelado', 422);
  }

  await prisma.order.update({ where: { id: orderId }, data: { orderStatus: 'COMPLETED' } });

  await prisma.chatMessage.create({
    data: {
      orderId,
      sender: 'SYSTEM',
      message: 'Pedido concluído manualmente pela nossa equipe.',
      isDelivery: false,
    },
  });

  // Retorna no mesmo formato completo de getOrderAdmin (com user/product/
  // engagementStatus) — o front substitui o pedido inteiro por esse retorno,
  // então devolver só a linha crua do update() quebra a tela (faltam as relações).
  return getOrderAdmin(orderId);
}

// Rede de segurança para quando o webhook do Mercado Pago não chega (túnel ngrok caiu,
// assinatura não bateu, notificação perdida etc.) — sem isso um pedido pago fica preso
// em "aguardando pagamento" para sempre, já que nada mais consulta o status na Mercado Pago.
async function reconcilePendingPixOrders() {
  const pending = await prisma.order.findMany({
    where: { paymentStatus: 'PENDING', mercadoPagoPaymentId: { not: null } },
    select: { id: true, mercadoPagoPaymentId: true },
  });

  let reconciled = 0;
  for (const order of pending) {
    try {
      const mpOrder = await paymentService.getOrder(order.mercadoPagoPaymentId);
      if (PAID_ORDER_STATUSES.includes(mpOrder.status)) {
        await markOrderAsPaid(order.id);
        reconciled += 1;
      } else if (FAILED_ORDER_STATUSES.includes(mpOrder.status)) {
        await markOrderAsFailed(order.id);
        reconciled += 1;
      }
    } catch (err) {
      console.error(`[reconcilePendingPixOrders] erro ao consultar pedido ${order.id}:`, err.message);
    }
  }
  return { checked: pending.length, reconciled };
}

// Pedidos que nunca receberam o PIX dentro do prazo não geraram estoque reservado,
// transação ou entrega (tudo isso só é criado em markOrderAsPaid), então podem ser
// removidos de vez — só chat_messages tem FK RESTRICT com orders, por isso o delete
// explícito antes de apagar o pedido.
const PAYMENT_TIMEOUT_MINUTES = 15;

const FAILED_ORDER_RETENTION_DAYS = 7;

async function purgeOldFailedOrders() {
  const cutoff = new Date(Date.now() - FAILED_ORDER_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const stale = await prisma.order.findMany({
    where: {
      OR: [{ paymentStatus: 'FAILED' }, { orderStatus: 'CANCELLED' }],
      createdAt: { lt: cutoff },
    },
    select: { id: true },
  });
  if (stale.length === 0) return { purged: 0 };

  const ids = stale.map((o) => o.id);
  const result = await prisma.$transaction([
    prisma.chatMessage.deleteMany({ where: { orderId: { in: ids } } }),
    prisma.transaction.deleteMany({ where: { orderId: { in: ids } } }),
    prisma.order.deleteMany({ where: { id: { in: ids } } }),
  ]);
  return { purged: result[2].count };
}

async function expireStalePendingOrders() {
  const cutoff = new Date(Date.now() - PAYMENT_TIMEOUT_MINUTES * 60 * 1000);
  const stale = await prisma.order.findMany({
    where: { paymentStatus: 'PENDING', createdAt: { lt: cutoff } },
    select: { id: true },
  });
  if (stale.length === 0) return { expired: 0 };

  const ids = stale.map((o) => o.id);
  const result = await prisma.$transaction([
    prisma.chatMessage.deleteMany({ where: { orderId: { in: ids } } }),
    // Reafirma paymentStatus: 'PENDING' — se o webhook confirmou o pagamento
    // entre o findMany acima e aqui, o pedido não entra nesse delete.
    prisma.order.deleteMany({ where: { id: { in: ids }, paymentStatus: 'PENDING' } }),
  ]);
  return { expired: result[1].count };
}

// Consulta o status ao vivo na Baratos Sociais e atualiza o payload salvo no
// chat (ENGAGEMENT_STATUS:...) — é o que guarda startCount/remains/charge,
// vistos tanto pelo cliente quanto pela equipe. Compartilhado pelas duas
// variantes de getEngagementStatusForOrder* abaixo (cliente vs admin), que só
// diferem em como validam o acesso ao pedido.
async function refreshEngagementStatus(order) {
  if (!order.baratosSociaisOrderId) throw new AppError('Pedido não possui ordem de engajamento associada', 422);

  const status = await engagementService.getExternalOrderStatus(order.baratosSociaisOrderId);

  const chatMsg = await prisma.chatMessage.findFirst({
    where: { orderId: order.id, message: { startsWith: 'ENGAGEMENT_STATUS:' } },
    select: { id: true, message: true },
  });
  if (chatMsg) {
    try {
      const payload = JSON.parse(chatMsg.message.slice('ENGAGEMENT_STATUS:'.length));
      payload.charge = status.charge ?? payload.charge;
      payload.startCount = status.start_count ?? payload.startCount;
      payload.status = status.status ?? payload.status;
      payload.remains = status.remains ?? payload.remains;
      await prisma.chatMessage.update({
        where: { id: chatMsg.id },
        data: { message: `ENGAGEMENT_STATUS:${JSON.stringify(payload)}` },
      });
    } catch (_) {}
  }

  return status;
}

async function getEngagementStatusForOrder(orderId, userId) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId },
    select: { id: true, baratosSociaisOrderId: true },
  });
  if (!order) throw new AppError('Pedido não encontrado', 404);
  return refreshEngagementStatus(order);
}

// Mesma coisa, mas para ADM/FUNC — que acessam qualquer pedido, não só os próprios.
async function getEngagementStatusForOrderAdmin(orderId) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, baratosSociaisOrderId: true },
  });
  if (!order) throw new AppError('Pedido não encontrado', 404);
  return refreshEngagementStatus(order);
}

// Payload ENGAGEMENT_STATUS já salvo no chat (sem bater na API externa) — usado
// para exibir de cara os dados iniciais (contagem inicial, quantidade, status)
// no detalhe do pedido no admin, sem precisar abrir o chat e sem gastar uma
// chamada à Baratos Sociais a cada carregamento da página.
async function getStoredEngagementStatus(orderId) {
  const chatMsg = await prisma.chatMessage.findFirst({
    where: { orderId, message: { startsWith: 'ENGAGEMENT_STATUS:' } },
    select: { message: true },
  });
  if (!chatMsg) return null;
  try {
    return JSON.parse(chatMsg.message.slice('ENGAGEMENT_STATUS:'.length));
  } catch {
    return null;
  }
}

// Listagens não precisam do QR code do PIX (só é exibido no detalhe de um
// pedido pendente específico) — omitir esses dois campos evita mandar um
// base64 de imagem por pedido em toda página do histórico do cliente.
const CUSTOMER_ORDER_LIST_SELECT = {
  id: true,
  userId: true,
  productId: true,
  quantity: true,
  unitPrice: true,
  totalPrice: true,
  discountAmount: true,
  couponCode: true,
  paymentMethod: true,
  paymentStatus: true,
  mercadoPagoPaymentId: true,
  orderStatus: true,
  targetUsername: true,
  targetUrl: true,
  baratosSociaisOrderId: true,
  deliveredContent: true,
  customerLastReadAt: true,
  staffLastReadAt: true,
  createdAt: true,
  updatedAt: true,
  product: {
    select: { id: true, title: true, imageUrl: true, category: true, platform: true },
  },
};

async function listUserOrders(userId, { page = 1, limit = 20 } = {}) {
  const where = { userId };
  const [items, total] = await Promise.all([
    prisma.order.findMany({
      where,
      select: CUSTOMER_ORDER_LIST_SELECT,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.order.count({ where }),
  ]);
  return { items, total, page, limit, pages: Math.ceil(total / limit) };
}

async function getOrderForUser(orderId, userId) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId },
    include: { product: { include: { category: true, platform: true } } },
  });
  if (!order) throw new AppError('Pedido não encontrado', 404);
  return order;
}

// A listagem admin não renderiza QR code do PIX nem o conteúdo entregue (só o
// detalhe de um pedido específico faz isso, em getOrderAdmin) — evita expor
// credenciais entregues a clientes em massa (paginação/exportação CSV) para
// quem só precisa da visão geral de pedidos.
const ADMIN_ORDER_LIST_SELECT = {
  id: true,
  userId: true,
  productId: true,
  quantity: true,
  unitPrice: true,
  totalPrice: true,
  discountAmount: true,
  couponCode: true,
  paymentMethod: true,
  paymentStatus: true,
  mercadoPagoPaymentId: true,
  orderStatus: true,
  targetUsername: true,
  targetUrl: true,
  baratosSociaisOrderId: true,
  customerLastReadAt: true,
  staffLastReadAt: true,
  hiddenFromPartners: true,
  createdAt: true,
  updatedAt: true,
  product: { select: { id: true, title: true, category: true, platform: true } },
  user: { select: { id: true, name: true, email: true } },
};


async function listAllOrders(
  { paymentStatus, orderStatus, page = 1, limit = 20 } = {},
  hideValuesBefore = null,
  hidePartnerOrders = false
) {
  const where = {
    ...(paymentStatus && { paymentStatus }),
    ...(orderStatus && { orderStatus }),
    ...(hideValuesBefore && { createdAt: { gte: new Date(hideValuesBefore) } }),
    ...(hidePartnerOrders && { hiddenFromPartners: false }),
  };

  const [items, total] = await Promise.all([
    prisma.order.findMany({
      where,
      select: ADMIN_ORDER_LIST_SELECT,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.order.count({ where }),
  ]);
  return {
    items,
    total,
    page,
    limit,
    pages: Math.ceil(total / limit),
  };
}

async function getOrderAdmin(orderId, hideValuesBefore = null, hidePartnerOrders = false) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      product: { include: { category: true, platform: true } },
      user: { select: { id: true, name: true, email: true } },
    },
  });
  if (!order) throw new AppError('Pedido não encontrado', 404);

  if (hideValuesBefore && new Date(order.createdAt) < new Date(hideValuesBefore)) {
    throw new AppError('Pedido não encontrado', 404);
  }
  if (hidePartnerOrders && order.hiddenFromPartners) throw new AppError('Pedido não encontrado', 404);

  const engagementStatus =
    order.product.category.name === 'ENGAJAMENTO' ? await getStoredEngagementStatus(order.id) : null;

  return { ...order, engagementStatus };
}

// Só o ADM master: tira (ou devolve) a venda da visão dos sócios e do lucro
// usado no repasse deles (dashboard.service#getNetProfitSince).
async function setHiddenFromPartners(orderId, hidden) {
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { id: true } });
  if (!order) throw new AppError('Pedido não encontrado', 404);
  return prisma.order.update({
    where: { id: orderId },
    data: { hiddenFromPartners: hidden },
    select: { id: true, hiddenFromPartners: true },
  });
}

// Preenchido pela equipe quando o pedido foi entregue fora do fluxo automático
// (sem baratosSociaisOrderId, então sem start_count vindo da API) — é o único
// jeito de registrar "quanto tinha antes" nesses casos.
async function setManualEngagementStartCount(orderId, startCount) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { product: { include: { category: true } } },
  });
  if (!order) throw new AppError('Pedido não encontrado', 404);
  if (order.product.category.name !== 'ENGAJAMENTO') {
    throw new AppError('Este pedido não é de um produto de engajamento', 422);
  }

  await prisma.order.update({ where: { id: orderId }, data: { manualStartCount: startCount } });

  // Mesmo motivo do markOrderCompletedManually acima: o front espera o formato
  // completo (com user/product), não a linha crua do update().
  return getOrderAdmin(orderId);
}

module.exports = {
  setHiddenFromPartners,
  createOrder,
  markOrderAsPaid,
  markOrderAsFailed,
  markOrderCompletedManually,
  reconcilePendingPixOrders,
  expireStalePendingOrders,
  purgeOldFailedOrders,
  PAYMENT_TIMEOUT_MINUTES,
  FAILED_ORDER_RETENTION_DAYS,
  PAID_ORDER_STATUSES,
  FAILED_ORDER_STATUSES,
  listUserOrders,
  getOrderForUser,
  getEngagementStatusForOrder,
  listAllOrders,
  getOrderAdmin,
  getEngagementStatusForOrderAdmin,
  setManualEngagementStartCount,
};
