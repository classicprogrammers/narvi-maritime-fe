import { formatDateDMY } from "utils/dateFormat";
export const CHAT_MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const CHAT_MAX_BODY_LENGTH = 5000;
export const CHAT_POLL_INTERVAL_MS = 4000;

// Merge incoming messages into the list, de-duplicated by id, oldest first
export const mergeMessages = (existing = [], incoming = []) => {
  const byId = new Map();
  [...existing, ...incoming].forEach((m) => {
    if (m && m.id != null) byId.set(m.id, m);
  });
  return Array.from(byId.values()).sort((a, b) => a.id - b.id);
};

export const maxMessageId = (messages = []) =>
  messages.reduce((max, m) => (m.id > max ? m.id : max), 0);

// How many ids the poll cursor stays behind the latest one we've seen.
//
// Two messages sent at nearly the same moment can have their rows become visible to
// the server out of id order (the lower id's insert transaction can still be committing
// when a concurrent request already sees the higher id). If the poll cursor jumps straight
// to the highest id we've seen, it stops ever asking for anything at or below that id, so a
// message stuck mid-commit at the time is skipped for good — only a full reload (which asks
// for the latest page with no cursor) would recover it. Re-asking for a few ids behind the
// max is cheap (mergeMessages already dedupes by id) and closes that window.
export const CHAT_POLL_LOOKBACK = 5;

export const pollAfterId = (messages = [], lookback = CHAT_POLL_LOOKBACK) =>
  Math.max(0, maxMessageId(messages) - lookback);

export const minMessageId = (messages = []) =>
  messages.length ? messages.reduce((min, m) => (m.id < min ? m.id : min), messages[0].id) : null;

// Returns an error string, or "" when the message can be sent
export const validateOutgoing = ({ body = "", file = null }) => {
  const text = String(body || "").trim();
  if (!text && !file) return "Type a message or attach a file.";
  if (text.length > CHAT_MAX_BODY_LENGTH) {
    return `Message is too long (max ${CHAT_MAX_BODY_LENGTH} characters).`;
  }
  if (file && file.size > CHAT_MAX_ATTACHMENT_BYTES) {
    return "File is too large (max 10 MB).";
  }
  return "";
};

// Backend sends "YYYY-MM-DD HH:mm:ss" in UTC
export const parseChatDate = (value) => {
  if (!value) return null;
  const d = new Date(String(value).replace(" ", "T") + "Z");
  return Number.isNaN(d.getTime()) ? null : d;
};

const pad = (n) => String(n).padStart(2, "0");

export const formatChatTime = (value) => {
  const d = parseChatDate(value);
  return d ? `${d.getHours() % 12 || 12}:${pad(d.getMinutes())} ${d.getHours() < 12 ? "AM" : "PM"}` : "";
};

const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const formatChatDay = (value, now = new Date()) => {
  const d = parseChatDate(value);
  if (!d) return "";
  if (dayKey(d) === dayKey(now)) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dayKey(d) === dayKey(yesterday)) return "Yesterday";
  return formatDateDMY(d);
};

// Items for rendering: day separators interleaved with messages
export const buildChatItems = (messages = [], now = new Date()) => {
  const items = [];
  let lastKey = null;
  messages.forEach((m) => {
    const d = parseChatDate(m.create_date);
    const key = d ? dayKey(d) : null;
    if (key && key !== lastKey) {
      items.push({ type: "day", key: `day-${key}`, label: formatChatDay(m.create_date, now) });
      lastKey = key;
    }
    items.push({ type: "message", key: `msg-${m.id}`, message: m });
  });
  return items;
};

export const formatFileSize = (bytes) => {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
};

export const isImageAttachment = (attachment) =>
  Boolean(attachment?.mimetype && attachment.mimetype.startsWith("image/"));

export const buildAttachmentUrl = (baseUrl, downloadUrl, token, { download = false } = {}) => {
  if (!downloadUrl) return "";
  const base = String(baseUrl || "").replace(/\/$/, "");
  const params = [];
  if (token) params.push(`token=${encodeURIComponent(token)}`);
  if (download) params.push("download=true");
  const qs = params.length ? `?${params.join("&")}` : "";
  return `${base}${downloadUrl}${qs}`;
};

// Messages from other people newer than the last one the user saw
export const countUnread = (messages = [], lastSeenId = 0) =>
  messages.filter((m) => !m.is_mine && m.id > lastSeenId).length;

export const messagePreview = (message) => {
  if (!message) return "";
  const text = String(message.body || "").trim();
  if (text) return text;
  if (message.attachment) return isImageAttachment(message.attachment) ? "📷 Photo" : `📎 ${message.attachment.name}`;
  return "";
};

const SEEN_KEY = "chat:lastSeenId";

export const readLastSeenId = () => {
  try {
    return Number(window.localStorage.getItem(SEEN_KEY)) || 0;
  } catch (e) {
    return 0;
  }
};

export const writeLastSeenId = (id) => {
  try {
    window.localStorage.setItem(SEEN_KEY, String(id));
    window.dispatchEvent(new Event("chat:seen"));
  } catch (e) {
    // storage unavailable; unread badge just won't persist
  }
};

// Quoted preview for a reply. reply_to is null when the original was deleted.
export const replyPreview = (replyTo) => {
  if (!replyTo) return { name: "", text: "Original message unavailable", missing: true };
  const text =
    String(replyTo.body || "").trim() || (replyTo.attachment_name ? "📎 " + replyTo.attachment_name : "");
  return { name: replyTo.sender?.name || "", text, missing: false };
};

// Unsent composer text, kept across refresh/navigation until sent or cleared by the user.
// Not per-user: this is a shared room, but the draft only ever lives in this browser.
const DRAFT_KEY = "chat:draftBody";

export const readDraftBody = () => {
  try {
    return window.localStorage.getItem(DRAFT_KEY) || "";
  } catch (e) {
    return "";
  }
};

export const writeDraftBody = (body) => {
  try {
    if (body) window.localStorage.setItem(DRAFT_KEY, body);
    else window.localStorage.removeItem(DRAFT_KEY);
  } catch (e) {
    // storage unavailable; draft just won't survive a refresh
  }
};

// Stable colour per sender so people are easy to tell apart (Chakra colour scheme name)
const SENDER_COLORS = ["blue", "purple", "teal", "orange", "pink", "green", "cyan", "red"];

export const senderColorKey = (sender) => {
  const key = String(sender?.id ?? sender?.name ?? "");
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return SENDER_COLORS[hash % SENDER_COLORS.length];
};

// Desktop notification preference (on by default once the browser permission is granted)
const NOTIFY_KEY = "chat:desktopNotify";

export const readNotifyPref = () => {
  try {
    return window.localStorage.getItem(NOTIFY_KEY) !== "off";
  } catch (e) {
    return true;
  }
};

export const writeNotifyPref = (on) => {
  try {
    window.localStorage.setItem(NOTIFY_KEY, on ? "on" : "off");
    window.dispatchEvent(new Event("chat:notify-pref"));
  } catch (e) {
    // storage unavailable; the choice just won't persist
  }
};

// Unread count shared between the navbar chat button (which polls) and the floating chat button
let sharedUnread = 0;

export const getSharedUnread = () => sharedUnread;

export const setSharedUnread = (count) => {
  const next = Number(count) || 0;
  if (next === sharedUnread) return;
  sharedUnread = next;
  window.dispatchEvent(new Event("chat:unread"));
};

const LIST_BLOCK_TAGS = new Set(["P", "DIV", "BR", "H1", "H2", "H3", "H4", "H5", "H6", "TR", "BLOCKQUOTE", "PRE"]);

/**
 * Turns copied rich text (HTML) that contains bullet or numbered lists into plain text,
 * keeping "• " and "1. " markers (nested lists indented). Returns null when the HTML has no list,
 * so normal pasting is left alone.
 */
export const htmlListToText = (html) => {
  if (!html || !/<li[\s>]/i.test(html) || typeof DOMParser === "undefined") return null;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const lines = [];
  let current = "";
  const flush = () => {
    if (current.trim()) lines.push(current.replace(/\s+$/, ""));
    current = "";
  };
  const walk = (node, depth) => {
    if (node.nodeType === 3) {
      current += node.nodeValue.replace(/\s+/g, " ");
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName;
    if (tag === "UL" || tag === "OL") {
      flush();
      let n = Number(node.getAttribute("start")) || 1;
      Array.from(node.children).forEach((li) => {
        if (li.tagName !== "LI") return walk(li, depth);
        flush();
        current = `${"  ".repeat(depth)}${tag === "OL" ? `${n++}. ` : "• "}`;
        Array.from(li.childNodes).forEach((c) => walk(c, depth + 1));
        flush();
      });
      return;
    }
    if (LIST_BLOCK_TAGS.has(tag)) flush();
    Array.from(node.childNodes).forEach((c) => walk(c, depth));
    if (LIST_BLOCK_TAGS.has(tag)) flush();
  };
  Array.from(doc.body.childNodes).forEach((c) => walk(c, 0));
  flush();
  return lines.join("\n");
};
