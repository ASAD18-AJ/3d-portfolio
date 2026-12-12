import { z } from 'zod';
import { emailInput } from '../auth/password.js';

const singleLine = (max) => z.string().trim().min(1).max(max).refine((value) => !/[\r\n\0]/.test(value));
export const contactInput = z.object({
  name: singleLine(120), email: emailInput, message: z.string().trim().min(1).max(5000).refine((value) => !value.includes('\0')),
  subject: singleLine(200).optional(), website: z.string().max(200).default(''),
}).strict();
export const messagePatch = z.object({
  version: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  status: z.enum(['new', 'read', 'replied', 'archived']).optional(), internalNote: z.string().max(4000).optional(),
}).strict().refine((value) => value.status !== undefined || value.internalNote !== undefined);
export const inboxQuery = z.object({
  page: z.string().regex(/^[1-9]\d{0,3}$/).pipe(z.coerce.number().max(1000)).default(1),
  limit: z.string().regex(/^[1-9]\d?$/).pipe(z.coerce.number().max(50)).default(20),
  status: z.enum(['new', 'read', 'replied', 'archived']).optional(),
  notificationStatus: z.enum(['pending', 'sending', 'sent', 'failed', 'disabled']).optional(),
}).strict();
