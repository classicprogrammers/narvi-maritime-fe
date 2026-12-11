import React from "react";
import { Badge, Flex, Text, useColorModeValue } from "@chakra-ui/react";

// Placeholder shown instead of a dashboard card whose figures are not ready, so no misleading numbers are shown.
export default function UnderDevelopmentNotice({ message, minH = "200px" }) {
  const muted = useColorModeValue("secondaryGray.700", "secondaryGray.600");
  return (
    <Flex direction="column" align="center" justify="center" textAlign="center" gap={2} minH={minH} px={4}>
      <Badge colorScheme="orange" borderRadius="8px" px={3} py={1}>
        Under development
      </Badge>
      {message ? (
        <Text fontSize="sm" color={muted} maxW="420px">
          {message}
        </Text>
      ) : null}
    </Flex>
  );
}
