import { localDate } from '@/domain/time';
import { FakeClock } from '@/testing/fakes/fake-clock';

import { DeviceCalendar } from './device-calendar';

describe('DeviceCalendar', () => {
  // 14 Oct 2026, 09:41:05 local time, whatever zone the test machine is in.
  const now = new Date(2026, 9, 14, 9, 41, 5).getTime();
  const calendar = new DeviceCalendar(new FakeClock(now));

  test('today is the local day', () => {
    expect(calendar.today()).toBe('2026-10-14');
  });

  test('a chosen day keeps the current wall-clock time', () => {
    const at = new Date(calendar.atCurrentTime(localDate('2026-10-05')));
    expect([at.getFullYear(), at.getMonth(), at.getDate()]).toEqual([2026, 9, 5]);
    expect([at.getHours(), at.getMinutes(), at.getSeconds()]).toEqual([9, 41, 5]);
  });

  test('instantAt and timeOf use local wall-clock time', () => {
    const at = calendar.instantAt(localDate('2026-10-05'), { hours: 23, minutes: 15 });
    expect(new Date(at).getDate()).toBe(5);
    expect(calendar.timeOf(at)).toEqual({ hours: 23, minutes: 15 });
  });

  test('reports an IANA time zone', () => {
    expect(calendar.timeZone()).toMatch(/\w/);
  });
});
