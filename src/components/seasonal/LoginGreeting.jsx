import React from "react";
import { Box, Flex, Icon, Text } from "@chakra-ui/react";
import { MdAcUnit } from "react-icons/md";
import useChristmasTheme from "hooks/useChristmasTheme";
import { getGreetingYear } from "utils/christmasTheme";
import { SCRIPT_FONT, useScriptFont } from "components/seasonal/ChristmasBanner";

// Small festive wish shown at the bottom of the login cards while the theme is on.
function LoginGreeting(props) {
  const { enabled } = useChristmasTheme();
  useScriptFont(enabled);
  if (!enabled) return null;

  return (
    <Box textAlign="center" {...props}>
      <Flex align="center" justify="center" gap={2}>
        <Icon as={MdAcUnit} boxSize="16px" color="#f5d77a" />
        <Text fontFamily={SCRIPT_FONT} fontSize={{ base: "lg", md: "xl" }} fontWeight="700" color="white" lineHeight="1.2">
          Merry Christmas &amp; Happy New Year {getGreetingYear()}
        </Text>
        <Icon as={MdAcUnit} boxSize="16px" color="#f5d77a" />
      </Flex>
      <Text mt={1} fontSize="xs" color="whiteAlpha.800">
        Wishing you smooth sailing and a bright year ahead.
      </Text>
    </Box>
  );
}

export default LoginGreeting;
