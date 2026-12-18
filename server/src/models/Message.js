import mongoose from 'mongoose';

const reactionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    emoji: { type: String, required: true, maxlength: 32 },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true, index: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['text', 'image', 'file', 'audio', 'deleted'], default: 'text' },
    text: { type: String, default: '', maxlength: 10000 },
    attachments: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Attachment' }],
    replyTo: { type: mongoose.Schema.Types.ObjectId, ref: 'Message', default: null },
    reactions: { type: [reactionSchema], default: [] },
    status: { type: String, enum: ['sent', 'delivered', 'read'], default: 'sent' },
    deliveredTo: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', default: [] }],
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', default: [] }],
    editedAt: { type: Date, default: null },
    deletedForAll: { type: Boolean, default: false },
    deletedFor: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', default: [] }],
    forwarded: { type: Boolean, default: false },
  },
  { timestamps: true }
);

messageSchema.index({ conversation: 1, createdAt: -1 });
messageSchema.index({ conversation: 1, createdAt: 1 });

export const Message = mongoose.model('Message', messageSchema);
