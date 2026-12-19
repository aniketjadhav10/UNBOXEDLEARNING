import { describe, expect, it, vi, afterEach } from 'vitest';
import { localDate, isDueToday, calendarDayDifference } from './date';

describe('Local scheduling dates', () => {
  it('labels yesterday correctly even when practice was a few minutes ago', () => {
    expect(calendarDayDifference(new Date(2026, 8, 7, 0, 5), new Date(2026, 8, 6, 23, 55))).toBe(1);
  });
  afterEach(() => vi.useRealTimers());
  it('keeps local midnight on its calendar day', () => {
    expect(localDate(new Date(2026, 8, 7, 0, 0))).toBe('2026-09-07');
  });
  it('keeps Sunday available for scheduling', () => {
    expect(localDate(new Date(2026, 8, 6))).toBe('2026-09-06');
  });
  it('compares timestamps using the local day', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 7, 0, 5));
    expect(isDueToday(new Date(2026, 8, 7, 0, 1).toISOString())).toBe(true);
    expect(isDueToday('2026-09-06')).toBe(false);
  });
});
