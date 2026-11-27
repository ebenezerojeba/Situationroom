/**
 * Demonstration accounts. All identities are fictional and exist only in the
 * demonstration environment. They do not represent real party officials or members.
 */
export const DEMO_PASSWORD = 'Demo@2026!';

export const DEMO_ACCOUNTS = [
  { email: 'superadmin@demo.situationroom.ng', name: 'Demo Super Administrator', role: 'super_admin', description: 'Full platform access' },
  { email: 'stateadmin@demo.situationroom.ng', name: 'Demo State Administrator', role: 'state_admin', description: 'State-level operations and reporting' },
  { email: 'lga.ikeja@demo.situationroom.ng', name: 'Demo LGA Coordinator (Ikeja)', role: 'lga_coordinator', lgaCode: 'IKJ', description: 'Ikeja LGA records and incidents; receives incident assignments' },
  { email: 'ward.ikeja@demo.situationroom.ng', name: 'Demo Ward Coordinator (Ikeja W01)', role: 'ward_coordinator', lgaCode: 'IKJ', wardIndex: 1, description: 'Single-ward records and incidents' },
  { email: 'observer@demo.situationroom.ng', name: 'Demo Field Observer', role: 'field_observer', lgaCode: 'IKJ', wardIndex: 1, puIndex: 1, description: 'Submits reports for an assigned polling unit' },
  { email: 'verifier@demo.situationroom.ng', name: 'Demo Verification Officer', role: 'verification_officer', description: 'Reviews and verifies field reports' },
  { email: 'viewer@demo.situationroom.ng', name: 'Demo Executive Viewer', role: 'viewer', description: 'Read-only executive dashboard access' },
];
