import { z } from 'zod';
import {
  contextRequestSchema as baseContextRequestSchema,
  stepTypeSchema as baseStepTypeSchema,
  type ContextRequest as BaseContextRequest,
} from '@smallseedlabs/proba-protocol';

/**
 * Context bridge contract, re-exported from `@smallseedlabs/proba-protocol` so that the rest of
 * the service imports it from one place and the pinned protocol version stays a single dependency.
 * Phase 4 extends `stepTypeSchema` with autonomous wake step types (`handle_execution_feedback`,
 * `autonomous_signal`).
 */
export const AUTONOMOUS_STEP_TYPES = ['handle_execution_feedback', 'autonomous_signal'] as const;

export const stepTypeSchema = z.enum([...baseStepTypeSchema.options, ...AUTONOMOUS_STEP_TYPES]);
export type StepType = z.infer<typeof stepTypeSchema>;

export const contextRequestSchema = baseContextRequestSchema.extend({
  stepType: stepTypeSchema,
});
export type ContextRequest = Omit<BaseContextRequest, 'stepType'> & { stepType: StepType };

export function validateContextRequest(input: unknown) {
  return contextRequestSchema.safeParse(input);
}

export type {
  ActAsAssertionClaims,
  AuditEvent,
  AuditEventInput,
  BrainContextAttachedDetails,
  ContextAuditDetails,
  ContextGap,
  ContextItem,
  ContextManifest,
  ContextNeed,
  ContextPacket,
  ContextSection,
  ItemTrust,
  KnownGapCode,
  SectionKind,
} from '@smallseedlabs/proba-protocol';

export {
  ACT_AS_ASSERTION_MAX_TTL_SECONDS,
  KNOWN_GAP_CODES,
  actAsAssertionClaimsSchema,
  auditEventSchema,
  brainContextAttachedDetailsSchema,
  buildAuditEvent,
  generateSpanId,
  getAuditActionInfo,
  contextAuditDetailsSchema,
  contextItemSchema,
  contextNeedSchema,
  contextPacketSchema,
  contextSectionSchema,
  itemTrustSchema,
  sectionKindSchema,
  validateActAsAssertionClaims,
  validateAuditEvent,
  validateContextNeed,
  validateContextPacket,
} from '@smallseedlabs/proba-protocol';
