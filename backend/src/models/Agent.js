import mongoose from 'mongoose';

const agentSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    agentRef: { type: String, required: true, unique: true, uppercase: true, trim: true },
    type: { type: String, enum: ['observer', 'supervisor'], default: 'observer', index: true },
    lga: { type: mongoose.Schema.Types.ObjectId, ref: 'LGA', required: true, index: true },
    ward: { type: mongoose.Schema.Types.ObjectId, ref: 'Ward', index: true },
    pollingUnit: { type: mongoose.Schema.Types.ObjectId, ref: 'PollingUnit', index: true },
    supervisor: { type: mongoose.Schema.Types.ObjectId, ref: 'Agent', default: null },
    phone: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    checkIns: [
      {
        electionEvent: { type: mongoose.Schema.Types.ObjectId, ref: 'ElectionEvent' },
        at: Date,
      },
    ],
    lastActivityAt: Date,
    isDemo: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);
agentSchema.index({ 'checkIns.electionEvent': 1 });

export default mongoose.model('Agent', agentSchema);
