import {
  clearPersistedSoaState,
  normalizeSoaState,
  readPersistedSoaState,
  writePersistedSoaState,
} from "./soaState";

describe("soaState", () => {
  beforeEach(() => sessionStorage.clear());

  it("rejects missing or malformed state", () => {
    expect(normalizeSoaState(null)).toBeNull();
    expect(normalizeSoaState({ asOfDate: "08/12/2026" })).toBeNull();
  });

  it("normalizes fields", () => {
    expect(normalizeSoaState({ asOfDate: "2026-12-08", clientId: 5, currency: "SGD", loaded: 1 })).toEqual({
      asOfDate: "2026-12-08",
      clientId: "5",
      currency: "SGD",
      loaded: true,
    });
  });

  it("round-trips and clears", () => {
    const state = { asOfDate: "2026-12-08", clientId: "", currency: "USD", loaded: true };
    writePersistedSoaState(state);
    expect(readPersistedSoaState()).toEqual(state);
    clearPersistedSoaState();
    expect(readPersistedSoaState()).toBeNull();
  });
});
