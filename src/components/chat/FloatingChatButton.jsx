import React from "react";
import { Box, Icon, IconButton, Tooltip } from "@chakra-ui/react";
import { keyframes } from "@emotion/react";
import { MdForum } from "react-icons/md";
import { useHistory } from "react-router-dom";
import { useChatAccess } from "hooks/useChatAccess";
import { useChatUnread } from "hooks/useChatUnread";

const bounce = keyframes`
  0%, 100% { transform: translateY(0); }
  20% { transform: translateY(-12px); }
  40% { transform: translateY(0); }
  60% { transform: translateY(-6px); }
  80% { transform: translateY(0); }
`;

const glow = keyframes`
  0%, 100% { box-shadow: 0 0 6px 2px rgba(66, 153, 225, 0.55), 0 8px 22px rgba(0, 0, 0, 0.28); }
  50% { box-shadow: 0 0 22px 10px rgba(66, 153, 225, 0.9), 0 8px 22px rgba(0, 0, 0, 0.28); }
`;

// Bottom-left chat shortcut. Sits at the very bottom; the Christmas theme button stacks above it.
function FloatingChatButton() {
  const history = useHistory();
  const { canChat } = useChatAccess();
  const unread = useChatUnread();

  if (!canChat) return null;
  const hasNew = unread > 0;
  const label = hasNew ? `${unread} new chat message${unread > 1 ? "s" : ""}` : "Open Team Chat";

  return (
    <Box
      position="fixed"
      left="16px"
      bottom="16px"
      zIndex={1300}
      transition="bottom 0.2s ease"
      sx={{ "@media print": { display: "none" } }}
    >
      <Tooltip label={label} placement="right" hasArrow>
        <IconButton
          aria-label={label}
          icon={<Icon as={MdForum} boxSize="22px" />}
          onClick={() => history.push("/admin/chat")}
          w="46px"
          h="46px"
          minW="46px"
          borderRadius="full"
          bg="brand.500"
          color="white"
          boxShadow="0 8px 22px rgba(0, 0, 0, 0.28)"
          _hover={{ bg: "brand.600" }}
          animation={hasNew ? `${bounce} 1.4s ease-in-out infinite, ${glow} 1.6s ease-in-out infinite` : undefined}
        />
      </Tooltip>
      {hasNew && (
        <Box
          position="absolute"
          top="-2px"
          right="-2px"
          minW="18px"
          h="18px"
          px="4px"
          borderRadius="full"
          bg="red.500"
          color="white"
          fontSize="11px"
          fontWeight="700"
          lineHeight="18px"
          textAlign="center"
          pointerEvents="none"
        >
          {unread > 9 ? "9+" : unread}
        </Box>
      )}
    </Box>
  );
}

export default FloatingChatButton;
