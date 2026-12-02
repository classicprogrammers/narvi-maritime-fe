import React from "react";
import { Box } from "@chakra-ui/react";
import hatImage from "assets/img/christmas/hat.png";

// Decorative Santa hat (real image). Place it with Chakra position props.
function SantaHat(props) {
  return (
    <Box
      as="img"
      src={hatImage}
      alt=""
      aria-hidden="true"
      draggable={false}
      pointerEvents="none"
      userSelect="none"
      display="block"
      h="auto"
      {...props}
    />
  );
}

export default SantaHat;
