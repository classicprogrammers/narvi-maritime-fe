import React, { useContext, useState } from "react";

// chakra imports
import {
  Box,
  Flex,
  Drawer,
  DrawerBody,
  Icon,
  IconButton,
  useColorModeValue,
  DrawerOverlay,
  useDisclosure,
  DrawerContent,
  DrawerCloseButton,
} from "@chakra-ui/react";
import Content from "components/sidebar/components/Content";
import {
  renderThumb,
  renderTrack,
  renderView,
} from "components/scrollbar/Scrollbar";
import { Scrollbars } from "react-custom-scrollbars-2";
import PropTypes from "prop-types";
import { SidebarContext } from "contexts/SidebarContext";
import useChristmasTheme from "hooks/useChristmasTheme";
import sidebarTree from "assets/img/christmas/tree-frost.png";

// Assets
import { IoMenuOutline } from "react-icons/io5";
import { MdChevronLeft, MdChevronRight } from "react-icons/md";

const TREE_HEIGHT = "min(300px, 33vh)";

// The menu only scrolls vertically: no horizontal bar.
const renderHiddenTrack = ({ style, ...props }) => <div {...props} style={{ ...style, display: "none" }} />;
const renderViewNoX = ({ style, ...props }) => (
  <Box
    me={{ base: "0px !important", lg: "-16px !important" }}
    style={{ ...style, marginBottom: -22, overflowX: "hidden" }}
    {...props}
  />
);

// Menu text uses the same size as normal text
const SIDEBAR_TEXT_SIZE = "0.9375rem";

function Sidebar(props) {
  const { routes, onHoverChange } = props;
  const { toggleSidebar, setToggleSidebar } = useContext(SidebarContext);
  const [isHovered, setIsHovered] = useState(false);
  const { enabled: themed } = useChristmasTheme();
  const [hoverTimeout, setHoverTimeout] = useState(null);

  let variantChange = "0.2s linear";
  let shadow = useColorModeValue(
    "14px 17px 40px 4px rgba(112, 144, 176, 0.08)",
    "unset"
  );
  // Chakra Color Mode
  let sidebarBg = useColorModeValue("white", "navy.800");
  let sidebarMargins = "0px";
  const toggleBtnColor = useColorModeValue("gray.600", "gray.200");
  const toggleBtnBorder = useColorModeValue("gray.300", "whiteAlpha.400");
  const toggleBtnHover = useColorModeValue("gray.100", "navy.700");

  // Determine if sidebar should be expanded (either by toggle or hover)
  const isExpanded = toggleSidebar || isHovered;
  // The tree gets its own space at the bottom, so menu items scroll above it instead of under it.
  const showTree = themed && isExpanded;

  const handleMouseEnter = () => {
    if (hoverTimeout) {
      clearTimeout(hoverTimeout);
    }
    setIsHovered(true);
    if (onHoverChange) onHoverChange(true);
  };

  const handleMouseLeave = () => {
    const timeout = setTimeout(() => {
      setIsHovered(false);
      if (onHoverChange) onHoverChange(false);
    }, 300); // 300ms delay before collapsing
    setHoverTimeout(timeout);
  };

  // SIDEBAR
  return (
    <Box
      display={{ sm: "none", xl: "block" }}
      sx={{ "& p": { fontSize: SIDEBAR_TEXT_SIZE } }}
      w="100%"
      position="fixed"
      minH="100%"
      zIndex="1000"
    >
      <Box position="relative" w={isExpanded ? "234px" : "80px"} transition={variantChange}>
      <IconButton
        aria-label={toggleSidebar ? "Collapse sidebar" : "Expand sidebar"}
        icon={<Icon as={toggleSidebar ? MdChevronLeft : MdChevronRight} boxSize={5} />}
        onClick={() => setToggleSidebar(!toggleSidebar)}
        position="absolute"
        top="72px"
        right="-14px"
        zIndex={5}
        size="xs"
        boxSize="28px"
        minW="28px"
        borderRadius="full"
        bg={sidebarBg}
        color={toggleBtnColor}
        border="1px solid"
        borderColor={toggleBtnBorder}
        boxShadow="sm"
        _hover={{ bg: toggleBtnHover }}
      />
      <Box
        bg={sidebarBg}
        transition={variantChange}
        w="100%"
        h="100vh"
        m={sidebarMargins}
        minH="100%"
        overflowX="hidden"
        position="relative"
        boxShadow={shadow}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        _hover={{ cursor: "default" }}
      >
        {showTree ? (
          <Box
            as="img"
            src={sidebarTree}
            alt=""
            aria-hidden="true"
            position="absolute"
            left="50%"
            transform="translateX(-50%)"
            bottom="25px"
            h={TREE_HEIGHT}
            w="auto"
            maxW="280px"
            pointerEvents="none"
            userSelect="none"
            sx={{ "@media print": { display: "none" } }}
          />
        ) : null}
        <Box h={showTree ? `calc(100% - ${TREE_HEIGHT} - 25px)` : "100%"}>
          <Scrollbars
            autoHide
            renderTrackVertical={renderTrack}
            renderThumbVertical={renderThumb}
            renderTrackHorizontal={renderHiddenTrack}
            renderView={renderViewNoX}
          >
            <Content routes={routes} collapsed={!isExpanded} />
          </Scrollbars>
        </Box>
      </Box>
      </Box>
    </Box>
  );
}

// FUNCTIONS
export function SidebarResponsive(props) {
  let sidebarBackgroundColor = useColorModeValue("white", "navy.800");
  let menuColor = useColorModeValue("gray.400", "white");
  // // SIDEBAR
  const { isOpen, onOpen, onClose } = useDisclosure();
  const btnRef = React.useRef();

  const { routes } = props;
  // let isWindows = navigator.platform.startsWith("Win");
  //  BRAND

  return (
    <Flex display={{ sm: "flex", xl: "none" }} alignItems="center">
      <Flex ref={btnRef} w="max-content" h="max-content" onClick={onOpen}>
        <Icon
          as={IoMenuOutline}
          color={menuColor}
          my="auto"
          w="20px"
          h="20px"
          me="10px"
          _hover={{ cursor: "pointer" }}
        />
      </Flex>
      <Drawer
        isOpen={isOpen}
        onClose={onClose}
        placement={document.documentElement.dir === "rtl" ? "right" : "left"}
        finalFocusRef={btnRef}
      >
        <DrawerOverlay />
        <DrawerContent w="285px" maxW="285px" sx={{ "& p": { fontSize: SIDEBAR_TEXT_SIZE } }} bg={sidebarBackgroundColor}>
          <DrawerCloseButton
            zIndex="3"
            onClose={onClose}
            _focus={{ boxShadow: "none" }}
            _hover={{ boxShadow: "none" }}
          />
          <DrawerBody maxW="285px" px="0rem" pb="0">
            <Scrollbars
              autoHide
              renderTrackVertical={renderTrack}
              renderThumbVertical={renderThumb}
              renderView={renderView}
            >
              <Content routes={routes} />
            </Scrollbars>
          </DrawerBody>
        </DrawerContent>
      </Drawer>
    </Flex>
  );
}
// PROPS

Sidebar.propTypes = {
  logoText: PropTypes.string,
  routes: PropTypes.arrayOf(PropTypes.object),
  variant: PropTypes.string,
};

export default Sidebar;
