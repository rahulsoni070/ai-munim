import { z } from 'zod';

const MAX_PAISE = 100_000_000; // ₹10 lakh in one line is surely a typing mistake
const name = z.string().trim().min(1, 'Enter a name').max(80);
const paise = z.number().int().min(0).max(MAX_PAISE);

export const PAYMENT_MODES = ['cash', 'upi', 'udhaar'];

export const saleSchema = z
  .object({
    requestId: z.uuid(), // made by the browser once per bill
    paymentMode: z.enum(PAYMENT_MODES),
    customerName: name.nullish(),
    rawText: z.string().max(500).nullish(),
    items: z
      .array(
        z.object({
          name,
          qty: z.number().positive('Quantity must be more than 0').max(100_000).multipleOf(0.001),
          amountPaise: paise, // for the whole line, not for one piece
        }),
      )
      .min(1, 'Add at least one item')
      .max(50),
  })
  .refine((sale) => sale.paymentMode !== 'udhaar' || sale.customerName, {
    message: 'Udhaar needs a customer name',
    path: ['customerName'],
  });

export const productSchema = z.object({
  name,
  pricePaise: paise,
  stockQty: z.number().min(0).max(1_000_000).nullish(),
  lowStockAt: z.number().min(0).max(1_000_000).default(5),
});

export const productChangeSchema = z
  .object({
    pricePaise: paise,
    stockQty: z.number().min(0).max(1_000_000).nullable(),
    lowStockAt: z.number().min(0).max(1_000_000),
  })
  .partial();

export const paymentSchema = z.object({
  amountPaise: paise.min(1, 'Enter the amount'),
});

export const phoneSchema = z.object({
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number'),
});
