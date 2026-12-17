import { useCallback, useEffect, useState } from "react";
import { readNotifyPref, writeNotifyPref } from "utils/chat";
import { getNotificationPermission, requestNotificationPermission } from "utils/chatNotifications";

// Bell toggle state: on = browser permission granted AND the user's own switch is on
export const useChatNotifications = () => {
  const [permission, setPermission] = useState(getNotificationPermission());
  const [pref, setPref] = useState(readNotifyPref());

  useEffect(() => {
    const sync = () => {
      setPref(readNotifyPref());
      setPermission(getNotificationPermission());
    };
    window.addEventListener("chat:notify-pref", sync);
    return () => window.removeEventListener("chat:notify-pref", sync);
  }, []);

  const enabled = permission === "granted" && pref;

  // Resolves to "on" | "off" | "denied" | "unsupported" so the caller can explain
  const toggle = useCallback(async () => {
    if (permission === "unsupported") return "unsupported";
    if (enabled) {
      writeNotifyPref(false);
      return "off";
    }
    let current = permission;
    if (current === "default") {
      current = await requestNotificationPermission();
      setPermission(current);
    }
    if (current !== "granted") return "denied";
    writeNotifyPref(true);
    return "on";
  }, [permission, enabled]);

  return { enabled, permission, toggle };
};

export default useChatNotifications;
