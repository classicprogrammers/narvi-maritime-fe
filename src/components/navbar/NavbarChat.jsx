import React, { useEffect, useRef, useState } from "react";
import { Avatar, Box, CloseButton, Flex, Icon, IconButton, Text, Tooltip, useColorModeValue, useToast } from "@chakra-ui/react";
import { MdForum } from "react-icons/md";
import { useHistory, useLocation } from "react-router-dom";
import { getChatMessages } from "api/chat";
import { useChatAccess } from "hooks/useChatAccess";
import { countUnread, maxMessageId, messagePreview, readLastSeenId, readNotifyPref, setSharedUnread } from "utils/chat";
import {
  getNotificationPermission,
  pickFreshMessages,
  shouldShowDesktopNotification,
  showChatNotifications,
} from "utils/chatNotifications";

const POLL_MS = 6000;

// Navbar chat button: opens the chat page, shows an unread dot and pops notifications for new messages.
// Hidden without chat permission.
export default function NavbarChat() {
  const history = useHistory();
  const location = useLocation();
  const { canChat } = useChatAccess();
  const [recent, setRecent] = useState([]);
  const [lastSeen, setLastSeen] = useState(readLastSeenId());
  const onChatPage = location.pathname.startsWith("/admin/chat");
  const toast = useToast();
  const prevMaxRef = useRef(null);

  const iconColor = useColorModeValue("gray.500", "white");
  const hoverBg = useColorModeValue("blue.50", "whiteAlpha.200");
  const menuBg = useColorModeValue("white", "navy.800");
  const mutedColor = useColorModeValue("gray.500", "gray.400");
  const shadow = useColorModeValue(
    "14px 17px 40px 4px rgba(112, 144, 176, 0.18)",
    "14px 17px 40px 4px rgba(112, 144, 176, 0.06)"
  );

  const desktopNotifyOn = () => getNotificationPermission() === "granted" && readNotifyPref();

  useEffect(() => {
    if (!canChat) return undefined;
    let stopped = false;
    const load = async () => {
      // Keep polling in a background tab only when desktop notifications are on
      if (document.hidden && !desktopNotifyOn()) return;
      try {
        const { messages } = await getChatMessages({ limit: 30 });
        if (!stopped) setRecent(messages);
      } catch (e) {
        // best-effort; the chat page shows real errors
      }
    };
    load();
    const timer = setInterval(load, POLL_MS);
    const syncSeen = () => setLastSeen(readLastSeenId());
    window.addEventListener("chat:seen", syncSeen);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("chat:seen", syncSeen);
    };
  }, [canChat]);

  // Pop a toast for each newly arrived message from someone else (not on first load, not on the chat page)
  useEffect(() => {
    if (!recent.length) return;
    const newest = maxMessageId(recent);
    if (prevMaxRef.current == null) {
      prevMaxRef.current = newest;
      return;
    }
    const fresh = recent.filter((m) => m.id > prevMaxRef.current && !m.is_mine);
    const previousMax = prevMaxRef.current;
    prevMaxRef.current = Math.max(prevMaxRef.current, newest);

    // Chrome desktop notification when the user is not looking at this tab
    if (
      shouldShowDesktopNotification({
        permission: getNotificationPermission(),
        enabled: readNotifyPref(),
        hidden: document.hidden,
        focused: document.hasFocus(),
      })
    ) {
      showChatNotifications(pickFreshMessages(recent, previousMax), () => history.push("/admin/chat"));
    }

    if (onChatPage || document.hidden) return;
    fresh.slice(-2).forEach((m) => {
      toast({
        position: "top-right",
        duration: 6000,
        render: ({ onClose }) => (
          <Flex
            w="340px"
            gap="12px"
            p="12px"
            align="center"
            cursor="pointer"
            bg={menuBg}
            borderRadius="16px"
            borderLeft="4px solid"
            borderColor="brand.500"
            boxShadow={shadow}
            onClick={() => {
              onClose();
              history.push("/admin/chat");
            }}
          >
            <Avatar size="md" name={m.sender?.name} />
            <Box flex="1" minW={0}>
              <Flex justify="space-between" gap="8px">
                <Text fontSize="sm" fontWeight="700" noOfLines={1}>
                  {m.sender?.name}
                </Text>
                <Text fontSize="xs" color={mutedColor} flexShrink={0}>
                  New message
                </Text>
              </Flex>
              <Text fontSize="sm" color={mutedColor} noOfLines={2}>
                {messagePreview(m)}
              </Text>
            </Box>
            <CloseButton
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
            />
          </Flex>
        ),
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recent]);

  const unread = canChat && !onChatPage ? countUnread(recent, lastSeen) : 0;

  // Share the count with the floating chat button
  useEffect(() => {
    setSharedUnread(unread);
  }, [unread]);

  if (!canChat) return null;

  return (
    <Box position="relative" me="8px">
      <Tooltip label="Team Chat" hasArrow>
        <IconButton
          aria-label="Open chat"
          variant="ghost"
          borderRadius="full"
          boxSize="40px"
          color={iconColor}
          _hover={{ bg: hoverBg, color: "blue.600" }}
          icon={<Icon as={MdForum} boxSize="22px" />}
          onClick={() => history.push("/admin/chat")}
        />
      </Tooltip>
      {unread > 0 && (
        <Box
          position="absolute"
          top="4px"
          right="4px"
          boxSize="10px"
          bg="red.500"
          borderRadius="full"
          border="2px solid"
          borderColor={menuBg}
          pointerEvents="none"
        />
      )}
    </Box>
  );
}
