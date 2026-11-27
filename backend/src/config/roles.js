export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  STATE_ADMIN: 'state_admin',
  LGA_COORDINATOR: 'lga_coordinator',
  WARD_COORDINATOR: 'ward_coordinator',
  FIELD_OBSERVER: 'field_observer',
  VERIFICATION_OFFICER: 'verification_officer',
  VIEWER: 'viewer',
};

export const ROLE_LIST = Object.values(ROLES);

export const ROLE_LABELS = {
  super_admin: 'Super Admin',
  state_admin: 'State Admin',
  lga_coordinator: 'LGA Coordinator',
  ward_coordinator: 'Ward Coordinator',
  field_observer: 'Field Observer',
  verification_officer: 'Verification Officer',
  viewer: 'Viewer',
};

const { SUPER_ADMIN: SA, STATE_ADMIN: ST, LGA_COORDINATOR: LC, WARD_COORDINATOR: WC,
  FIELD_OBSERVER: FO, VERIFICATION_OFFICER: VO, VIEWER: VW } = ROLES;

const OPS = [SA, ST, LC, WC, VO, VW];

/** Permission → roles allowed. Enforced on every backend route. */
export const PERMISSIONS = {
  'dashboard:view': OPS,
  'geo:view': [...OPS, FO],
  'geo:manage': [SA, ST],
  'geo:import': [SA, ST],
  'agents:view': [SA, ST, LC, WC],
  'agents:manage': [SA, ST, LC],
  'agents:contact': [SA, ST, LC],
  'reports:view': OPS,
  'reports:submit': [FO],
  'reports:own': [FO],
  'reports:verify': [SA, ST, VO],
  'reports:amend': [SA, ST, FO],
  'incidents:view': [...OPS, FO],
  'incidents:create': [SA, ST, LC, WC, FO],
  'incidents:manage': [SA, ST, LC, WC],
  'incidents:assign': [SA, ST, LC],
  'analytics:view': OPS,
  'sitreps:view': OPS,
  'sitreps:generate': [SA, ST, LC],
  'users:view': [SA, ST],
  'users:manage': [SA, ST],
  'audit:view': [SA, ST],
  'settings:view': [SA, ST],
  'settings:manage': [SA],
  'events:manage': [SA, ST],
  'membership:view': [SA],
  'membership:import': [SA],
  'demo:reset': [SA],
};

export function can(role, permission) {
  return (PERMISSIONS[permission] || []).includes(role);
}

export function permissionsFor(role) {
  return Object.keys(PERMISSIONS).filter((p) => PERMISSIONS[p].includes(role));
}
