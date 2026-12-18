import mongoose from 'mongoose';

const conversationSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['direct', 'group'], default: 'direct', index: true },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }],
    name: { type: String, default: '', trim: true, maxlength: 80 },
    avatarUrl: { type: String, default: '' },
    icon: { type: String, default: 'groups' },
    color: { type: String, default: '#1f8a8a' },
    admins: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    lastMessage: { type: mongoose.Schema.Types.ObjectId, ref: 'Message', default: null },
    lastActivityAt: { type: Date, default: Date.now, index: true },
    archivedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    mutedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    blockedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    clearedAt: { type: Map, of: Date, default: {} },
    lastReadAt: { type: Map, of: Date, default: {} },
  },
  { timestamps: true }
);

conversationSchema.index({ members: 1, lastActivityAt: -1 });

export const Conversation = mongoose.model('Conversation', conversationSchema);
