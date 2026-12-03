const { z } = require('zod');

const setMarginSchema = z.object({
  body: z.object({
    baratosSociaisServiceId: z.string().min(1),
    profitMarginPercent: z.coerce.number().nonnegative().max(99999999.99),
  }),
});

module.exports = { setMarginSchema };
