import type { PolicySource, SourceQuery, SourceResult } from '@smallseedlabs/proba-context-core';
import type { ContextItem } from '@smallseedlabs/proba-protocol';

export interface PlatformKnowledgeFetcher {
  fetchForStep(query: SourceQuery): Promise<ContextItem[]>;
}

export interface PlatformKnowledgePolicySourceOptions {
  /** Base policy source (policy.yaml + optional self core). Always served. */
  base: PolicySource;
  /** Dynamic platform knowledge from memory-api. */
  knowledge: PlatformKnowledgeFetcher;
  /** Maximum time platform knowledge may take before failing open. Default 400 ms. */
  timeoutMs?: number;
  onUnavailable?: (reason: string) => void;
}

/**
 * Appends verified, non-expired platform minimums after the base policy statements for planning steps.
 * Failing or slow platform knowledge never fails the policy section: it fails open with `[]`.
 */
export class PlatformKnowledgePolicySource implements PolicySource {
  constructor(private readonly options: PlatformKnowledgePolicySourceOptions) {}

  async fetchPolicy(query: SourceQuery): Promise<SourceResult> {
    const [base, knowledge] = await Promise.all([this.options.base.fetchPolicy(query), this.readKnowledge(query)]);
    return { items: [...base.items, ...knowledge] };
  }

  private async readKnowledge(query: SourceQuery): Promise<ContextItem[]> {
    const timeoutMs = this.options.timeoutMs ?? 400;
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        this.options.knowledge.fetchForStep(query),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`platform knowledge timed out after ${timeoutMs}ms`)), timeoutMs);
        }),
      ]);
    } catch (err) {
      this.options.onUnavailable?.(err instanceof Error ? err.message : String(err));
      return [];
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
