import { ApiError } from '../../utils/ApiError.js';
import { pick } from '../shared/validation.js';

export const contactAccepted = { success: true, data: { message: 'Thank you. Your message has been received.' } };
const fields = ['name', 'email', 'subject', 'message', 'status', 'internalNote', 'notificationStatus', 'notificationAttempts', 'notifiedAt', 'createdAt', 'updatedAt', 'expiresAt'];
export const messageDTO = (record) => ({ id: String(record._id), version: record.__v, ...pick(record, fields) });

export function createMessageService({ Message, config, notifier, logger, clock = Date.now }) {
  const live = () => ({ expiresAt: { $gt: new Date(clock()) } });
  async function notify(id) {
    if (!notifier.enabled) {
      await Message.updateOne({ _id: id, ...live(), notificationStatus: { $in: ['pending', 'failed', 'disabled'] } }, { $set: { notificationStatus: 'disabled' } });
      return;
    }
    const record = await Message.findOneAndUpdate({ _id: id, ...live(), notificationAttempts: { $lt: 5 }, $or: [
      { notificationStatus: { $in: ['pending', 'failed', 'disabled'] } },
      { notificationStatus: 'sending', notificationLeaseExpiresAt: { $lte: new Date(clock()) } },
    ] }, { $set: { notificationStatus: 'sending', notificationLeaseExpiresAt: new Date(clock() + 30_000) }, $inc: { notificationAttempts: 1 } }, { returnDocument: 'after' }).lean();
    if (!record) throw new ApiError(409, 'NOTIFICATION_NOT_RETRYABLE', 'Notification is already delivered, in progress, expired, or at its retry limit.');
    let status = 'sent';
    try { await notifier.send(record); } catch {
      status = 'failed';
      logger.warn({ event: 'contact_notification_failed' }, 'Inquiry retained; notification delivery failed');
    }
    await Message.updateOne({ _id: id, notificationStatus: 'sending', notificationAttempts: record.notificationAttempts }, {
      $set: { notificationStatus: status, ...(status === 'sent' ? { notifiedAt: new Date(clock()) } : {}) },
      $unset: { notificationLeaseExpiresAt: 1 },
    });
  }
  return {
    async submit(input) {
      if (input.website) return contactAccepted;
      let record;
      try { record = await Message.create({ ...pick(input, ['name', 'email', 'subject', 'message']), expiresAt: new Date(clock() + config.CONTACT_RETENTION_DAYS * 86_400_000) }); } catch {
        throw new ApiError(503, 'CONTACT_UNAVAILABLE', 'Contact storage is unavailable. Please try again later.');
      }
      try { await notify(record._id); } catch {
        logger.warn({ event: 'contact_notification_state_failed' }, 'Inquiry retained; inspect notification status in the inbox');
      }
      return contactAccepted;
    },
    async list(query) {
      const filter = { ...live(), ...pick(query, ['status', 'notificationStatus']) };
      const [rows, total] = await Promise.all([
        Message.find(filter).sort({ createdAt: -1, _id: -1 }).skip((query.page - 1) * query.limit).limit(query.limit).lean(),
        Message.countDocuments(filter),
      ]);
      return { data: rows.map(messageDTO), meta: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } };
    },
    async get(id) {
      const record = await Message.findOne({ _id: id, ...live() }).lean();
      if (!record) throw new ApiError(404, 'NOT_FOUND', 'Inquiry not found.');
      return messageDTO(record);
    },
    async update(id, patch) {
      const record = await Message.findOneAndUpdate({ _id: id, __v: patch.version, ...live() }, {
        $set: pick(patch, ['status', 'internalNote']), $inc: { __v: 1 },
      }, { returnDocument: 'after', runValidators: true }).lean();
      if (!record) {
        if (!await Message.exists({ _id: id, ...live() })) throw new ApiError(404, 'NOT_FOUND', 'Inquiry not found.');
        throw new ApiError(409, 'VERSION_CONFLICT', 'Inquiry changed. Reload before editing.');
      }
      return messageDTO(record);
    },
    async retry(id) { await notify(id); return this.get(id); },
  };
}
