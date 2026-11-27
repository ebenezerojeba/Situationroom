export const REPORT_STATUSES = ['draft', 'submitted', 'awaiting_review', 'under_verification', 'verified', 'rejected'];
export const REPORT_STATUS_LABELS = {
  draft: 'Draft',
  submitted: 'Submitted',
  awaiting_review: 'Awaiting Review',
  under_verification: 'Under Verification',
  verified: 'Verified',
  rejected: 'Rejected',
};
export const PENDING_REPORT_STATUSES = ['submitted', 'awaiting_review', 'under_verification'];
export const FINAL_REPORT_STATUSES = ['submitted', 'awaiting_review', 'under_verification', 'verified', 'rejected'];

/* Polling Units Monitor's Report Sheet (mock accreditation and voting exercise) */
export const YES_NO = ['yes', 'no'];
export const BVAS_PERFORMANCE = ['good', 'fair', 'poor', 'not_observed'];
export const TRANSMISSION_STATUSES = ['successful', 'delayed', 'failed', 'not_observed'];
export const VOTING_SMOOTHNESS = ['very_smooth', 'smooth', 'some_difficulties', 'not_smooth'];

export const COMMENCEMENT_STATUSES = ['commenced_on_time', 'commenced_late', 'not_commenced', 'not_observed'];
export const MATERIAL_STATUSES = ['complete', 'partial', 'not_available', 'not_observed'];

export const INCIDENT_CATEGORIES = [
  'missing_materials',
  'administrative_delay',
  'technical_difficulty',
  'accessibility_issue',
  'pu_interruption',
  'other',
];
export const INCIDENT_CATEGORY_LABELS = {
  missing_materials: 'Missing election materials',
  administrative_delay: 'Administrative delays',
  technical_difficulty: 'Technical difficulties',
  accessibility_issue: 'Accessibility issues',
  pu_interruption: 'Polling-unit interruptions',
  other: 'Other administrative observations',
};
export const INCIDENT_STATUSES = ['open', 'under_review', 'assigned', 'resolved', 'closed'];
export const INCIDENT_PRIORITIES = ['low', 'medium', 'high', 'critical'];
export const OPEN_INCIDENT_STATUSES = ['open', 'under_review', 'assigned'];

/** Polling-unit status categories used by the monitoring map and directory. */
export const PU_STATUS = {
  VERIFIED: 'verified',
  AWAITING: 'awaiting_verification',
  NONE: 'no_report',
  INCIDENT: 'incident',
};
