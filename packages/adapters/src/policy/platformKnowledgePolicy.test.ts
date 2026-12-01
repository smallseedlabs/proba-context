import { describe, expect, it } from 'vitest';
import type { PolicySource, SourceQuery } from '@smallseedlabs/proba-context-core';
import type { ContextItem } from '@smallseedlabs/proba-protocol';
import { PlatformKnowledgePolicySource } from './platformKnowledgePolicy.js';

const at = '2026-11-29T00:00:00.000Z';
const policyItem: ContextItem = { itemId: 'policy.1', sourceRef: { source: 'policy.yaml', id: '1' }, trust: 'system', text: 'Policy rule.', observedAt: at };
const knowledgeItem: ContextItem = { itemId: 'knowledge.platform.meta.conversions', sourceRef: { source: 'proba-knowledge', id: 'meta:conversions' }, trust: 'system', text: 'Platform minimum (meta / conversions): 5 USD/day.', observedAt: at };
const base: PolicySource = { fetchPolicy: async () => ({ items: [policyItem] }) };
const query = { request: { stepType: 'plan_goal' } } as SourceQuery;

describe('PlatformKnowledgePolicySource', () => {
  it('appends verified platform knowledge after base policy items', async () => {
    const source = new PlatformKnowledgePolicySource({ base, knowledge: { fetchForStep: async () => [knowledgeItem] } });
    const res = await source.fetchPolicy(query);
    expect(res.items.map((i) => i.itemId)).toEqual(['policy.1', 'knowledge.platform.meta.conversions']);
  });

  it('fails open with base policy items when knowledge fetch fails or times out', async () => {
    const reasons: string[] = [];
    const failing = new PlatformKnowledgePolicySource({
      base,
      knowledge: { fetchForStep: async () => { throw new Error('down'); } },
      onUnavailable: (r) => reasons.push(r),
    });
    expect((await failing.fetchPolicy(query)).items.map((i) => i.itemId)).toEqual(['policy.1']);

    const slow = new PlatformKnowledgePolicySource({
      base,
      timeoutMs: 10,
      knowledge: { fetchForStep: () => new Promise((r) => setTimeout(() => r([knowledgeItem]), 200)) },
      onUnavailable: (r) => reasons.push(r),
    });
    expect((await slow.fetchPolicy(query)).items.map((i) => i.itemId)).toEqual(['policy.1']);
    expect(reasons).toEqual(['down', 'platform knowledge timed out after 10ms']);
  });
});
