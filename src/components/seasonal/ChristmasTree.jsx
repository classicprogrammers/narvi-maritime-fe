import React from "react";
import { Box } from "@chakra-ui/react";
import nightTree from "assets/img/christmas/tree-night.png";

// Decorative tree + presents in the bottom-right corner of the client pages.
// Kept faint and non-interactive so it never covers content; hidden on small screens and in print.
function ChristmasTree() {
  return (
    <Box
      as="img"
      src={nightTree}
      alt=""
      aria-hidden="true"
      position="fixed"
      right={{ md: "12px", xl: "24px" }}
      bottom="0"
      h={{ md: "280px", xl: "380px" }}
      w="auto"
      opacity={0.5}
      pointerEvents="none"
      userSelect="none"
      zIndex={0}
      display={{ base: "none", md: "block" }}
      sx={{ "@media print": { display: "none" } }}
    />
  );
}

export default ChristmasTree;
