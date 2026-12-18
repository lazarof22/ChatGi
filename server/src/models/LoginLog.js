import mongoose from 'mongoose';

const loginLogSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  username: { type: String, default: '', index: true },
  fullName: { type: String, default: '' },
  timestamp: { type: Date, default: Date.now, index: true },
  ip: { type: String, default: '' },
  userAgent: { type: String, default: '' },
  success: { type: Boolean, default: true, index: true },
  reason: { type: String, default: '' },
});

loginLogSchema.index({ timestamp: -1 });

export const LoginLog = mongoose.model('LoginLog', loginLogSchema);
