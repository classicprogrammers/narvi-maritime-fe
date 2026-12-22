import { formatChatTime } from "./chat";

// The server sends UTC, so build the input from local time: the result then holds in any time zone
const at = (h, m) => formatChatTime(new Date(2026, 10, 13, h, m).toISOString().slice(0, 19).replace("T", " "));

test("formatChatTime shows 12-hour local time", () => {
  expect([at(0, 5), at(9, 30), at(12, 0), at(18, 3)]).toEqual(["12:05 AM", "9:30 AM", "12:00 PM", "6:03 PM"]);
  expect(formatChatTime("")).toBe("");
});
