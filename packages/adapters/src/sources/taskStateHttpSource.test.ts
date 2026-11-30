import { describe, expect, it } from 'vitest';
import { sanitizeBudgetEntry } from './taskStateHttpSource.js';

describe('sanitizeBudgetEntry', () => {
  it('omits derived 7-day daily cap when total budget is present', () => {
    expect(sanitizeBudgetEntry({ daily: 1.42, total: 10, currency: 'GBP' })).toEqual({
      total: 10,
      currency: 'GBP',
    });
  });

  it('preserves daily cap on legacy daily-only goals without total', () => {
    expect(sanitizeBudgetEntry({ daily: 5, currency: 'GBP' })).toEqual({
      daily: 5,
      currency: 'GBP',
    });
  });
});
