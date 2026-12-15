import mongoose from 'mongoose';
import { z } from 'zod';
import { ApiError } from '../../utils/ApiError.js';
import { parseInput } from '../shared/validation.js';

export const DAY_MS = 86_400_000;
export const RETENTION_DAYS = 90;
export const utcDay = (value) => new Date(value).toISOString().slice(0, 10);
const eventTypes = ['home_view', 'project_link_click', 'resume_request'];
const dateInput = z.object({ from: z.iso.date().optional(), to: z.iso.date().optional() }).strict();
export const privacyOptOut = (request) => request.get('DNT') === '1' || request.get('Sec-GPC') === '1';

export function reportRange(input, now) {
  const query = parseInput(dateInput, input, 400);
  const from = query.from ?? utcDay(now - 29 * DAY_MS);
  const to = query.to ?? utcDay(now);
  if (from < utcDay(now - (RETENTION_DAYS - 1) * DAY_MS) || to > utcDay(now) || from > to) {
    throw new ApiError(400, 'INVALID_DATE_RANGE', 'Choose dates in order within the last 90 UTC days.');
  }
  return { from, to };
}

export function createAnalytics(connection, Message, clock = Date.now) {
  const schema = new mongoose.Schema({
    day: { type: String, match: /^\d{4}-\d\d-\d\d$/, required: true },
    type: { type: String, enum: eventTypes, required: true },
    subject: { type: String, required: true, maxlength: 24 },
    count: { type: Number, required: true },
    expiresAt: { type: Date, required: true },
  }, { strict: 'throw', versionKey: false, autoCreate: false, autoIndex: false, bufferCommands: false });
  schema.index({ day: 1, type: 1, subject: 1 }, { unique: true });
  schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  const Daily = connection.models.PortfolioDailyAnalytics ?? connection.model('PortfolioDailyAnalytics', schema, 'analytics_daily');

  return {
    ensureIndexes: () => Daily.createIndexes(),
    async record(type, subject = 'portfolio') {
      const day = utcDay(clock());
      const key = { day, type, subject };
      const update = {
        $inc: { count: 1 },
        $setOnInsert: { expiresAt: new Date(Date.parse(day) + RETENTION_DAYS * DAY_MS) },
      };
      // A competing insert may win the unique index race. Retry only an acknowledged duplicate.
      try { await Daily.updateOne(key, update, { upsert: true }); }
      catch (error) {
        if (error?.code !== 11000) throw error;
        await Daily.updateOne(key, { $inc: { count: 1 } });
      }
    },
    async report(input) {
      const now = clock();
      const { from, to } = reportRange(input, now);
      const [visits, inquiries] = await Promise.all([
        Daily.aggregate([
          { $match: { day: { $gte: from, $lte: to }, expiresAt: { $gt: new Date(now) } } },
          { $group: { _id: { day: '$day', type: '$type' }, count: { $sum: '$count' } } },
        ]),
        Message.aggregate([
          { $match: { createdAt: { $gte: new Date(from), $lt: new Date(Date.parse(to) + DAY_MS) }, expiresAt: { $gt: new Date(now) } } },
          { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' } }, count: { $sum: 1 } } },
        ]),
      ]);
      const zero = () => ({ home_view: 0, project_link_click: 0, resume_request: 0, contact_inquiry: 0 });
      const totals = zero();
      const days = new Map();
      for (let date = Date.parse(from); date <= Date.parse(to); date += DAY_MS) days.set(utcDay(date), zero());
      function add(day, type, count) {
        const row = days.get(day);
        if (!row || !Object.hasOwn(totals, type)) return;
        row[type] += count;
        totals[type] += count;
      }
      for (const row of visits) add(row._id.day, row._id.type, row.count);
      for (const row of inquiries) add(row._id, 'contact_inquiry', row.count);
      return { from, to, totals, days: [...days].map(([day, counts]) => ({ day, ...counts })) };
    },
  };
}
