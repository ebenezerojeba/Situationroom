import mongoose from 'mongoose';
import { INCIDENT_CATEGORIES, INCIDENT_STATUSES, INCIDENT_PRIORITIES } from '../config/constants.js';

const incidentSchema = new mongoose.Schema(
  {
    reference: { type: String, required: true, unique: true },
    electionEvent: { type: mongoose.Schema.Types.ObjectId, ref: 'ElectionEvent', required: true, index: true },
    pollingUnit: { type: mongoose.Schema.Types.ObjectId, ref: 'PollingUnit', required: true, index: true },
    ward: { type: mongoose.Schema.Types.ObjectId, ref: 'Ward', required: true, index: true },
    lga: { type: mongoose.Schema.Types.ObjectId, ref: 'LGA', required: true, index: true },
    category: { type: String, enum: INCIDENT_CATEGORIES, required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, required: true, maxlength: 5000 },
    priority: { type: String, enum: INCIDENT_PRIORITIES, default: 'medium', index: true },
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    assignedSupervisor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    status: { type: String, enum: INCIDENT_STATUSES, default: 'open', index: true },
    /** Incidents are documented observations, not established facts, until confirmed by review. */
    confirmation: { type: String, enum: ['unconfirmed', 'confirmed', 'not_substantiated'], default: 'unconfirmed' },
    resolutionNotes: String,
    resolvedAt: Date,
    history: [
      {
        at: { type: Date, default: Date.now },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        byName: String,
        action: String,
        from: String,
        to: String,
        note: String,
      },
    ],
    isDemo: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);
incidentSchema.index({ electionEvent: 1, status: 1, createdAt: -1 });

export default mongoose.model('Incident', incidentSchema);
