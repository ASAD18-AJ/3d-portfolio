import mongoose from 'mongoose';

export function messageModel(connection) {
  const schema = new mongoose.Schema({
    name: { type: String, required: true, maxlength: 120 }, email: { type: String, required: true, maxlength: 254 },
    subject: { type: String, maxlength: 200 }, message: { type: String, required: true, maxlength: 5000 },
    status: { type: String, enum: ['new', 'read', 'replied', 'archived'], default: 'new', required: true },
    internalNote: { type: String, maxlength: 4000 },
    notificationStatus: { type: String, enum: ['pending', 'sending', 'sent', 'failed', 'disabled'], default: 'pending', required: true },
    notificationAttempts: { type: Number, default: 0, min: 0, max: 5 },
    notificationLeaseExpiresAt: Date, notifiedAt: Date, expiresAt: { type: Date, required: true },
  }, { strict: 'throw', timestamps: true, optimisticConcurrency: true, autoCreate: false, autoIndex: false, bufferCommands: false });
  schema.index({ status: 1, createdAt: -1, _id: -1 });
  schema.index({ notificationStatus: 1, createdAt: -1, _id: -1 });
  schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  schema.index({ createdAt: 1 });
  return connection.models.PortfolioMessage ?? connection.model('PortfolioMessage', schema, 'messages');
}
