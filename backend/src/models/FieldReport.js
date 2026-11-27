import mongoose from 'mongoose';
import {
  REPORT_STATUSES, COMMENCEMENT_STATUSES, MATERIAL_STATUSES, YES_NO, BVAS_PERFORMANCE, TRANSMISSION_STATUSES, VOTING_SMOOTHNESS,
} from '../config/constants.js';

/**
 * Report content follows the Polling Units Monitor's Report Sheet.
 * `arrivalTime` is the time of arrival of INEC officials.
 * The commencement / materials fields are retained for earlier report formats.
 */
const contentFields = {
  arrivalTime: Date,
  inecOfficialsCount: { type: Number, min: 0, max: 100 },
  apcAgentPresent: { type: String, enum: YES_NO },
  bvasPerformance: { type: String, enum: BVAS_PERFORMANCE },
  accreditationChallenges: { type: String, maxlength: 2000 },
  transmission: { type: String, enum: TRANSMISSION_STATUSES },
  votingSmoothness: { type: String, enum: VOTING_SMOOTHNESS },
  votersPresent: { type: Number, min: 0, max: 100000 },
  accreditationStatus: { type: String, enum: COMMENCEMENT_STATUSES },
  votingStatus: { type: String, enum: COMMENCEMENT_STATUSES },
  materialsStatus: { type: String, enum: MATERIAL_STATUSES },
  materialsNotes: { type: String, maxlength: 2000 },
  observations: { type: String, maxlength: 5000 },
  comments: { type: String, maxlength: 5000 },
};

export const REPORT_CONTENT_KEYS = Object.keys(contentFields);

const fieldReportSchema = new mongoose.Schema(
  {
    reference: { type: String, required: true, unique: true },
    electionEvent: { type: mongoose.Schema.Types.ObjectId, ref: 'ElectionEvent', required: true, index: true },
    pollingUnit: { type: mongoose.Schema.Types.ObjectId, ref: 'PollingUnit', required: true, index: true },
    ward: { type: mongoose.Schema.Types.ObjectId, ref: 'Ward', required: true, index: true },
    lga: { type: mongoose.Schema.Types.ObjectId, ref: 'LGA', required: true, index: true },
    observer: { type: mongoose.Schema.Types.ObjectId, ref: 'Agent', required: true, index: true },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    ...contentFields,
    status: { type: String, enum: REPORT_STATUSES, default: 'draft', index: true },
    /** True once finally submitted. Enforces one final report per observer + polling unit + event. */
    isFinal: { type: Boolean, default: false },
    submittedAt: { type: Date, index: true },
    /** Immutable snapshot of the content at the moment of final submission. */
    original: { type: Object, default: null },
    amendments: [
      {
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        byName: String,
        at: { type: Date, default: Date.now },
        reason: { type: String, required: true },
        changes: [{ field: String, from: mongoose.Schema.Types.Mixed, to: mongoose.Schema.Types.Mixed }],
      },
    ],
    verification: {
      reviewer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      notes: String,
      decidedAt: Date,
      startedAt: Date,
    },
    clientSubmissionId: { type: String },
    isDemo: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

fieldReportSchema.index(
  { electionEvent: 1, pollingUnit: 1, observer: 1 },
  { unique: true, partialFilterExpression: { isFinal: true } }
);
fieldReportSchema.index({ clientSubmissionId: 1 }, { unique: true, sparse: true });
fieldReportSchema.index({ electionEvent: 1, status: 1, submittedAt: -1 });

export default mongoose.model('FieldReport', fieldReportSchema);
