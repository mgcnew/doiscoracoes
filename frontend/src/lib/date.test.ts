import { describe, expect, it } from 'vitest';
import { isValidDate } from './date';

describe('isValidDate', () => {
  it('aceita datas reais e recusa as demais', () => {
    expect(isValidDate('05/12/2026')).toBe(true);
    expect(isValidDate('31/02/2026')).toBe(false);
    expect(isValidDate('5/12/2026')).toBe(false);
    expect(isValidDate('')).toBe(false);
  });
});
