import { nextSequence } from '../models/Counter.js';

const pad = (n, w = 6) => String(n).padStart(w, '0');

export async function reportReference() {
  return `FR-${new Date().getFullYear()}-${pad(await nextSequence('fieldReport'))}`;
}
export async function incidentReference() {
  return `INC-${new Date().getFullYear()}-${pad(await nextSequence('incident'), 5)}`;
}
export async function sitrepReference() {
  return `SITREP-${new Date().getFullYear()}-${pad(await nextSequence('sitrep'), 4)}`;
}
export async function agentReference(lgaCode) {
  return `AG-${lgaCode}-${pad(await nextSequence(`agent-${lgaCode}`), 4)}`;
}
