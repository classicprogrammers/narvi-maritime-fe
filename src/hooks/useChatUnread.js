import { useEffect, useState } from "react";
import { getSharedUnread } from "utils/chat";

// Unread chat messages, as computed by the navbar chat button
export const useChatUnread = () => {
  const [unread, setUnread] = useState(getSharedUnread());
  useEffect(() => {
    const sync = () => setUnread(getSharedUnread());
    window.addEventListener("chat:unread", sync);
    sync();
    return () => window.removeEventListener("chat:unread", sync);
  }, []);
  return unread;
};

export default useChatUnread;
