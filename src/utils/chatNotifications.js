import { messagePreview } from "utils/chat";

export const MAX_NOTIFICATIONS_PER_POLL = 3;

export const isNotificationSupported = () =>
  typeof window !== "undefined" && "Notification" in window;

// "granted" | "denied" | "default" | "unsupported"
export const getNotificationPermission = () =>
  isNotificationSupported() ? window.Notification.permission : "unsupported";

// Only interrupt the user when they are not already looking at this tab
export const shouldShowDesktopNotification = ({ permission, enabled = true, hidden, focused }) =>
  permission === "granted" && enabled && (Boolean(hidden) || !focused);

// Messages from other people newer than the last id we had seen
export const pickFreshMessages = (messages = [], previousMaxId = 0) =>
  messages.filter((m) => m && !m.is_mine && m.id > previousMaxId);

export const NOTIFICATION_TITLE = "Narvi Maritime";

// Branded heading; the sender goes into the body so the title stays constant
export const buildNotificationContent = (message) => {
  const sender = message?.sender?.name;
  const preview = messagePreview(message);
  return {
    title: NOTIFICATION_TITLE,
    body: sender ? `${sender}: ${preview}` : preview,
    tag: `chat-${message?.id}`,
  };
};

// Shows one desktop notification per message (at most MAX_NOTIFICATIONS_PER_POLL, newest),
// calls onClick(message) when it is clicked. Returns the notifications shown.
export const showChatNotifications = (messages = [], onClick) => {
  if (!isNotificationSupported()) return [];
  return messages.slice(-MAX_NOTIFICATIONS_PER_POLL).map((m) => {
    const { title, body, tag } = buildNotificationContent(m);
    const notification = new window.Notification(title, {
      body,
      tag,
      icon: require("assets/img/white-bg-ship-logo.webp"),
    });
    notification.onclick = () => {
      window.focus();
      notification.close();
      if (onClick) onClick(m);
    };
    return notification;
  });
};

// Must be called from a click handler (browsers ignore it otherwise). Resolves to the permission.
export const requestNotificationPermission = async () => {
  if (!isNotificationSupported()) return "unsupported";
  try {
    return await window.Notification.requestPermission();
  } catch (e) {
    return getNotificationPermission();
  }
};
