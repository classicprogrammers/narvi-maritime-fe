export const SOA_STATE_STORAGE_KEY = "narvi_soa_state";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Clean a persisted SOA screen state; returns null when nothing usable is stored. */
export function normalizeSoaState(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (typeof raw.asOfDate !== "string" || !ISO_DATE.test(raw.asOfDate)) return null;
  const clientId = raw.clientId == null ? "" : String(raw.clientId);
  const currency = typeof raw.currency === "string" ? raw.currency : "";
  const loaded = Boolean(raw.loaded);
  return { asOfDate: raw.asOfDate, clientId, currency, loaded };
}

export function readPersistedSoaState() {
  try {
    if (typeof sessionStorage === "undefined") return null;
    const raw = sessionStorage.getItem(SOA_STATE_STORAGE_KEY);
    return raw ? normalizeSoaState(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function writePersistedSoaState(state) {
  try {
    if (typeof sessionStorage === "undefined") return;
    sessionStorage.setItem(SOA_STATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function clearPersistedSoaState() {
  try {
    if (typeof sessionStorage === "undefined") return;
    sessionStorage.removeItem(SOA_STATE_STORAGE_KEY);
  } catch {
    // ignore
  }
}
