import mongoose from 'mongoose';

const pollingUnitSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    ward: { type: mongoose.Schema.Types.ObjectId, ref: 'Ward', required: true, index: true },
    lga: { type: mongoose.Schema.Types.ObjectId, ref: 'LGA', required: true, index: true },
    address: { type: String, trim: true },
    /** Only populated from verified sources. Unverified units appear in the directory, not on the map. */
    location: {
      lat: Number,
      lng: Number,
      verified: { type: Boolean, default: false },
    },
    isDemo: { type: Boolean, default: false, index: true },
    dataSource: { type: String, default: 'manual' },
  },
  { timestamps: true }
);

export default mongoose.model('PollingUnit', pollingUnitSchema);
