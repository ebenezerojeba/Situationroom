import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    actorName: String,
    actorRole: String,
    action: { type: String, required: true, index: true },
    entityType: { type: String, index: true },
    entityId: String,
    entityRef: String,
    details: mongoose.Schema.Types.Mixed,
    lga: { type: mongoose.Schema.Types.ObjectId, ref: 'LGA', index: true },
    ward: { type: mongoose.Schema.Types.ObjectId, ref: 'Ward' },
    ip: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
auditLogSchema.index({ createdAt: -1 });

export default mongoose.model('AuditLog', auditLogSchema);
