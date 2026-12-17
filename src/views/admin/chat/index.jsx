import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Avatar,
  AvatarGroup,
  Box,
  Button,
  Center,
  Flex,
  Icon,
  Image,
  Modal,
  ModalContent,
  ModalOverlay,
  IconButton,
  Spinner,
  Text,
  Tooltip,
  useColorModeValue,
  useToast,
} from "@chakra-ui/react";
import { MdForum, MdNotificationsActive, MdNotificationsOff } from "react-icons/md";
import { isStagingEnvironment, STAGING_BANNER_HEIGHT } from "components/StagingBanner";
import { useChatNotifications } from "hooks/useChatNotifications";
import { getChatMembers } from "api/chat";
import { useChat } from "hooks/useChat";
import { useChatAccess } from "hooks/useChatAccess";
import { buildChatItems, writeLastSeenId } from "utils/chat";
import ChatMessage from "./ChatMessage";
import ChatComposer from "./ChatComposer";

const NEAR_BOTTOM_PX = 120;
// Page chrome around the chat (top margin, padding, footer) plus the staging banner: sized so the page itself does not scroll
const bannerH = isStagingEnvironment ? STAGING_BANNER_HEIGHT : "0px";

const Chat = () => {
  const { me, canChat, loading: accessLoading } = useChatAccess();
  const { messages, hasMore, loading, loadingOlder, error, loadOlder, send } = useChat(canChat);
  const [preview, setPreview] = useState(null);
  const [members, setMembers] = useState([]);
  const [replyTo, setReplyTo] = useState(null);
  const scrollRef = useRef(null);
  const stickToBottomRef = useRef(true);
  const prevHeightRef = useRef(null);
  const initialScrollDone = useRef(false);

  const toast = useToast();
  const { enabled: notifyOn, toggle: toggleNotify } = useChatNotifications();

  const handleNotifyToggle = async () => {
    const result = await toggleNotify();
    const text = {
      on: { title: "Desktop notifications turned on", status: "success" },
      off: { title: "Desktop notifications turned off", status: "info" },
      denied: {
        title: "Notifications are blocked in Chrome",
        description: "Click the lock icon next to the address bar, set Notifications to Allow, then try again.",
        status: "warning",
      },
      unsupported: { title: "This browser does not support desktop notifications", status: "warning" },
    }[result];
    if (text) toast({ ...text, duration: 4000, isClosable: true, position: "top-right" });
  };

  const panelBg = useColorModeValue("gray.50", "navy.900");
  const headerBg = useColorModeValue("white", "navy.800");
  const headerBorder = useColorModeValue("gray.200", "whiteAlpha.200");
  const titleColor = useColorModeValue("gray.800", "white");
  const subColor = useColorModeValue("gray.600", "gray.300");
  const mutedText = useColorModeValue("gray.600", "gray.300");
  const dayBg = useColorModeValue("gray.200", "navy.700");
  const dayText = useColorModeValue("gray.700", "gray.100");

  useEffect(() => {
    if (!canChat) return;
    getChatMembers().then(setMembers).catch(() => setMembers([]));
  }, [canChat]);

  const items = useMemo(() => buildChatItems(messages), [messages]);

  // Keep the view pinned to the newest message, or hold position after loading history
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (prevHeightRef.current != null) {
      el.scrollTop = el.scrollHeight - prevHeightRef.current;
      prevHeightRef.current = null;
    } else if (!initialScrollDone.current && messages.length) {
      el.scrollTop = el.scrollHeight;
      initialScrollDone.current = true;
    } else if (stickToBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  const handleScroll = async () => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
    if (el.scrollTop < 60 && hasMore && !loadingOlder) {
      prevHeightRef.current = el.scrollHeight;
      const loaded = await loadOlder();
      if (!loaded) prevHeightRef.current = null;
    }
  };

  // Opening the chat (and every new message while it is open) counts as seen
  useEffect(() => {
    const newest = messages.length ? messages[messages.length - 1].id : 0;
    if (newest) writeLastSeenId(newest);
  }, [messages]);

  // After my own send, jump to the bottom
  const handleSend = async (payload) => {
    stickToBottomRef.current = true;
    const sent = await send({ ...payload, replyToId: replyTo ? replyTo.id : undefined });
    setReplyTo(null);
    return sent;
  };

  // Scroll to the quoted message and flash it
  const jumpTo = (id) => {
    const el = document.getElementById("chat-msg-" + id);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.animate([{ background: "rgba(67,24,255,0.18)" }, { background: "transparent" }], { duration: 1400 });
  };

  useEffect(() => {
    if (!preview) return undefined;
    const onKey = (e) => e.key === "Escape" && setPreview(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [preview]);

  if (accessLoading) {
    return (
      <Center pt="120px">
        <Spinner />
      </Center>
    );
  }

  // Access revoked while the page was open: the chat calls start failing with a permission error
  const accessRevoked = /permission/i.test(error || "");

  if (!canChat || accessRevoked) {
    return (
      <Center pt="120px">
        <Text color="gray.500">You do not have permission to use chat.</Text>
      </Center>
    );
  }

  let lastSenderId = null;

  return (
    <Flex
      direction="column"
      mt={{ base: "70px", md: "70px" }}
      h={{ base: "calc(100vh - 160px)", md: `calc(100vh - 182px - ${bannerH})` }}
      minH="420px"
      bg={panelBg}
      border="1px solid"
      borderColor={headerBorder}
      borderRadius="20px"
      boxShadow="0 10px 30px rgba(112, 144, 176, 0.18)"
      overflow="hidden"
    >
      <Flex
        px={{ base: 4, md: 6 }}
        py={3}
        align="center"
        gap={3}
        bg={headerBg}
        borderBottom="1px solid"
        borderColor={headerBorder}
      >
        <Flex
          bgGradient="linear(to-br, brand.400, brand.700)"
          color="white"
          borderRadius="14px"
          boxSize="40px"
          align="center"
          justify="center"
          boxShadow="0 6px 16px rgba(67, 24, 255, 0.28)"
          flexShrink={0}
        >
          <Icon as={MdForum} boxSize={5} />
        </Flex>
        <Box minW={0}>
          <Text fontWeight="800" fontSize="lg" lineHeight="short" color={titleColor}>
            Team Chat
          </Text>
          <Flex align="center" gap="6px" minW={0}>
            <Box boxSize="8px" bg="green.400" borderRadius="full" flexShrink={0} />
            <Text fontSize="xs" color={subColor} noOfLines={1}>
              {members.length
                ? members.length + " members · " + members.map((m) => m.name).join(", ")
                : me?.name
                ? "Signed in as " + me.name
                : ""}
            </Text>
          </Flex>
        </Box>
        <Flex ml="auto" align="center" gap={3}>
          <AvatarGroup size="sm" max={4} display={{ base: "none", md: "flex" }}>
            {members.map((m) => (
              <Avatar key={m.id} name={m.name} />
            ))}
          </AvatarGroup>
          <Tooltip
            hasArrow
            label={
              notifyOn
                ? "Desktop notifications are ON. Chrome alerts you about new chat messages when this tab is in the background. Click to turn off."
                : "Desktop notifications are OFF. Click to get a Chrome alert whenever someone sends a chat message."
            }
          >
            <IconButton
              aria-label={notifyOn ? "Turn off desktop notifications" : "Turn on desktop notifications"}
              icon={<Icon as={notifyOn ? MdNotificationsActive : MdNotificationsOff} boxSize="20px" />}
              boxSize="40px"
              minW="40px"
              borderRadius="14px"
              color={notifyOn ? "white" : "brand.600"}
              bg={notifyOn ? undefined : headerBg}
              bgGradient={notifyOn ? "linear(to-br, brand.400, brand.700)" : undefined}
              border="2px solid"
              borderColor={notifyOn ? "transparent" : "brand.500"}
              boxShadow={notifyOn ? "0 6px 16px rgba(67, 24, 255, 0.28)" : "none"}
              transition="all 0.2s ease"
              _hover={{
                bgGradient: notifyOn ? "linear(to-br, brand.500, brand.800)" : undefined,
                bg: notifyOn ? undefined : "blue.50",
                transform: "translateY(-1px)",
              }}
              _active={{ transform: "scale(0.96)" }}
              onClick={handleNotifyToggle}
            />
          </Tooltip>
        </Flex>
      </Flex>

      <Box ref={scrollRef} onScroll={handleScroll} flex="1" overflowY="auto" px={{ base: 3, md: 8 }} py={4}>
        {loadingOlder && (
          <Center py={2}>
            <Spinner size="sm" />
          </Center>
        )}
        {!hasMore && !loading && messages.length > 0 && (
          <Text textAlign="center" fontSize="xs" color={mutedText} mb={2}>
            Start of conversation
          </Text>
        )}
        {loading && (
          <Center pt={10}>
            <Spinner />
          </Center>
        )}
        {!loading && error && messages.length === 0 && (
          <Center pt={10} flexDirection="column" gap={3}>
            <Text color="red.500">{error}</Text>
            <Button size="sm" onClick={() => window.location.reload()}>
              Retry
            </Button>
          </Center>
        )}
        {!loading && !error && messages.length === 0 && (
          <Center pt={10}>
            <Text color={mutedText}>No messages yet. Say hello!</Text>
          </Center>
        )}

        {items.map((item, idx) => {
          if (item.type === "day") {
            lastSenderId = null;
            return (
              <Flex key={item.key} justify="center" my={3}>
                <Text fontSize="xs" fontWeight="600" bg={dayBg} color={dayText} px={4} py="3px" borderRadius="full">
                  {item.label}
                </Text>
              </Flex>
            );
          }
          const m = item.message;
          const showSender = m.sender?.id !== lastSenderId;
          lastSenderId = m.sender?.id;
          // Avatar sits on the last bubble of a run from the same sender
          const next = items[idx + 1];
          const showAvatar = !(next && next.type !== "day" && next.message.sender?.id === m.sender?.id);
          return (
            <ChatMessage
              key={item.key}
              message={m}
              showSender={showSender}
              showAvatar={showAvatar}
              onPreview={(url, name) => setPreview({ url, name })}
              onReply={setReplyTo}
              onJumpTo={jumpTo}
            />
          );
        })}
      </Box>

      <ChatComposer onSend={handleSend} replyTo={replyTo} onCancelReply={() => setReplyTo(null)} />

      <Modal isOpen={Boolean(preview)} onClose={() => setPreview(null)} size="6xl" isCentered>
        <ModalOverlay />
        <ModalContent bg="transparent" boxShadow="none" w="auto" maxW="95vw" onClick={() => setPreview(null)}>
          {preview && <Image src={preview.url} alt={preview.name} maxH="90vh" objectFit="contain" mx="auto" />}
        </ModalContent>
      </Modal>
    </Flex>
  );
};

export default Chat;
