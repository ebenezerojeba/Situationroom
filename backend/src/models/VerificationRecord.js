import mongoose from 'mongoose';

const verificationRecordSchema = new mongoose.Schema(
  {
    report: { type: mongoose.Schema.Types.ObjectId, ref: 'FieldReport', required: true, index: true },
    reviewer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reviewerName: String,
    action: { type: String, enum: ['start_review', 'note', 'verify', 'reject'], required: true },
    fromStatus: String,
    toStatus: String,
    notes: { type: String, maxlength: 5000 },
    checks: {
      pollingUnitMatches: Boolean,
      observerAssigned: Boolean,
      timestampsConsistent: Boolean,
      corroborated: Boolean,
    },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model('VerificationRecord', verificationRecordSchema);
