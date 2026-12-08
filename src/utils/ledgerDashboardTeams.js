import {
  SHIPPING_ORDER_DEFAULT_ATH_PIC_NAMES,
  SHIPPING_ORDER_DEFAULT_SIN_PIC_NAMES,
} from "./shippingOrderListState";

// Singapore / Greece dashboard teams (docs/specs/010-team-dashboard-pic.md).
// The backend owns the rule and the membership and returns it as `teams` in the response, which is the source of
// the member lines. The constants below are only a fallback for when `teams` is absent from the response.
export const DASHBOARD_TEAMS = [
  { key: "singapore", label: "Singapore", fallbackPicNames: SHIPPING_ORDER_DEFAULT_SIN_PIC_NAMES },
  { key: "greece", label: "Greece", fallbackPicNames: SHIPPING_ORDER_DEFAULT_ATH_PIC_NAMES },
];

const OTHER_PICS_CAP = 5;

// Trim, drop empties, de-duplicate case-insensitively (first spelling wins), sort alphabetically
const cleanNames = (names) => {
  const seen = new Set();
  const result = [];
  (Array.isArray(names) ? names : []).forEach((name) => {
    const text = typeof name === "string" ? name.trim() : "";
    if (!text || seen.has(text.toLowerCase())) return;
    seen.add(text.toLowerCase());
    result.push(text);
  });
  return result.sort((a, b) => {
    const [x, y] = [a.toLowerCase(), b.toLowerCase()];
    return x < y ? -1 : x > y ? 1 : 0;
  });
};

// Names from the response (`teams[].pic_names`) when the team is in the response (an empty list stays empty: the
// backend owns membership); the frontend constants only when the response has no entry for the team. Unknown team -> []
export function teamMembers(teamKey, responseTeams) {
  const team = DASHBOARD_TEAMS.find((t) => t.key === teamKey);
  if (!team) return [];
  const fromResponse = Array.isArray(responseTeams)
    ? responseTeams.find((t) => t && t.key === teamKey)
    : null;
  if (fromResponse && Array.isArray(fromResponse.pic_names)) return cleanNames(fromResponse.pic_names);
  return cleanNames(team.fallbackPicNames);
}

// "Team Singapore: Alexandra, Bali, Martin" ("Team X: no PIC assigned" when the list is empty); "" for an unknown team
export function teamMemberLine(teamKey, responseTeams) {
  const team = DASHBOARD_TEAMS.find((t) => t.key === teamKey);
  if (!team) return "";
  const names = teamMembers(teamKey, responseTeams);
  return `Team ${team.label}: ${names.length ? names.join(", ") : "no PIC assigned"}`;
}

const positive = (value) => Number.isFinite(Number(value)) && Number(value) > 0;

// unassigned: { total_usd, no_so_usd?, no_pic_usd?, other_pic_usd?, other_pics?: [{ pic, usd }] }
// formatMoney(amount) -> string. null when nothing is unassigned.
export function buildUnassignedNote(unassigned, formatMoney) {
  const total = Number(unassigned?.total_usd);
  if (!Number.isFinite(total) || total <= 0) return null;
  const parts = [];
  if (positive(unassigned.no_so_usd)) {
    parts.push(`USD ${formatMoney(unassigned.no_so_usd)} without shipping order`);
  }
  if (positive(unassigned.no_pic_usd)) {
    parts.push(`USD ${formatMoney(unassigned.no_pic_usd)} SO without PIC`);
  }
  if (positive(unassigned.other_pic_usd)) {
    const others = (Array.isArray(unassigned.other_pics) ? unassigned.other_pics : [])
      .filter((p) => p && typeof p.pic === "string" && p.pic.trim() && positive(p.usd))
      .sort((a, b) => Number(b.usd) - Number(a.usd));
    const shown = others.slice(0, OTHER_PICS_CAP).map((p) => `${p.pic.trim()} USD ${formatMoney(p.usd)}`);
    if (others.length > OTHER_PICS_CAP) shown.push(`+${others.length - OTHER_PICS_CAP} more`);
    parts.push(
      `USD ${formatMoney(unassigned.other_pic_usd)} PIC outside both teams${shown.length ? ` (${shown.join(", ")})` : ""}`
    );
  }
  if (!parts.length) return `USD ${formatMoney(total)} not assigned to Singapore or Greece`;
  return `USD ${formatMoney(total)} not assigned to a team: ${parts.join(", ")}`;
}

// undated: { count, usd? }. null when absent or count 0.
export function buildUndatedNote(undated, formatMoney) {
  const count = Number(undated?.count);
  if (!Number.isFinite(count) || count <= 0) return null;
  const noun = count === 1 ? "invoice" : "invoices";
  const amount = undated.usd != null && Number.isFinite(Number(undated.usd)) ? ` (USD ${formatMoney(undated.usd)})` : "";
  return `${count} ${noun}${amount} without an Invoice date are not included`;
}
