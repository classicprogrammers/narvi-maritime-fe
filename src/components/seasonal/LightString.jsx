import React from "react";
import { Box, Flex } from "@chakra-ui/react";
import { keyframes } from "@emotion/react";

const twinkle = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
`;

const COLORS = ["#ffd98a", "#ffffff", "#ffc15a", "#fff3d6"];

const COUNT = 40;

// Thin string of twinkling lights hanging from the bottom edge of its parent
// (the parent must be position: relative). Decorative: no clicks, no layout shift.
function LightString(props) {
  const colors = COLORS;
  const bulbs = Array.from({ length: COUNT }, (_, i) => ({
    color: colors[i % colors.length],
    delay: (i % 5) * 0.4,
  }));

  return (
    <Flex
      aria-hidden="true"
      position="absolute"
      top="100%"
      left={0}
      right={0}
      h="12px"
      justify="space-between"
      px={2}
      pointerEvents="none"
      zIndex={2}
      borderTop="1px solid rgba(40, 40, 40, 0.35)"
      sx={{ "@media print": { display: "none" } }}
      {...props}
    >
      {bulbs.map((bulb, i) => (
        <Box
          key={i}
          w="5px"
          h="8px"
          mt="1px"
          borderRadius="45% 45% 55% 55%"
          bg={bulb.color}
          boxShadow={`0 0 5px ${bulb.color}`}
          animation={`${twinkle} 1.9s ease-in-out ${bulb.delay}s infinite`}
          sx={{ "@media (prefers-reduced-motion: reduce)": { animation: "none" } }}
        />
      ))}
    </Flex>
  );
}

export default LightString;
