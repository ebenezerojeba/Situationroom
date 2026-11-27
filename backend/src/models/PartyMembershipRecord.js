import mongoose from 'mongoose';

/**
 * Restricted collection. Only roles with membership:view may read it.
 * It is never joined into operational reporting data.
 */
const partyMembershipRecordSchema = new mongoose.Schema(
  {
    membershipNumber: { type: String, required: true, unique: true, trim: true },
    fullName: { type: String, required: true, trim: true },
    lga: { type: mongoose.Schema.Types.ObjectId, ref: 'LGA', index: true },
    wardName: String,
    phone: String,
    gender: String,
    importBatch: { type: String, index: true },
    importedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export default mongoose.model('PartyMembershipRecord', partyMembershipRecordSchema);
