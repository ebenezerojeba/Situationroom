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
// Ward identity is the INEC ward code. Names are not unique: the INEC list itself has two wards
// in Ifako-Ijaiye (24-10-09, 24-10-10) with the same name.
wardSchema.index({ lga: 1, name: 1 });

export default mongoose.model('Ward', wardSchema);
