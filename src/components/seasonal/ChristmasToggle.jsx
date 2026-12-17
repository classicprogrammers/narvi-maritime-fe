import React from "react";
import { Icon, IconButton, Tooltip } from "@chakra-ui/react";
import { MdAcUnit } from "react-icons/md";
import useChristmasTheme from "hooks/useChristmasTheme";

// Bottom-left button that turns the Christmas theme on or off.
function ChristmasToggle({ bottom = "16px" }) {
  const { inSeason, userEnabled: enabled, setEnabled } = useChristmasTheme();
  if (!inSeason) return null;
  const label = enabled ? "Turn off Christmas theme" : "Turn on Christmas theme";

  return (
    <Tooltip label={label} placement="right" hasArrow>
      <IconButton
        aria-label={label}
        aria-pressed={enabled}
        icon={<Icon as={MdAcUnit} boxSize="22px" />}
        onClick={() => setEnabled(!enabled)}
        position="fixed"
        left="16px"
        bottom={bottom}
        zIndex={1300}
        w="46px"
        h="46px"
        minW="46px"
        borderRadius="full"
        bg={enabled ? "#c62828" : "white"}
        color={enabled ? "white" : "secondaryGray.700"}
        border="1px solid"
        borderColor={enabled ? "rgba(255, 255, 255, 0.55)" : "secondaryGray.300"}
        boxShadow="0 8px 22px rgba(0, 0, 0, 0.28)"
        _hover={{ bg: enabled ? "#a82121" : "secondaryGray.200" }}
        _active={{ transform: "scale(0.96)" }}
        sx={{ "@media print": { display: "none" } }}
      />
    </Tooltip>
  );
}

export default ChristmasToggle;
