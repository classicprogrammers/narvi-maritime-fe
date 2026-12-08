import {
  buildUnassignedNote,
  buildUndatedNote,
  teamMemberLine,
  teamMembers,
} from "./ledgerDashboardTeams";

const money = (n) => Number(n).toFixed(2);

describe("ledgerDashboardTeams", () => {
  test("teamMembers falls back to the frontend constants, sorted", () => {
    expect(teamMembers("singapore", undefined)).toEqual(["Alexandra", "Bali", "Martin"]);
    expect(teamMembers("greece", undefined)).toEqual(["Amanta", "Igor", "Tasos"]);
  });

  test("teamMembers prefers response names, trimmed and de-duplicated case-insensitively", () => {
    const teams = [{ key: "greece", pic_names: ["igor ", "Tasos", "Amanta", "Igor"] }];
    expect(teamMembers("greece", teams)).toEqual(["Amanta", "igor", "Tasos"]);
  });

  test("teamMembers falls back only when the team is missing from the response; empty names stay empty; unknown team gives []", () => {
    expect(teamMembers("greece", [{ key: "greece", pic_names: [] }])).toEqual([]);
    expect(teamMemberLine("greece", [{ key: "greece", pic_names: [] }])).toBe("Team Greece: no PIC assigned");
    expect(teamMembers("greece", [{ key: "greece" }])).toEqual(["Amanta", "Igor", "Tasos"]);
    expect(teamMembers("singapore", [{ key: "greece", pic_names: ["X"] }])).toEqual(["Alexandra", "Bali", "Martin"]);
    expect(teamMembers("mars", [{ key: "mars", pic_names: ["X"] }])).toEqual([]);
  });

  test("teamMemberLine uses the response teams (confirmed shape) over the constants", () => {
    const teams = [
      { key: "singapore", label: "Singapore", pic_ids: [1, 2], pic_names: ["Bali", "Martin"] },
      { key: "greece", label: "Greece", pic_ids: [3], pic_names: ["Tasos"] },
    ];
    expect(teamMemberLine("singapore", teams)).toBe("Team Singapore: Bali, Martin");
    expect(teamMemberLine("greece", teams)).toBe("Team Greece: Tasos");
  });

  test("buildUnassignedNote with a confirmed-shape breakdown", () => {
    expect(
      buildUnassignedNote(
        {
          total_usd: 9,
          no_so_usd: 0,
          no_pic_usd: 2,
          other_pic_usd: 7,
          other_pics: [{ pic_id: 9, pic: "Alexandra K.", usd: 7 }],
        },
        money
      )
    ).toBe("USD 9.00 not assigned to a team: USD 2.00 SO without PIC, USD 7.00 PIC outside both teams (Alexandra K. USD 7.00)");
  });

  test("teamMemberLine format", () => {
    expect(teamMemberLine("singapore")).toBe("Team Singapore: Alexandra, Bali, Martin");
    expect(teamMemberLine("greece")).toBe("Team Greece: Amanta, Igor, Tasos");
    expect(teamMemberLine("mars")).toBe("");
  });

  test("buildUnassignedNote is null for a zero or missing total", () => {
    expect(buildUnassignedNote(undefined, money)).toBeNull();
    expect(buildUnassignedNote({ total_usd: 0 }, money)).toBeNull();
  });

  test("buildUnassignedNote keeps the legacy text without a breakdown", () => {
    expect(buildUnassignedNote({ total_usd: 12 }, money)).toBe("USD 12.00 not assigned to Singapore or Greece");
  });

  test("buildUnassignedNote lists only parts above 0, in order, with other PICs by amount", () => {
    const note = buildUnassignedNote(
      {
        total_usd: 1200,
        no_so_usd: 0,
        no_pic_usd: 700,
        other_pic_usd: 500,
        other_pics: [
          { pic: "Small", usd: 50 },
          { pic: "Nikos", usd: 450 },
        ],
      },
      money
    );
    expect(note).toBe(
      "USD 1200.00 not assigned to a team: USD 700.00 SO without PIC, USD 500.00 PIC outside both teams (Nikos USD 450.00, Small USD 50.00)"
    );
    expect(
      buildUnassignedNote({ total_usd: 5, no_so_usd: 5, no_pic_usd: 0, other_pic_usd: 0 }, money)
    ).toBe("USD 5.00 not assigned to a team: USD 5.00 without shipping order");
  });

  test("buildUnassignedNote caps other PICs at 5 and adds +N more", () => {
    const other_pics = ["A", "B", "C", "D", "E", "F", "G"].map((pic, i) => ({ pic, usd: 100 - i }));
    const note = buildUnassignedNote({ total_usd: 700, other_pic_usd: 700, other_pics }, money);
    expect(note).toContain("(A USD 100.00, B USD 99.00, C USD 98.00, D USD 97.00, E USD 96.00, +2 more)");
    expect(note).not.toContain("F USD");
  });

  test("buildUnassignedNote handles string amounts and other PIC money without names", () => {
    expect(buildUnassignedNote({ total_usd: "9", other_pic_usd: "9", other_pics: [] }, money)).toBe(
      "USD 9.00 not assigned to a team: USD 9.00 PIC outside both teams"
    );
    expect(buildUnassignedNote({ total_usd: "abc" }, money)).toBeNull();
  });

  test("buildUndatedNote ignores a non-numeric count", () => {
    expect(buildUndatedNote({ count: "x", usd: 1 }, money)).toBeNull();
  });

  test("buildUndatedNote", () => {
    expect(buildUndatedNote(null, money)).toBeNull();
    expect(buildUndatedNote({ count: 0, usd: 5 }, money)).toBeNull();
    expect(buildUndatedNote({ count: 3, usd: 10 }, money)).toBe(
      "3 invoices (USD 10.00) without an Invoice date are not included"
    );
    expect(buildUndatedNote({ count: 1, usd: 2 }, money)).toContain("1 invoice (USD 2.00)");
    expect(buildUndatedNote({ count: 2 }, money)).toBe("2 invoices without an Invoice date are not included");
  });
});
