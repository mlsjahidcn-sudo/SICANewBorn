import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PROMO_SLOT_KEY, claimPromoSlot, isPromoSlotFree } from '@/lib/promo-slot';

describe('promo slot — one popup per visit', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('lets the first popup claim the slot', () => {
    expect(isPromoSlotFree('kit')).toBe(true);
    expect(claimPromoSlot('kit')).toBe(true);
    expect(window.sessionStorage.getItem(PROMO_SLOT_KEY)).toBe('kit');
  });

  it('refuses every other popup once one has opened', () => {
    claimPromoSlot('webinar');
    expect(claimPromoSlot('kit')).toBe(false);
    expect(claimPromoSlot('whatsapp_group')).toBe(false);
    expect(window.sessionStorage.getItem(PROMO_SLOT_KEY)).toBe('webinar');
  });

  it('lets the owner claim again (same popup re-mounting on a new page)', () => {
    claimPromoSlot('whatsapp_group');
    expect(isPromoSlotFree('whatsapp_group')).toBe(true);
    expect(claimPromoSlot('whatsapp_group')).toBe(true);
  });

  it('fails open when sessionStorage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(claimPromoSlot('kit')).toBe(true);
  });
});
