import { z } from 'zod';
import { ROLE_LIST } from '../config/roles.js';
import {
  COMMENCEMENT_STATUSES, MATERIAL_STATUSES, INCIDENT_CATEGORIES, YES_NO, BVAS_PERFORMANCE, TRANSMISSION_STATUSES, VOTING_SMOOTHNESS, INCIDENT_PRIORITIES, INCIDENT_STATUSES,
} from '../config/constants.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'must be a valid id');
const optId = objectId.optional().nullable().or(z.literal('').transform(() => null));
const text = (max) => z.string().trim().max(max);
const optText = (max) => text(max).optional().nullable();
const optDate = z.coerce.date().optional().nullable();
const password = z.string().min(8, 'must be at least 8 characters').max(128);

export const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(128),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: password,
});

export const eventSchema = z.object({
  name: text(160).min(3),
  type: optText(60),
  date: z.coerce.date(),
  status: z.enum(['upcoming', 'active', 'closed']).optional(),
  description: optText(1000),
});

export const lgaUpdateSchema = z.object({
  referencePoint: z
    .object({ lat: z.number().min(6.2).max(6.8), lng: z.number().min(2.6).max(4.4), source: z.enum(['approximate', 'verified']) })
    .optional(),
});

export const wardSchema = z.object({
  name: text(160).min(2),
  code: text(40).min(2),
  lga: objectId,
});

export const pollingUnitSchema = z.object({
  name: text(200).min(2),
  code: text(60).min(2),
  ward: objectId,
  address: optText(300),
  location: z
    .object({
      lat: z.number().min(6.2).max(6.8).optional().nullable(),
      lng: z.number().min(2.6).max(4.4).optional().nullable(),
      verified: z.boolean().optional(),
    })
    .optional(),
});

export const agentSchema = z.object({
  fullName: text(120).min(3),
  agentRef: optText(40),
  type: z.enum(['observer', 'supervisor']).default('observer'),
  lga: objectId,
  ward: optId,
  pollingUnit: optId,
  supervisor: optId,
  phone: optText(30),
  email: z.string().trim().email().max(160).optional().nullable().or(z.literal('').transform(() => null)),
});

export const agentUpdateSchema = agentSchema.partial();

export const statusSchema = z.object({ status: z.enum(['active', 'inactive']) });

const optInt = (max) => z.coerce.number().int().min(0).max(max).optional().nullable();
const reportContent = {
  arrivalTime: optDate,
  inecOfficialsCount: optInt(100),
  apcAgentPresent: z.enum(YES_NO).optional().nullable(),
  bvasPerformance: z.enum(BVAS_PERFORMANCE).optional().nullable(),
  accreditationChallenges: optText(2000),
  transmission: z.enum(TRANSMISSION_STATUSES).optional().nullable(),
  votingSmoothness: z.enum(VOTING_SMOOTHNESS).optional().nullable(),
  votersPresent: optInt(100000),
  accreditationStatus: z.enum(COMMENCEMENT_STATUSES).optional().nullable(),
  votingStatus: z.enum(COMMENCEMENT_STATUSES).optional().nullable(),
  materialsStatus: z.enum(MATERIAL_STATUSES).optional().nullable(),
  materialsNotes: optText(2000),
  observations: optText(5000),
  comments: optText(5000),
};

export const reportSchema = z.object({
  electionEvent: optId,
  pollingUnit: objectId,
  action: z.enum(['draft', 'submit']).default('draft'),
  clientSubmissionId: z.string().trim().min(8).max(80).optional(),
  ...reportContent,
});

export const reportUpdateSchema = z.object({
  action: z.enum(['draft', 'submit']).default('draft'),
  clientSubmissionId: z.string().trim().min(8).max(80).optional(),
  ...reportContent,
});

export const amendSchema = z.object({
  reason: text(1000).min(5, 'must explain the correction (min 5 characters)'),
  ...reportContent,
});

export const verificationNoteSchema = z.object({ notes: text(5000).min(2) });

export const verificationDecisionSchema = z.object({
  decision: z.enum(['verify', 'reject']),
  notes: text(5000).min(5, 'must record the reason for the decision (min 5 characters)'),
  checks: z
    .object({
      pollingUnitMatches: z.boolean().optional(),
      observerAssigned: z.boolean().optional(),
      timestampsConsistent: z.boolean().optional(),
      corroborated: z.boolean().optional(),
    })
    .optional(),
});

export const incidentSchema = z.object({
  electionEvent: optId,
  pollingUnit: objectId,
  category: z.enum(INCIDENT_CATEGORIES),
  title: text(160).min(5),
  description: text(5000).min(10),
  priority: z.enum(INCIDENT_PRIORITIES).default('medium'),
  assignedSupervisor: optId,
});

export const incidentStatusSchema = z.object({
  status: z.enum(INCIDENT_STATUSES),
  note: optText(2000),
  resolutionNotes: optText(5000),
});

export const incidentAssignSchema = z.object({
  assignedSupervisor: objectId,
  note: optText(2000),
});

export const incidentNoteSchema = z.object({
  note: text(2000).min(2),
  confirmation: z.enum(['unconfirmed', 'confirmed', 'not_substantiated']).optional(),
  priority: z.enum(INCIDENT_PRIORITIES).optional(),
});

export const userCreateSchema = z.object({
  name: text(120).min(3),
  email: z.string().trim().email().max(160),
  password,
  role: z.enum(ROLE_LIST),
  phone: optText(30),
  assignedLga: optId,
  assignedWard: optId,
  agent: optId,
});

export const userUpdateSchema = z.object({
  name: text(120).min(3).optional(),
  role: z.enum(ROLE_LIST).optional(),
  phone: optText(30),
  assignedLga: optId,
  assignedWard: optId,
});

export const resetPasswordSchema = z.object({ password });

export const sitrepSchema = z.object({
  electionEvent: optId,
  title: optText(200),
  periodStart: optDate,
  periodEnd: optDate,
  lga: optId,
});

export const settingsSchema = z.object({
  activeElectionEvent: optId,
  situationRoomTitle: optText(160),
  notifyOnNewReport: z.boolean().optional(),
  requireVerificationChecklist: z.boolean().optional(),
  operationalNotice: optText(500),
});
