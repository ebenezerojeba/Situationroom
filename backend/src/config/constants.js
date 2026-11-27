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
