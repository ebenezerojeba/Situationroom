import mongoose from 'mongoose';

const wardSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    lga: { type: mongoose.Schema.Types.ObjectId, ref: 'LGA', required: true, index: true },
    isDemo: { type: Boolean, default: false, index: true },
    dataSource: { type: String, default: 'manual' },
  },
  { timestamps: true }
);
wardSchema.index({ lga: 1, name: 1 }, { unique: true });

export default mongoose.model('Ward', wardSchema);
