import { randomBytes } from 'node:crypto';
import { Buffer } from 'node:buffer';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { ApiError } from '../../utils/ApiError.js';
import { parseInput } from '../shared/validation.js';

export const emailInput = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const passwordInput = z.string().min(15).max(72).refine((value) => value.trim().length >= 15 && Buffer.byteLength(value, 'utf8') <= 72);
export const loginInput = z.object({ email: emailInput, password: z.string().min(1).max(72).refine((value) => Buffer.byteLength(value, 'utf8') <= 72) }).strict();

export function passwordTools(cost) {
  let dummy;
  return {
    hash: (password) => bcrypt.hash(parseInput(passwordInput, password), cost),
    async check(password, storedHash) {
      if (!storedHash) dummy ??= bcrypt.hash(randomBytes(32).toString('base64url'), cost);
      return bcrypt.compare(password, storedHash ?? await dummy);
    },
  };
}

export async function bootstrapOwner({ Owner, email, password, cost = 12, rotate = false }) {
  const normalized = parseInput(emailInput, email);
  const existing = await Owner.findById('owner').lean();
  if (existing) {
    if (existing.email !== normalized) throw new ApiError(409, 'OWNER_CONFLICT', 'The singleton owner already exists with a different identity.');
    if (!rotate) return { created: false, rotated: false };
    const passwordHash = await passwordTools(cost).hash(password);
    const updated = await Owner.findOneAndUpdate({ _id: 'owner', authVersion: existing.authVersion }, {
      $set: { passwordHash }, $inc: { authVersion: 1, __v: 1 },
    });
    if (!updated) throw new ApiError(409, 'VERSION_CONFLICT', 'Owner credentials changed concurrently.');
    return { created: false, rotated: true };
  }
  if (rotate) throw new ApiError(404, 'NOT_FOUND', 'Bootstrap an owner before rotating credentials.');
  const passwordHash = await passwordTools(cost).hash(password);
  try { await Owner.create({ _id: 'owner', email: normalized, passwordHash }); } catch (error) {
    if (error?.code !== 11000) throw error;
    const winner = await Owner.findById('owner').lean();
    if (!winner || winner.email !== normalized) throw new ApiError(409, 'OWNER_CONFLICT', 'Another owner bootstrap completed concurrently.');
    return { created: false, rotated: false };
  }
  return { created: true, rotated: false };
}
