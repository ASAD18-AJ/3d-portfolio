import mongoose from 'mongoose';

export function authModels(connection) {
  const options = { strict: 'throw', timestamps: true, autoCreate: false, autoIndex: false, bufferCommands: false };
  const ownerSchema = new mongoose.Schema({
    _id: { type: String, enum: ['owner'], default: 'owner', immutable: true },
    email: { type: String, required: true, maxlength: 254, lowercase: true, trim: true },
    role: { type: String, enum: ['owner'], default: 'owner', required: true },
    active: { type: Boolean, default: true, required: true },
    passwordHash: { type: String, required: true, select: false, maxlength: 100 },
    authVersion: { type: Number, default: 0, min: 0, required: true },
  }, options);
  const sessionSchema = new mongoose.Schema({
    _id: { type: String, required: true },
    data: { type: String, required: true, maxlength: 16_384, select: false },
    expiresAt: { type: Date, required: true },
  }, options);
  sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  return {
    Owner: connection.models.PortfolioOwner ?? connection.model('PortfolioOwner', ownerSchema, 'admins'),
    Session: connection.models.PortfolioSession ?? connection.model('PortfolioSession', sessionSchema, 'sessions'),
  };
}
