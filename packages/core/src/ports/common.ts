import type { ActAsAssertionClaims, ContextItem } from '@smallseedlabs/proba-protocol';
import type { ContextRequest } from '../protocol.js';

/** Identity of the caller, resolved once per request and passed to every source. */
export interface ResolvedIdentity {
  /** Subject of the assertion (the acting user). */
  subject: string;
  workspaceId: string;
  userId: string;
  goalId: string;
  threadId: string;
  scopes: readonly string[];
  /** The verified claims, when the identity came from an act-as assertion. */
  claims?: ActAsAssertionClaims;
  /**
   * Raw `X-Act-As` JWT to forward on downstream reads. Present when the identity came from an
   * assertion (Phase 3) or when a caller supplies it alongside a local identity for workstation runs.
   */
  actAsAssertion?: string;
}

/** Goal and thread context extracted for goal-aware memory recall. */
export interface GoalContext {
  title?: string;
  platform?: string;
  objective?: string;
  latestUserMessage?: string;
}

/** What every source receives: who is asking, for which request. */
export interface SourceQuery {
  identity: ResolvedIdentity;
  request: ContextRequest;
  /** Aborted when the source's timeout elapses. */
  signal?: AbortSignal;
  /** Extracted from task and conversation for goal-aware memory recall. */
  goalContext?: GoalContext;
}

/** What every source returns: citable items, newest or most relevant first. */
export interface SourceResult {
  items: ContextItem[];
}
