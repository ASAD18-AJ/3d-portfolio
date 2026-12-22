import { createHash } from 'node:crypto';
import session from 'express-session';
import { ApiError } from '../../utils/ApiError.js';

const key = (sid) => createHash('sha256').update(sid).digest('hex');
const unavailable = () => new ApiError(503, 'SESSION_UNAVAILABLE', 'Session persistence is unavailable.');

export class MongoSessionStore extends session.Store {
  constructor({ Session, idleMs, clock = Date.now }) {
    super();
    this.Session = Session;
    this.idleMs = idleMs;
    this.clock = clock;
  }
  expiry(data) {
    return new Date(Math.min(this.clock() + this.idleMs, data.absoluteExpiresAt ?? this.clock() + this.idleMs));
  }
  get(sid, callback) {
    this.Session.findOne({ _id: key(sid), expiresAt: { $gt: new Date(this.clock()) } }).select('+data').lean()
      .then((record) => callback(null, record ? JSON.parse(record.data) : null)).catch(() => callback(unavailable()));
  }
  set(sid, data, callback = () => {}) {
    this.Session.updateOne({ _id: key(sid) }, { $set: { data: JSON.stringify(data), expiresAt: this.expiry(data) } }, { upsert: true, runValidators: true })
      .then(() => callback()).catch(() => callback(unavailable()));
  }
  destroy(sid, callback = () => {}) {
    this.Session.deleteOne({ _id: key(sid) }).then(() => callback()).catch(() => callback(unavailable()));
  }
  touch(sid, data, callback = () => {}) {
    this.Session.updateOne({ _id: key(sid) }, { $set: { expiresAt: this.expiry(data) } })
      .then(() => callback()).catch(() => callback(unavailable()));
  }
}
