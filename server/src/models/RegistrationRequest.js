import mongoose from 'mongoose';

const registrationRequestSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: { type: String, enum: ['pending', 'accepted', 'denied'], default: 'pending', index: true },
    // Snapshot de los datos ingresados: el historial sigue disponible aunque el usuario se elimine.
    username: { type: String, default: '' },
    fullName: { type: String, default: '' },
    email: { type: String, default: '' },
    phone: { type: String, default: '' },
    resolvedAt: { type: Date, default: null },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

registrationRequestSchema.index({ status: 1, createdAt: -1 });

export const RegistrationRequest = mongoose.model('RegistrationRequest', registrationRequestSchema);
