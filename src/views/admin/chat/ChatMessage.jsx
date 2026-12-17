import React from "react";
import { Avatar, Box, Flex, Icon, IconButton, Image, Link, Text, Tooltip, useColorModeValue } from "@chakra-ui/react";
import { MdInsertDriveFile, MdFileDownload, MdReply } from "react-icons/md";
import { getCurrentStoredToken } from "utils/authStorage";
import {
  buildAttachmentUrl,
  formatChatTime,
  formatFileSize,
  isImageAttachment,
  replyPreview,
  senderColorKey,
} from "utils/chat";

const BASE_URL = process.env.REACT_APP_BACKEND_URL || process.env.REACT_APP_API_BASE_URL;
const AVATAR = "34px";

const ChatMessage = ({ message, showSender, showAvatar = showSender, onPreview, onReply, onJumpTo }) => {
  const mine = message.is_mine;
  const quoteBg = useColorModeValue("blackAlpha.50", "whiteAlpha.100");
  const quoteBorder = useColorModeValue("brand.500", "blue.200");
  const otherBg = useColorModeValue("white", "navy.700");
  const otherText = useColorModeValue("gray.800", "gray.50");
  const otherBorder = useColorModeValue("gray.200", "whiteAlpha.200");
  const senderColor = useColorModeValue("brand.600", "blue.200");
  const nameKey = senderColorKey(message.sender);
  const nameColor = useColorModeValue(nameKey + ".600", nameKey + ".200");
  const nameBg = useColorModeValue(nameKey + ".50", "whiteAlpha.100");
  const otherMeta = useColorModeValue("gray.600", "gray.300");
  const fileBg = useColorModeValue("blackAlpha.50", "whiteAlpha.100");

  const { attachment } = message;
  const token = getCurrentStoredToken();
  const fileUrl = attachment ? buildAttachmentUrl(BASE_URL, attachment.download_url, token) : "";
  const downloadUrl = attachment
    ? buildAttachmentUrl(BASE_URL, attachment.download_url, token, { download: true })
    : "";
  const isImage = isImageAttachment(attachment);
  const metaColor = mine ? "whiteAlpha.900" : otherMeta;
  // reply_to is null both for "not a reply" and "original deleted"; backend gives no flag, so only quote when present
  const quote = message.reply_to ? replyPreview(message.reply_to) : null;

  // Double-click a message to reply (links, images and buttons keep their own behaviour)
  const onDoubleClick = (e) => {
    if (e.target.closest("a,button,img,textarea")) return;
    if (window.getSelection) window.getSelection().removeAllRanges();
    onReply?.(message);
  };

  return (
    <Flex
      id={"chat-msg-" + message.id}
      role="group"
      position="relative"
      justify={mine ? "flex-end" : "flex-start"}
      align="flex-end"
      gap="8px"
      mt={showSender ? 3 : "3px"}
      onDoubleClick={onDoubleClick}
    >
      {!mine && (
        <Box w={AVATAR} flexShrink={0} alignSelf="flex-start">
          {showAvatar && (
            <Avatar
              size="sm"
              w={AVATAR}
              h={AVATAR}
              name={message.sender?.name}
              bg={nameKey + ".500"}
              color="white"
              fontWeight="700"
              boxShadow="0 2px 6px rgba(0,0,0,0.18)"
              border="2px solid white"
              sx={{ "& .chakra-avatar__initials": { fontSize: "12px", letterSpacing: "0.02em" } }}
            />
          )}
        </Box>
      )}
      <Box
        maxW={{ base: "85%", md: "60%", xl: "52%" }}
        bg={mine ? "brand.600" : otherBg}
        color={mine ? "white" : otherText}
        border={mine ? "none" : "1px solid"}
        borderColor={otherBorder}
        borderRadius="16px"
        borderBottomRightRadius={mine ? "4px" : "16px"}
        borderBottomLeftRadius={mine ? "16px" : "4px"}
        px="12px"
        py="6px"
        boxShadow={mine ? "0 3px 10px rgba(43, 54, 116, 0.28)" : "0 2px 8px rgba(112, 144, 176, 0.22)"}
      >
        {!mine && (
          <Text
            display="inline-block"
            fontSize="xs"
            fontWeight="700"
            letterSpacing="0.2px"
            color={nameColor}
            bg={nameBg}
            borderRadius="full"
            px="8px"
            py="1px"
            mb="4px"
          >
            {message.sender?.name}
          </Text>
        )}

        {quote && (
          <Box
            bg={mine ? "whiteAlpha.200" : quoteBg}
            borderLeft="3px solid"
            borderColor={mine ? "whiteAlpha.800" : quoteBorder}
            borderRadius="8px"
            px="10px"
            py="4px"
            mb="6px"
            cursor="pointer"
            onClick={() => onJumpTo?.(message.reply_to.id)}
          >
            {quote.name && (
              <Text fontSize="xs" fontWeight="700" color={mine ? "white" : senderColor} noOfLines={1}>
                {quote.name}
              </Text>
            )}
            <Text fontSize="xs" color={metaColor} noOfLines={2}>
              {quote.text}
            </Text>
          </Box>
        )}

        {attachment && isImage && (
          <Image
            src={fileUrl}
            alt={attachment.name}
            maxH="280px"
            borderRadius="16px"
            mt="2px"
            mb={message.body ? 2 : 0}
            cursor="zoom-in"
            onClick={() => onPreview?.(fileUrl, attachment.name)}
          />
        )}

        {attachment && !isImage && (
          <Link
            href={fileUrl}
            isExternal
            _hover={{ textDecoration: "none" }}
            display="block"
            mt="2px"
            mb={message.body ? 2 : 0}
          >
            <Flex align="center" gap={2} bg={mine ? "whiteAlpha.200" : fileBg} borderRadius="16px" p="10px">
              <Flex boxSize="36px" borderRadius="full" bg={mine ? "whiteAlpha.300" : "blue.50"} align="center" justify="center">
                <Icon as={MdInsertDriveFile} boxSize={5} color={mine ? "white" : "blue.500"} />
              </Flex>
              <Box minW={0}>
                <Text fontSize="sm" fontWeight="600" noOfLines={1} wordBreak="break-all">
                  {attachment.name}
                </Text>
                <Text fontSize="xs" color={metaColor}>
                  {formatFileSize(attachment.size)}
                </Text>
              </Box>
            </Flex>
          </Link>
        )}

        {message.body && (
          <Text fontSize="sm" lineHeight="1.5" whiteSpace="pre-wrap" wordBreak="break-word">
            {message.body}
          </Text>
        )}

        <Flex justify="flex-end" align="center" gap="6px" mt="2px">
          {attachment && (
            <Link href={downloadUrl} display="flex" aria-label="Download attachment" color={metaColor}>
              <Icon as={MdFileDownload} boxSize="14px" />
            </Link>
          )}
          <Text fontSize="10px" color={metaColor}>
            {formatChatTime(message.create_date)}
          </Text>
        </Flex>
      </Box>
      <Tooltip label="Reply (or double-click the message)" hasArrow>
        <IconButton
          aria-label="Reply"
          icon={<Icon as={MdReply} boxSize="18px" />}
          boxSize="30px"
          minW="30px"
          variant="ghost"
          color="brand.500"
          borderRadius="full"
          order={mine ? -1 : 1}
          _hover={{ bg: "blue.50" }}
          onClick={() => onReply?.(message)}
        />
      </Tooltip>
    </Flex>
  );
};

export default React.memo(ChatMessage);
