import type { SourceQuery, StepType } from '@smallseedlabs/proba-context-core';
import type { ContextItem } from '@smallseedlabs/proba-protocol';
import { z } from 'zod';
import { requireActAsAssertion, scopeParams } from '../http/actAs.js';
import type { DownstreamClient } from '../http/downstreamClient.js';

export const PLATFORM_KNOWLEDGE_SOURCE = 'proba-knowledge';

export const PLANNING_STEPS: ReadonlySet<StepType> = new Set([
  'plan_goal',
  'interpret_message',
  'propose_budget',
  'launch_campaign',
  'handle_execution_feedback',
  'autonomous_signal',
]);

const platformMinimumSchema = z
  .object({
    id: z.string().min(1).optional(),
    platform: z.string().min(1),
    objective: z.string().min(1),
    currency: z.string().min(1),
    minDailyBudget: z.number().nonnegative(),
    source: z.string().min(1),
    asOf: z.string().min(1),
    expiresAt: z.string().min(1).nullable().optional(),
    verified: z.boolean().optional(),
  })
  .passthrough();

const platformKnowledgeResponseSchema = z.union([
  z.object({ platforms: z.array(platformMinimumSchema) }).passthrough(),
  z.object({ knowledge: z.array(platformMinimumSchema) }).passthrough(),
  z.object({ items: z.array(platformMinimumSchema) }).passthrough(),
  z.array(platformMinimumSchema),
]);

type PlatformMinimum = z.infer<typeof platformMinimumSchema>;

function extractRows(parsed: z.infer<typeof platformKnowledgeResponseSchema>): PlatformMinimum[] {
  if (Array.isArray(parsed)) return parsed;
  if ('platforms' in parsed && Array.isArray(parsed.platforms)) return parsed.platforms;
  if ('knowledge' in parsed && Array.isArray(parsed.knowledge)) return parsed.knowledge;
  if ('items' in parsed && Array.isArray(parsed.items)) return parsed.items;
  return [];
}

export interface PlatformKnowledgeHttpSourceOptions {
  client: DownstreamClient;
  /** In-process cache TTL in ms. Default 60_000 ms. */
  ttlMs?: number;
  now?: () => number;
  onUnavailable?: (reason: string) => void;
}

/**
 * Fetches verified, non-expired platform budget minimums from memory-api `GET /v1/knowledge/platforms`
 * for planning steps (`plan_goal`, `interpret_message`, `propose_budget`, `launch_campaign`).
 * Always fails open (returns `[]`) if memory-api has none, is unreachable, or returns an unexpected payload.
 */
export class PlatformKnowledgeHttpSource {
  private cached: { at: number; rows: PlatformMinimum[] } | undefined;
  private readonly ttlMs: number;
  private readonly now: () => number;

  constructor(private readonly options: PlatformKnowledgeHttpSourceOptions) {
    this.ttlMs = options.ttlMs ?? 60_000;
    this.now = options.now ?? Date.now;
  }

  async fetchForStep(query: SourceQuery): Promise<ContextItem[]> {
    if (!PLANNING_STEPS.has(query.request.stepType)) return [];
    const rows = await this.readPlatforms(query);
    const nowMs = this.now();
    return rows
      .filter((row) => isVerifiedAndCurrent(row, nowMs))
      .map((row) => toKnowledgeItem(row));
  }

  private async readPlatforms(query: SourceQuery): Promise<PlatformMinimum[]> {
    if (this.cached && this.now() - this.cached.at < this.ttlMs) {
      return this.cached.rows;
    }
    try {
      const actAs = requireActAsAssertion(query);
      const scope = scopeParams(query);
      const response = await this.options.client.request({
        method: 'GET',
        path: '/v1/knowledge/platforms',
        query: { actorId: scope.actorId, workspaceId: scope.workspaceId },
        actAsAssertion: actAs,
        signal: query.signal,
      });
      const parsed = platformKnowledgeResponseSchema.safeParse(response.json);
      if (!parsed.success) {
        this.options.onUnavailable?.('platform knowledge response failed schema validation.');
        return [];
      }
      const rows = extractRows(parsed.data);
      this.cached = { at: this.now(), rows };
      return rows;
    } catch (err) {
      this.options.onUnavailable?.(err instanceof Error ? err.message : String(err));
      return [];
    }
  }
}

function isVerifiedAndCurrent(row: PlatformMinimum, nowMs: number): boolean {
  if (row.verified === false) return false;
  if (row.expiresAt) {
    const exp = Date.parse(row.expiresAt);
    if (!Number.isNaN(exp) && exp <= nowMs) return false;
  }
  return true;
}

function toKnowledgeItem(row: PlatformMinimum): ContextItem {
  const key = `${row.platform}.${row.objective}`.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
  return {
    itemId: `knowledge.platform.${key}`,
    sourceRef: { source: PLATFORM_KNOWLEDGE_SOURCE, id: row.id ?? `${row.platform}:${row.objective}` },
    trust: 'system',
    text: `Platform minimum (${row.platform} / ${row.objective}): ${row.minDailyBudget} ${row.currency}/day (source: ${row.source}, asOf: ${row.asOf}).`,
    score: 0.9,
    observedAt: row.asOf,
    data: {
      platform: row.platform,
      objective: row.objective,
      currency: row.currency,
      minDailyBudget: row.minDailyBudget,
      source: row.source,
      asOf: row.asOf,
    },
  };
}
