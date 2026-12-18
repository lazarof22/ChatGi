import mongoose from 'mongoose';

export const FILE_CATEGORIES = ['imagen', 'video', 'audio', 'documento', 'comprimido', 'ejecutable', 'otro'];

const attachmentSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true, trim: true },
    storedName: { type: String, default: '' },
    mimeType: { type: String, default: 'application/octet-stream' },
    detectedMime: { type: String, default: '' },
    ext: { type: String, default: '' },
    size: { type: Number, default: 0 },
    category: { type: String, enum: FILE_CATEGORIES, default: 'otro', index: true },
    storagePath: { type: String, default: '' },
    duration: { type: Number, default: 0 },
    thumbnail: { type: String, default: '' },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', default: null, index: true },
    message: { type: mongoose.Schema.Types.ObjectId, ref: 'Message', default: null },
    uploadStatus: { type: String, enum: ['uploading', 'complete', 'aborted'], default: 'complete', index: true },
    uploadMode: { type: String, enum: ['chunks', 'stream'], default: 'chunks' },
    totalChunks: { type: Number, default: 0 },
    chunkSize: { type: Number, default: 0 },
    receivedChunks: [{ type: Number, default: [] }],
    risky: { type: Boolean, default: false },
    spoofedExtension: { type: Boolean, default: false },
    removed: { type: Boolean, default: false, index: true },
    removedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    removedAt: { type: Date, default: null },
    forwardedFrom: { type: mongoose.Schema.Types.ObjectId, ref: 'Attachment', default: null },
  },
  { timestamps: true }
);

attachmentSchema.index({ storagePath: 1 });
attachmentSchema.index({ conversation: 1, createdAt: -1 });
attachmentSchema.index({ createdAt: -1 });

export const Attachment = mongoose.model('Attachment', attachmentSchema);
