import { describe, expect, it } from 'vitest';
import { generateOccurrences } from '../lib/recurrence/schedule';
const d=(s:string)=>new Date(`${s}T00:00:00`);

describe('recurrence generation', () => {
  it('generates daily occurrences at the configured interval', () => {
    const dates=generateOccurrences({frequency:'daily',interval:2,startDate:d('2026-01-01')},d('2026-01-01'),d('2026-01-07'));
    expect(dates.map(x=>x.toISOString().slice(0,10))).toEqual(['2026-01-01','2026-01-03','2026-01-05','2026-01-07']);
  });
  it('generates weekly occurrences for selected weekdays', () => {
    const dates=generateOccurrences({frequency:'weekly',interval:1,weekdays:[1,3],startDate:d('2026-01-05')},d('2026-01-05'),d('2026-01-12'));
    expect(dates.map(x=>x.toISOString().slice(0,10))).toEqual(['2026-01-05','2026-01-07','2026-01-12']);
  });
  it('does not skip later weekdays when the query range starts mid-week', () => {
    const dates=generateOccurrences({frequency:'weekly',weekdays:[1,3,5],startDate:d('2026-01-05')},d('2026-01-07'),d('2026-01-09'));
    expect(dates.map(x=>x.toISOString().slice(0,10))).toEqual(['2026-01-07','2026-01-09']);
  });
  it('clamps monthly dates to the last day of shorter months', () => {
    const dates=generateOccurrences({frequency:'monthly',startDate:d('2026-01-31')},d('2026-01-01'),d('2026-04-30'));
    expect(dates.map(x=>x.toISOString().slice(0,10))).toEqual(['2026-01-31','2026-02-28','2026-03-31','2026-04-30']);
  });
  it('clamps leap-day yearly recurrence in non-leap years', () => {
    const dates=generateOccurrences({frequency:'yearly',startDate:d('2024-02-29')},d('2024-01-01'),d('2026-12-31'));
    expect(dates.map(x=>x.toISOString().slice(0,10))).toEqual(['2024-02-29','2025-02-28','2026-02-28']);
  });
  it('respects end date and range boundaries', () => {
    const dates=generateOccurrences({frequency:'daily',startDate:d('2026-01-01'),endDate:d('2026-01-03')},d('2026-01-02'),d('2026-01-10'));
    expect(dates.map(x=>x.toISOString().slice(0,10))).toEqual(['2026-01-02','2026-01-03']);
  });
  it('rejects invalid intervals and weekdays', () => {
    expect(()=>generateOccurrences({frequency:'daily',interval:0,startDate:d('2026-01-01')},d('2026-01-01'),d('2026-01-10'))).toThrow();
    expect(()=>generateOccurrences({frequency:'weekly',weekdays:[7],startDate:d('2026-01-01')},d('2026-01-01'),d('2026-01-10'))).toThrow();
  });
});
