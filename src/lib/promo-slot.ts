/**
 * One promotional popup per visit.
 *
 * The public site has three popups — the China Admission Kit offer, the
 * WhatsApp-group invite and the webinar invite. Each used to keep only
 * its own "already shown" flag, so one visitor could see all three in a
 * single session. Each popup now claims this shared slot before it opens;
 * once one has opened, the others stay closed until the tab is closed.
 *
 * sessionStorage-scoped on purpose: a new visit starts with an empty slot.
 * When storage is unavailable the slot reads as free (fail open), the same
 * as each popup's own flag.
 */
export type PromoId = 'kit' | 'whatsapp_group' | 'webinar';

export const PROMO_SLOT_KEY = 'sica_promo_slot';

function read(): string | null {
  try {
    return window.sessionStorage.getItem(PROMO_SLOT_KEY);
  } catch {
    return null;
  }
}

/** True when no popup has opened this visit, or `id` already owns the slot. */
export function isPromoSlotFree(id: PromoId): boolean {
  const owner = read();
  return owner === null || owner === id;
}

/**
 * Take the slot for `id`. Returns false (and changes nothing) when another
 * popup already opened this visit — the caller must then not open.
 */
export function claimPromoSlot(id: PromoId): boolean {
  if (!isPromoSlotFree(id)) return false;
  try {
    window.sessionStorage.setItem(PROMO_SLOT_KEY, id);
  } catch {
    // storage unavailable — let this popup open
  }
  return true;
}
