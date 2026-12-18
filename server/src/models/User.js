import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, trim: true, lowercase: true, minlength: 3, maxlength: 20 },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    passwordHash: { type: String, required: true, select: false },
    fullName: { type: String, required: true, trim: true, maxlength: 80 },
    avatarUrl: { type: String, default: '' },
    phone: { type: String, default: '', trim: true },
    birthDate: { type: Date, default: null },
    gender: { type: String, enum: ['', 'masculino', 'femenino', 'otro', 'prefiero_no_decir'], default: '' },
    position: { type: String, default: '', trim: true, maxlength: 80 },
    department: { type: String, default: '', trim: true, maxlength: 80 },
    role: { type: String, enum: ['user', 'admin'], default: 'user', index: true },
    accountStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
    enabled: { type: Boolean, default: true },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    status: { type: String, enum: ['online', 'offline'], default: 'offline' },
    lastSeen: { type: Date, default: Date.now },
    tokenVersion: { type: Number, default: 0, select: false },
  },
  { timestamps: true }
);

userSchema.index({ fullName: 'text', username: 'text' });

export const User = mongoose.model('User', userSchema);
