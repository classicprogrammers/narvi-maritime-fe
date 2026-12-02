import React from "react";
import { Box, Flex, Icon, Text } from "@chakra-ui/react";
import { useLocation } from "react-router-dom";
import { MdAcUnit } from "react-icons/md";
import useChristmasTheme from "hooks/useChristmasTheme";

export const isStagingEnvironment =
  String(process.env.REACT_APP_APP_ENV || "").trim().toLowerCase() === "staging";

export const STAGING_BANNER_HEIGHT = "25px";

// Snowy-night look on the client portal only (admin keeps the plain orange bar).
const CLIENT_PATH = /^\/client(\/|$)/i;
const SNOW_DOTS = [
  { left: "8%", top: "5px", size: 3, opacity: 0.8 },
  { left: "22%", top: "14px", size: 2, opacity: 0.7 },
  { left: "36%", top: "7px", size: 2, opacity: 0.6 },
  { left: "64%", top: "13px", size: 2, opacity: 0.6 },
  { left: "71%", top: "6px", size: 3, opacity: 0.8 },
  { left: "90%", top: "14px", size: 2, opacity: 0.7 },
];

export default function StagingBanner() {
  const { pathname } = useLocation();
  const { enabled: themeOn } = useChristmasTheme();
  if (!isStagingEnvironment) return null;

  const festive = themeOn && CLIENT_PATH.test(pathname);

  return (
    <Box
      position="fixed"
      top={0}
      left={0}
      right={0}
      zIndex={2000}
      h={STAGING_BANNER_HEIGHT}
      bg={festive ? "#0f2447" : "#B45309"}
      borderBottom={festive ? "3px solid #ffffff" : undefined}
      color="white"
      display="flex"
      alignItems="center"
      justifyContent="center"
      gap={festive ? 2.5 : undefined}
      px={4}
      overflow={festive ? "hidden" : undefined}
    >
      {festive ? <Icon as={MdAcUnit} color="#b5d4f4" boxSize="14px" flexShrink={0} /> : null}
      <Text fontSize={{ base: "xs", sm: "sm" }} fontWeight="700" letterSpacing="0.04em" noOfLines={1}>
        This is the staging environment.
      </Text>
      {festive ? <Icon as={MdAcUnit} color="#b5d4f4" boxSize="14px" flexShrink={0} /> : null}
      {festive ? (
        <Flex aria-hidden="true" position="absolute" top={0} left={0} right={0} bottom={0} pointerEvents="none">
          {SNOW_DOTS.map((dot, i) => (
            <Box
              key={i}
              position="absolute"
              left={dot.left}
              top={dot.top}
              w={`${dot.size}px`}
              h={`${dot.size}px`}
              borderRadius="full"
              bg="white"
              opacity={dot.opacity}
            />
          ))}
        </Flex>
      ) : null}
    </Box>
  );
}
