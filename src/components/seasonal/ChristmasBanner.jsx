import React, { useEffect, useState } from "react";
import { Box, CloseButton, Flex, Icon, Text } from "@chakra-ui/react";
import { MdAcUnit } from "react-icons/md";
import useChristmasTheme from "hooks/useChristmasTheme";
import {
  dismissChristmasBanner,
  getGreetingYear,
  isChristmasBannerDismissed,
} from "utils/christmasTheme";
import nightScene from "assets/img/christmas/card-bg-2.jpg";

export const SCRIPT_FONT = "'Dancing Script', 'Brush Script MT', cursive";
// The scene sits in the middle at a fixed width (so less of it is cropped) and
// blends into the white card on both sides.
const NIGHT_FADE =
  "linear-gradient(to right, transparent 0%, rgba(0, 0, 0, 0.6) 12%, #000 26%, #000 74%, rgba(0, 0, 0, 0.6) 88%, transparent 100%)";
const FONT_LINK_ID = "christmas-script-font";

// Loads the script font once, only when the greeting is actually shown.
export const useScriptFont = (active) => {
  useEffect(() => {
    if (!active || document.getElementById(FONT_LINK_ID)) return;
    const link = document.createElement("link");
    link.id = FONT_LINK_ID;
    link.rel = "stylesheet";
    link.href =
      "https://fonts.googleapis.com/css2?family=Dancing+Script:wght@600;700&display=swap";
    document.head.appendChild(link);
  }, [active]);
};

// Dismissible greeting for the client Dashboard. Dismissal is remembered
// per greeting year; it only shows while the Christmas theme is on.
// Snowy night scene in the middle, blending into the white card on both sides.
function ChristmasBanner() {
  const { enabled } = useChristmasTheme();
  const year = getGreetingYear();
  const [dismissed, setDismissed] = useState(() =>
    isChristmasBannerDismissed(year),
  );

  useScriptFont(enabled && !dismissed);

  if (!enabled || dismissed) return null;

  const handleClose = () => {
    dismissChristmasBanner(year);
    setDismissed(true);
  };

  return (
    <Flex
      align="center"
      gap={3}
      mb={4}
      px={{ base: 4, md: 6 }}
      py={{ base: 5, md: 8 }}
      minH={{ base: "110px", md: "200px" }}
      justify="center"
      position="relative"
      overflow="hidden"
      borderRadius="14px"
      bg="white"
      border="1px solid"
      borderColor="secondaryGray.200"
      borderLeftWidth="4px"
      borderLeftColor="#e8b94a"
      color="white"
      sx={{ "@media print": { display: "none" } }}
    >
      <Box
        aria-hidden="true"
        position="absolute"
        top={0}
        bottom={0}
        left="50%"
        w={{ base: "100%", md: "90%" }}
        transform="translateX(-50%)"
        bgImage={`linear-gradient(rgba(6, 12, 30, 0.25), rgba(6, 12, 30, 0.25)), url(${nightScene})`}
        bgSize="cover"
        bgPosition="center 50%"
        bgRepeat="no-repeat"
        pointerEvents="none"
        sx={{
          WebkitMaskImage: NIGHT_FADE,
          maskImage: NIGHT_FADE,
        }}
      />
      <Icon
        as={MdAcUnit}
        boxSize={{ base: "26px", md: "34px" }}
        color="#f5d77a"
        flexShrink={0}
        position="relative"
      />
      <Box minW={0} position="relative" textAlign="center">
        <Text
          fontFamily={SCRIPT_FONT}
          fontSize={{ base: "3xl", md: "5xl" }}
          fontWeight="700"
          lineHeight="1.15"
          letterSpacing="0.01em"
          textShadow="0 2px 10px rgba(0, 0, 0, 0.55)"
        >
          Wishing you smooth sailing in {year}
        </Text>
        <Text fontSize={{ base: "xs", md: "md" }} color="whiteAlpha.800">
          Merry Christmas and a Happy New Year from all of us.
        </Text>
      </Box>
      <CloseButton
        aria-label="Dismiss greeting"
        size="sm"
        position="absolute"
        top={3}
        right={3}
        color="white"
        bg="blackAlpha.400"
        _hover={{ bg: "blackAlpha.600" }}
        onClick={handleClose}
      />
    </Flex>
  );
}

export default ChristmasBanner;
