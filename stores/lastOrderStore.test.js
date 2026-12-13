import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { useLastOrderStore } from './lastOrderStore';

const session = { paymentIntentId: 'pi_1', clientSecret: 'pi_1_secret' };
const HOUR = 60 * 60 * 1000;

function store(savedAt) {
  localStorage.setItem(
    'esk-last-order',
    JSON.stringify({ state: { session, savedAt }, version: 0 })
  );
}

describe('useLastOrderStore', () => {
  beforeEach(() => {
    useLastOrderStore.getState().clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps a session stored less than 24 hours ago', async () => {
    store(Date.now() - 23 * HOUR);
    await useLastOrderStore.persist.rehydrate();
    expect(useLastOrderStore.getState().session).toEqual(session);
  });

  it('ignores a session stored more than 24 hours ago', async () => {
    store(Date.now() - 25 * HOUR);
    await useLastOrderStore.persist.rehydrate();
    expect(useLastOrderStore.getState().session).toBeNull();
  });

  it('ignores a session stored without a timestamp (written before sessions expired)', async () => {
    store(undefined);
    await useLastOrderStore.persist.rehydrate();
    expect(useLastOrderStore.getState().session).toBeNull();
  });

  it('stamps the time when a session is saved', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    useLastOrderStore.getState().setSession(session);
    expect(useLastOrderStore.getState().savedAt).toBe(Date.parse('2026-01-01T00:00:00Z'));
  });
});
