import { describe, expect, it } from 'vitest';
import { bookedMinutes, dayCapacityMinutes, evaluateWeakDay, isCouponValidOn, weakDayCouponCode } from './weakDay';

const TUE = 2;
const hours = [{ weekday: TUE, start: '09:00', end: '18:00' }];

describe('dayCapacityMinutes', () => {
  it('sums each professional working minutes (company hours when professional has none)', () => {
    expect(dayCapacityMinutes({ weekday: TUE, companyHours: hours, professionals: [{ id: 'a' }, { id: 'b' }], blocks: [] })).toBe(2 * 540);
  });

  it('intersects professional hours with company hours', () => {
    const pros = [{ id: 'a', workingHours: [{ weekday: TUE, start: '12:00', end: '20:00' }] }];
    expect(dayCapacityMinutes({ weekday: TUE, companyHours: hours, professionals: pros, blocks: [] })).toBe(360);
  });

  it('subtracts blocks: shared block hits everyone, own block only that professional; overlaps count once', () => {
    const blocks = [
      { start: 12 * 60, end: 13 * 60, professionalKey: null },
      { start: 12 * 60 + 30, end: 14 * 60, professionalKey: 'a' },
    ];
    // a: 540 - (12:00..14:00 = 120) ; b: 540 - 60
    expect(dayCapacityMinutes({ weekday: TUE, companyHours: hours, professionals: [{ id: 'a' }, { id: 'b' }], blocks })).toBe(420 + 480);
  });

  it('closed day = 0', () => {
    expect(dayCapacityMinutes({ weekday: 0, companyHours: hours, professionals: [{ id: 'a' }], blocks: [] })).toBe(0);
  });
});

describe('bookedMinutes', () => {
  it('uses service duration, 30 when unknown', () => {
    const d = new Map([['corte', 45]]);
    expect(bookedMinutes([{ serviceKey: 'corte' }, { serviceKey: null }, { serviceKey: 'x' }], d)).toBe(45 + 30 + 30);
  });
});

describe('evaluateWeakDay', () => {
  const week = (bookedAtLead: number, bookedFinal = 100) => ({ capacity: 1000, bookedAtLead, bookedFinal });

  it('weak when now is 30% or more below the same-lead baseline with >= 4 weeks', () => {
    const r = evaluateWeakDay({ capacity: 1000, booked: 350, samples: [week(500), week(500), week(500), week(500)] });
    expect(r).toMatchObject({ weak: true, occupancyNow: 0.35, baseline: 0.5, weeks: 4 });
  });

  it('not weak at only 20% below', () => {
    expect(evaluateWeakDay({ capacity: 1000, booked: 400, samples: [week(500), week(500), week(500), week(500)] }).weak).toBe(false);
  });

  it('needs 4 weeks with data (weeks with no booking or no capacity do not count)', () => {
    const samples = [week(500), week(500), week(500), week(0, 0), { capacity: 0, bookedAtLead: 0, bookedFinal: 0 }];
    expect(evaluateWeakDay({ capacity: 1000, booked: 0, samples })).toMatchObject({ weak: false, weeks: 3 });
  });

  it('closed day (capacity 0) is never weak', () => {
    expect(evaluateWeakDay({ capacity: 0, booked: 0, samples: [week(500), week(500), week(500), week(500)] }).weak).toBe(false);
  });
});

describe('coupon helpers', () => {
  it('validDate restricts the coupon to that day; no validDate = any day', () => {
    expect(isCouponValidOn({ validDate: '2026-12-08' }, '2026-12-08')).toBe(true);
    expect(isCouponValidOn({ validDate: '2026-12-08' }, '2026-12-09')).toBe(false);
    expect(isCouponValidOn(null, '2026-12-09')).toBe(true);
  });

  it('readable code from weekday + percent', () => {
    expect(weakDayCouponCode('2026-12-08', 15)).toBe('TERCA15');
    expect(weakDayCouponCode('2026-12-12', 10)).toBe('SABADO10');
  });
});
