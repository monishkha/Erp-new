import { describe, expect, it } from 'vitest';
import { serverTimestamp, Timestamp } from 'firebase/firestore';
import { cleanPayload, makeId, tsToIso } from '../erpDb';

class MockSentinelFieldValue {
  readonly _methodName = 'serverTimestamp';
}

describe('erpDb serialization & helpers', () => {
  it('preserves Firestore FieldValue sentinels, Date, and Timestamp instances in cleanPayload', () => {
    const sentinel = serverTimestamp();
    const mockSentinel = new MockSentinelFieldValue();
    const nowDate = new Date('2026-06-15T10:30:00.000Z');
    const fbTimestamp = Timestamp.fromDate(nowDate);

    const input = {
      name: 'Greenwood Public School',
      optionalNote: undefined,
      nested: {
        createdAt: sentinel,
        customTs: fbTimestamp,
        jsDate: nowDate,
        mockSentinel,
        missingField: undefined,
      },
      tags: ['cbse', undefined, 'active'],
    };

    const cleaned = cleanPayload(input);

    expect(cleaned.name).toBe('Greenwood Public School');
    expect('optionalNote' in cleaned).toBe(false);
    expect(cleaned.nested.createdAt).toBe(sentinel);
    expect(cleaned.nested.customTs).toBe(fbTimestamp);
    expect(cleaned.nested.jsDate).toBe(nowDate);
    expect(cleaned.nested.mockSentinel).toBe(mockSentinel);
    expect('missingField' in cleaned.nested).toBe(false);
    expect(cleaned.tags).toEqual(['cbse', 'active']);
  });

  it('generates distinct alphanumeric-safe IDs via makeId', () => {
    const ids = new Set(Array.from({ length: 50 }, () => makeId('aud')));
    expect(ids.size).toBe(50);
    for (const id of ids) {
      expect(id).toMatch(/^aud_[a-zA-Z0-9_-]+$/);
    }
  });

  it('normalizes Firestore timestamps and ISO strings consistently via tsToIso', () => {
    expect(tsToIso('2026-01-02T03:04:05.000Z')).toBe('2026-01-02T03:04:05.000Z');
    const ts = Timestamp.fromDate(new Date('2026-03-04T05:06:07.000Z'));
    expect(tsToIso(ts)).toBe('2026-03-04T05:06:07.000Z');
    expect(tsToIso({ seconds: 1700000000 })).toBe(new Date(1700000000 * 1000).toISOString());
  });
});
