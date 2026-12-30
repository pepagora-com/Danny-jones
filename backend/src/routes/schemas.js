import { z } from 'zod';
import { STATES } from '../lib/constants.js';

/** Names go into emails and onto labels, so they cannot hold a web address. */
export const personName = (min = 1, message = 'Enter your name') =>
  z.string(message).trim().min(min, message).max(100).refine((v) => !/[<>@]|\/\/|www\./i.test(v), 'Enter a name only');

/** A missing field gets the same message as an empty one. */
const filled = (schema) => z.preprocess((v) => v ?? '', schema);

export const phone = z
  .string('Enter a 10 digit mobile number')
  .transform((v) => v.replace(/[\s-]/g, '').replace(/^(\+?91|0)(?=\d{10}$)/, ''))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10 digit mobile number'));

export const addressSchema = z.object({
  name: personName(0).optional().default(''),
  phone: phone.optional().or(z.literal('')),
  line1: filled(z.string().trim().min(3, 'Enter the address').max(200)),
  line2: z.string().trim().max(200).optional().default(''),
  city: filled(z.string().trim().min(2, 'Enter the city').max(80)),
  state: z.enum(STATES, 'Choose a state'),
  pin: filled(z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a 6 digit PIN code')),
});

const item = z.object({
  key: z.string().max(60).optional(),
  product: z.string().max(80),
  look: z.number().int().min(0).max(50).optional().default(0),
  size: z.union([z.string().max(20), z.number()]).nullish(),
  width: z.string().max(4).optional(),
  qty: z.number().int().min(1).max(20),
  design: z.record(z.string(), z.any()).nullish(),
  image: z.string().regex(/^\/uploads\/previews\/[a-f0-9]{24}\.webp$/).optional().catch(undefined),
  note: z.string().trim().max(500).optional(),
});
export const quoteSchema = z.object({
  items: z.array(item).max(30),
  coupon: z.string().max(40).optional().default(''),
  shipping: z.string().max(20).optional(),
  state: z.string().max(60).optional(),
});
export const orderSchema = quoteSchema.extend({
  items: z.array(item).min(1, 'Your bag is empty').max(30),
  idempotencyKey: z.string().min(16).max(64),
  expectedTotal: z.number().optional(),
  customer: z.object({ name: personName(2), email: z.email('Enter a valid email address').transform((v) => v.toLowerCase()), phone }),
  shipTo: addressSchema,
  billTo: addressSchema
    .extend({ gstin: z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/, 'Enter a valid GSTIN').optional().or(z.literal('')) })
    .nullish(),
  payment: z.enum(['razorpay', 'cod', 'test'], 'Choose how to pay'),
});
