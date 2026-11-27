const TZ = 'Africa/Lagos';

export const fmtNum = (n) => (n === null || n === undefined ? '—' : Number(n).toLocaleString('en-GB'));
export const fmtPct = (n) => (n === null || n === undefined ? '—' : `${Number(n).toFixed(1)}%`);

export function fmtDateTime(d) {
  if (!d) return '—';
  return new Date(d).toLocaleString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}
export function fmtDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' });
}
export function fmtTime(d) {
  if (!d) return '—';
  return new Date(d).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
}
export function timeAgo(d) {
  if (!d) return '—';
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return fmtDate(d);
}
/** Value for <input type="datetime-local"> in local time. */
export function toLocalInput(d) {
  if (!d) return '';
  const dt = new Date(d);
  const off = dt.getTimezoneOffset();
  return new Date(dt.getTime() - off * 60000).toISOString().slice(0, 16);
}

export const REPORT_STATUS = {
  draft: { label: 'Draft', tone: 'slate' },
  submitted: { label: 'Submitted', tone: 'blue' },
  awaiting_review: { label: 'Awaiting Review', tone: 'gold' },
  under_verification: { label: 'Under Verification', tone: 'violet' },
  verified: { label: 'Verified', tone: 'green' },
  rejected: { label: 'Rejected', tone: 'red' },
};

export const PU_STATUS = {
  verified: { label: 'Verified report received', short: 'Verified', color: '#0b6b3a', tone: 'green' },
  awaiting_verification: { label: 'Report awaiting verification', short: 'Awaiting verification', color: '#d4a017', tone: 'gold' },
  no_report: { label: 'No report received', short: 'No report', color: '#8a96a0', tone: 'slate' },
  incident: { label: 'Administrative incident documented', short: 'Incident documented', color: '#c2410c', tone: 'orange' },
};

export const INCIDENT_STATUS = {
  open: { label: 'Open', tone: 'red' },
  under_review: { label: 'Under Review', tone: 'gold' },
  assigned: { label: 'Assigned', tone: 'blue' },
  resolved: { label: 'Resolved', tone: 'green' },
  closed: { label: 'Closed', tone: 'slate' },
};

export const PRIORITY = {
  low: { label: 'Low', tone: 'slate' },
  medium: { label: 'Medium', tone: 'blue' },
  high: { label: 'High', tone: 'orange' },
  critical: { label: 'Critical', tone: 'red' },
};

export const CONFIRMATION = {
  unconfirmed: { label: 'Unconfirmed observation', tone: 'slate' },
  confirmed: { label: 'Confirmed', tone: 'green' },
  not_substantiated: { label: 'Not substantiated', tone: 'red' },
};

/* Polling Units Monitor's Report Sheet vocabularies */
export const YES_NO = { yes: 'Yes', no: 'No' };
export const BVAS = { good: 'Good', fair: 'Fair', poor: 'Poor', not_observed: 'Not observed' };
export const TRANSMISSION = { successful: 'Successful', delayed: 'Delayed', failed: 'Failed', not_observed: 'Not observed' };
export const SMOOTHNESS = { very_smooth: 'Very smooth', smooth: 'Smooth', some_difficulties: 'Some difficulties', not_smooth: 'Not smooth' };

export const COMMENCEMENT = {
  commenced_on_time: 'Commenced on time',
  commenced_late: 'Commenced late',
  not_commenced: 'Not commenced',
  not_observed: 'Not observed',
};
export const MATERIALS = {
  complete: 'Complete',
  partial: 'Partially available',
  not_available: 'Not available',
  not_observed: 'Not observed',
};

export const INCIDENT_CATEGORY = {
  missing_materials: 'Missing election materials',
  administrative_delay: 'Administrative delays',
  technical_difficulty: 'Technical difficulties',
  accessibility_issue: 'Accessibility issues',
  pu_interruption: 'Polling-unit interruptions',
  other: 'Other administrative observations',
};

export const FIELD_LABELS = {
  arrivalTime: 'Time of arrival of INEC officials',
  inecOfficialsCount: 'How many INEC officials',
  apcAgentPresent: 'Is APC party agent present',
  bvasPerformance: 'BVAS performance',
  accreditationChallenges: 'Accreditation challenges (if any)',
  transmission: 'Transmission',
  votingSmoothness: 'How smooth (voting)',
  votersPresent: 'How many voters present',
  accreditationStatus: 'Accreditation commencement',
  votingStatus: 'Voting commencement',
  materialsStatus: 'Election materials',
  materialsNotes: 'Materials notes',
  observations: 'Observations or suggestions',
  comments: 'Additional comments',
};

export function displayField(field, value) {
  if (value === null || value === undefined || value === '') return '—';
  if (field === 'arrivalTime') return fmtDateTime(value);
  if (field === 'accreditationStatus' || field === 'votingStatus') return COMMENCEMENT[value] || value;
  if (field === 'materialsStatus') return MATERIALS[value] || value;
  if (field === 'apcAgentPresent') return YES_NO[value] || value;
  if (field === 'bvasPerformance') return BVAS[value] || value;
  if (field === 'transmission') return TRANSMISSION[value] || value;
  if (field === 'votingSmoothness') return SMOOTHNESS[value] || value;
  return String(value);
}

export function actionLabel(action) {
  const map = {
    'report.submitted': 'Report submitted',
    'report.amended': 'Report amended',
    'report.draft_saved': 'Draft saved',
    'verification.verify': 'Report verified',
    'verification.reject': 'Report rejected',
    'verification.start_review': 'Verification started',
    'verification.note': 'Verification note',
    'incident.created': 'Incident documented',
    'incident.assigned': 'Incident assigned',
    'incident.status_changed': 'Incident status changed',
    'incident.note_added': 'Incident note added',
    'agent.checked_in': 'Agent checked in',
    'sitrep.generated': 'Situation report generated',
  };
  return map[action] || action.replace(/[._]/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}
