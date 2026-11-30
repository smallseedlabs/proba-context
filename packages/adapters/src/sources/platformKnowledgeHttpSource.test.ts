import { describe, expect, it } from 'vitest';
import { actingQuery, clientFor, jsonResponse, recordingFetch } from './__fixtures__/harness.js';
import { PLATFORM_KNOWLEDGE_SOURCE, PlatformKnowledgeHttpSource } from './platformKnowledgeHttpSource.js';

describe('PlatformKnowledgeHttpSource', () => {
  it('fetches verified, non-expired platform minimums for planning steps', async () => {
    const nowMs = Date.parse('2026-11-29T00:00:00.000Z');
    const { fetchImpl, calls } = recordingFetch(() =>
      jsonResponse(200, {
        platforms: [
          {
            id: 'meta-conversions',
            platform: 'meta',
            objective: 'conversions',
            currency: 'USD',
            minDailyBudget: 5,
            source: 'meta-ads-api',
            asOf: '2026-11-01T00:00:00.000Z',
            expiresAt: '2026-12-31T00:00:00.000Z',
            verified: true,
          },
          {
            id: 'unverified-entry',
            platform: 'tiktok',
            objective: 'traffic',
            currency: 'USD',
            minDailyBudget: 20,
            source: 'unverified',
            asOf: '2026-11-01T00:00:00.000Z',
            verified: false,
          },
          {
            id: 'expired-entry',
            platform: 'reddit',
            objective: 'traffic',
            currency: 'USD',
            minDailyBudget: 5,
            source: 'reddit-ads',
            asOf: '2025-01-01T00:00:00.000Z',
            expiresAt: '2026-01-01T00:00:00.000Z',
            verified: true,
          },
        ],
      })
    );
    const source = new PlatformKnowledgeHttpSource({
      client: clientFor('http://memory.test', 'proba-memory', fetchImpl),
      now: () => nowMs,
    });

    for (const stepType of ['plan_goal', 'interpret_message', 'propose_budget', 'launch_campaign'] as const) {
      const q = actingQuery();
      q.request = { ...q.request, stepType };
      const items = await source.fetchForStep(q);
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({
        itemId: 'knowledge.platform.meta.conversions',
        sourceRef: { source: PLATFORM_KNOWLEDGE_SOURCE, id: 'meta-conversions' },
        trust: 'system',
        data: {
          platform: 'meta',
          objective: 'conversions',
          currency: 'USD',
          minDailyBudget: 5,
          source: 'meta-ads-api',
          asOf: '2026-11-01T00:00:00.000Z',
        },
      });
    }
    // Cached across the 4 calls within TTL.
    expect(calls).toHaveLength(1);
    expect(calls[0].url.pathname).toBe('/v1/knowledge/platforms');
  });

  it('returns empty without calling memory-api for non-planning steps', async () => {
    const { fetchImpl, calls } = recordingFetch(() => jsonResponse(200, { platforms: [] }));
    const source = new PlatformKnowledgeHttpSource({
      client: clientFor('http://memory.test', 'proba-memory', fetchImpl),
    });
    const q = actingQuery();
    q.request = { ...q.request, stepType: 'review_performance' };
    expect(await source.fetchForStep(q)).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it('fails open with empty array when memory-api errors or returns invalid schema', async () => {
    const reasons: string[] = [];
    const { fetchImpl: errFetch } = recordingFetch(() => jsonResponse(503, { error: 'unavailable' }));
    const errSource = new PlatformKnowledgeHttpSource({
      client: clientFor('http://memory.test', 'proba-memory', errFetch),
      onUnavailable: (r) => reasons.push(r),
    });
    const q = actingQuery();
    q.request = { ...q.request, stepType: 'plan_goal' };
    expect(await errSource.fetchForStep(q)).toEqual([]);

    const { fetchImpl: badFetch } = recordingFetch(() => jsonResponse(200, { platforms: 'invalid' }));
    const badSource = new PlatformKnowledgeHttpSource({
      client: clientFor('http://memory.test', 'proba-memory', badFetch),
      onUnavailable: (r) => reasons.push(r),
    });
    expect(await badSource.fetchForStep(q)).toEqual([]);
    expect(reasons).toHaveLength(2);
  });
});
