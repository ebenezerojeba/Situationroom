import mongoose from 'mongoose';

const situationReportSchema = new mongoose.Schema(
  {
    reference: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    electionEvent: { type: mongoose.Schema.Types.ObjectId, ref: 'ElectionEvent', required: true, index: true },
    periodStart: Date,
    periodEnd: Date,
    lga: { type: mongoose.Schema.Types.ObjectId, ref: 'LGA', default: null },
    summary: String,
    snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
    generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    preparedByName: String,
    preparedByRole: String,
    containsDemoData: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model('SituationReport', situationReportSchema);
