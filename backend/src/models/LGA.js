import mongoose from 'mongoose';

const lgaSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    inecCode: { type: String, trim: true },
    state: { type: String, default: 'Lagos', index: true },
    /** Approximate LGA reference point for the overview map. Never a polling-unit location. */
    referencePoint: {
      lat: Number,
      lng: Number,
      source: { type: String, enum: ['approximate', 'verified'], default: 'approximate' },
    },
    dataSource: { type: String, default: 'statutory' },
  },
  { timestamps: true }
);

export default mongoose.model('LGA', lgaSchema);
