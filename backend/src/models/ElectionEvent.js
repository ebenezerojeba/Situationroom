import mongoose from 'mongoose';

const electionEventSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    type: { type: String, trim: true, default: 'General' },
    date: { type: Date, required: true },
    status: { type: String, enum: ['upcoming', 'active', 'closed'], default: 'upcoming', index: true },
    isDefault: { type: Boolean, default: false },
    description: String,
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model('ElectionEvent', electionEventSchema);
