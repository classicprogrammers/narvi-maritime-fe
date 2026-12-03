/* eslint-disable */
import React, { useState, useEffect } from "react";
import { NavLink, useLocation } from "react-router-dom";
// chakra imports
import {
  Box,
  Flex,
  HStack,
  Text,
  useColorModeValue,
  Collapse,
  IconButton,
  Badge,
} from "@chakra-ui/react";
import { useSelector } from "react-redux";
import { selectDraftCount } from "redux/slices/draftsSlice";
import { ChevronDownIcon, ChevronRightIcon } from "@chakra-ui/icons";

// DOM id of a menu's sub item list (used to scroll it into view when opened).
const submenuDomId = (name) => `sidebar-submenu-${String(name).replace(/[ 	]+/g, "-").toLowerCase()}`;

export function SidebarLinks(props) {
  //   Chakra color mode
  let location = useLocation();
  let activeColor = useColorModeValue("gray.700", "white");
  let inactiveColor = useColorModeValue(
    "secondaryGray.600",
    "secondaryGray.600"
  );
  let activeIcon = useColorModeValue("#174693", "white");
  let textColor = useColorModeValue("secondaryGray.500", "white");
  let brandColor = useColorModeValue("#174693", "#174693");

  const draftCount = useSelector(selectDraftCount);
  const { routes, collapsed = false } = props;
  const [openSubmenus, setOpenSubmenus] = useState({});
  const [, setAddStockFlagDummy] = useState(0);

  const pathname = (location.pathname || "").replace(/\/$/, "") || "/";
  const isStockFormPath = (path = pathname) => {
    const p = (path || "").replace(/\/$/, "") || "/";
    return p === "/admin/stock-list/stock";
  };
  const isAddStockWithData =
    isStockFormPath() &&
    (typeof sessionStorage !== "undefined" && sessionStorage.getItem("addStockHasData") === "1");

  React.useEffect(() => {
    const onAddStockHasDataChange = () => setAddStockFlagDummy((n) => n + 1);
    window.addEventListener("addStockHasDataChange", onAddStockHasDataChange);
    return () => window.removeEventListener("addStockHasDataChange", onAddStockHasDataChange);
  }, []);

  const isClientEditMode =
    pathname.includes("/customer-registration") &&
    (location.state?.client || location.state?.clientId);
  const isAgentEditMode =
    pathname.includes("/vendor-registration") &&
    /\/vendor-registration\/\d+/.test(pathname);
  const isShippingOrderEditMode =
    pathname.includes("/shipping-orders/edit") &&
    /\/shipping-orders\/edit\/\d+/.test(pathname);
  const isStockListEditMode =
    isStockFormPath() &&
    Array.isArray(location.state?.selectedItems) &&
    location.state.selectedItems.length > 0;

  const isQuotationFormPath = (path = pathname) => {
    const p = (path || "").toLowerCase().replace(/\/$/, "") || "/";
    return (
      p === "/admin/quotations/create" ||
      p.startsWith("/admin/quotations/create/") ||
      p === "/admin/quotations/manual" ||
      /^\/admin\/quotations\/edit\/\d+/.test(p) ||
      /^\/admin\/quotations\/view\/\d+/.test(p)
    );
  };

  const isCurrentPath = (targetPath) => {
    const normalized = (targetPath || "").replace(/\/$/, "") || "/";
    return pathname === normalized;
  };

  const openInNewTab = (targetPath) =>
    (isClientEditMode || isAgentEditMode || isShippingOrderEditMode || isStockListEditMode || isAddStockWithData) && !isCurrentPath(targetPath);

  const SidebarNavLink = ({ to, children, blank = false }) => {
    const targetPath = (to || "").replace(/\/$/, "") || "/";
    if (blank || openInNewTab(targetPath)) {
      return (
        <a
          href={to}
          target="_blank"
          rel="noopener noreferrer"
          style={{ textDecoration: "none" }}
        >
          {children}
        </a>
      );
    }
    return <NavLink to={to}>{children}</NavLink>;
  };

  // Auto-open submenus on mount if current path matches a submenu item
  useEffect(() => {
    const checkAndOpenSubmenus = () => {
      const newOpenSubmenus = {};
      
      const checkRoutes = (routeList) => {
        routeList.forEach((route) => {
          if (route.submenu && route.submenu.length > 0) {
            // Check if any submenu item matches current location
            const hasActiveSubmenu = route.submenu.some((subItem) => {
              const subPath = route.layout + subItem.path;
              const currentPath = location.pathname.toLowerCase();
              if (currentPath.includes(subPath.toLowerCase())) {
                return true;
              }
              if (subItem.path === "/quotations/list" && isQuotationFormPath(currentPath)) {
                return true;
              }
              return false;
            });
            
            if (hasActiveSubmenu) {
              newOpenSubmenus[route.name] = true;
            }
          }
          
          // Recursively check nested routes
          if (route.items) {
            checkRoutes(route.items);
          }
        });
      };
      
      checkRoutes(routes);
      if (Object.keys(newOpenSubmenus).length > 0) {
        setOpenSubmenus(newOpenSubmenus);
      }
    };
    
    checkAndOpenSubmenus();
  }, [location.pathname, routes]);

  // verifies if routeName is the one active (in browser input)
  const activeRoute = (routeName) => {
    const pathname = location.pathname.toLowerCase();
    const normalizedRoute = routeName.toLowerCase();
    const fullRoute = '/admin' + normalizedRoute;
    // Get source page from location.state
    const sourcePage = location.state?.sourcePage || null;
    
    // Edit stock via stock form: highlight the source list tab
    if (isStockFormPath() &&
      Array.isArray(location.state?.selectedItems) &&
      location.state.selectedItems.length > 0
    ) {
      if (sourcePage === 'main-db' && normalizedRoute === '/stock-list/main-db') {
        return true;
      }
      if (sourcePage === 'stocks' && normalizedRoute === '/stock-list/stocks') {
        return true;
      }
      // If on edit page but no source page specified, don't highlight anything
      return false;
    }

    // Quotation create/edit pages should highlight the Quotations list tab
    if (isQuotationFormPath(pathname)) {
      return normalizedRoute === "/quotations/list";
    }

    // New CI PL vs Archived CI PL — only one should be active
    if (normalizedRoute === "/forms/ci-pl/archived") {
      return pathname === "/admin/forms/ci-pl/archived" || pathname.startsWith("/admin/forms/ci-pl/archived/");
    }
    if (normalizedRoute === "/forms/ci-pl") {
      return pathname === "/admin/forms/ci-pl" || pathname === "/admin/forms/ci-pl/";
    }
    
    // Check for exact match
    if (pathname === fullRoute || pathname === fullRoute + '/') {
      return true;
    }
    
    // Check if pathname starts with the route
    if (pathname.startsWith(fullRoute)) {
      const remainingPath = pathname.substring(fullRoute.length);
      // If remaining path starts with a hyphen, it's a different route (e.g., "main-db-edit")
      if (remainingPath.startsWith('-')) {
        return false;
      }
      // If remaining path is empty, starts with '/', or starts with '?' (query params), it's a match
      if (remainingPath === '' || remainingPath.startsWith('/') || remainingPath.startsWith('?')) {
        return true;
      }
      // e.g. /stock-list/stock must not match /stock-list/stocks
      return false;
    }
    
    // Fallback to includes check for other routes (but exclude hyphenated variants)
    if (pathname.includes(normalizedRoute)) {
      // Special case: prevent "main-db" from matching "main-db-edit"
      if (normalizedRoute === '/stock-list/main-db' && pathname.includes('/stock-list/main-db-')) {
        return false;
      }
      // Special case: prevent "stock" from matching "stocks"
      if (normalizedRoute === '/stock-list/stock' && pathname.includes('/stock-list/stocks')) {
        return false;
      }
      return true;
    }
    
    return false;
  };

  // Toggle submenu open/closed state
  const toggleSubmenu = (routeName) => {
    const opening = !openSubmenus[routeName];
    setOpenSubmenus((prev) => ({
      ...prev,
      [routeName]: !prev[routeName],
    }));
    if (opening) {
      // After the expand animation, scroll the sidebar so the new sub items are fully visible.
      setTimeout(() => {
        const el = document.getElementById(submenuDomId(routeName));
        if (el) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }, 320);
    }
  };

  // this function creates the links from the secondary accordions (for example auth -> sign-in -> default)
  const createLinks = (routes) => {
    // Filter out hidden routes to find the last visible menu
    const visibleRoutes = routes.filter(route => !route.hidden);
    return routes.map((route, index) => {
      const isLastMenu = route.name === "Configurations";
      // Skip hidden routes
      if (route.hidden) {
        return null;
      }

      if (route.category) {
        return (
          <>
            {!collapsed && (
              <Text
                fontSize={"md"}
                color={activeColor}
                fontWeight="bold"
                mx="auto"
                ps={{
                  sm: "10px",
                  xl: "16px",
                }}
                pt="18px"
                pb="12px"
                key={index}
              >
                {route.name}
              </Text>
            )}
            {createLinks(route.items)}
          </>
        );
      } else if (
        route.layout === "/admin" ||
        route.layout === "/auth" ||
        route.layout === "/rtl"
      ) {
        // Check if route has submenu
        const hasSubmenu = route.submenu && route.submenu.length > 0;
        const isSubmenuOpen = openSubmenus[route.name] || false;

        return (
          <Box key={index}>
            {hasSubmenu ? (
              // Route with submenu
              <Box>
                <Flex
                  alignItems="center"
                  justifyContent={collapsed ? "center" : "space-between"}
                  py="5px"
                  ps={collapsed ? "0px" : "10px"}
                  cursor="pointer"
                  onClick={() => toggleSubmenu(route.name)}
                  _hover={{ bg: useColorModeValue("gray.100", "gray.700") }}
                  borderRadius="md"
                >
                  <HStack spacing={collapsed ? "0px" : "26px"}>
                    <Flex w="100%" alignItems="center" justifyContent="center">
                      <Box color={textColor} me={collapsed ? "0px" : "18px"}>
                        {route.icon}
                      </Box>
                      {!collapsed && (
                        <Text me="auto" color={textColor} fontWeight="normal">
                          {route.name}
                        </Text>
                      )}
                    </Flex>
                  </HStack>
                  {!collapsed && (
                    <IconButton
                      size="sm"
                      variant="ghost"
                      icon={
                        isSubmenuOpen ? (
                          <ChevronDownIcon />
                        ) : (
                          <ChevronRightIcon />
                        )
                      }
                      aria-label="Toggle submenu"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSubmenu(route.name);
                      }}
                    />
                  )}
                </Flex>

                {!collapsed && (
                  <Collapse in={isSubmenuOpen} animateOpacity>
                    <Box pl="20px" id={submenuDomId(route.name)}>
                      {route.submenu.map((subItem, subIndex) => (
                        <SidebarNavLink
                          key={subIndex}
                          to={route.layout + subItem.path}
                        >
                          <Box pb={isLastMenu && subIndex === route.submenu.length - 1 ? "60px" : "0px"}>
                            <HStack
                              spacing={
                                activeRoute(subItem.path.toLowerCase())
                                  ? "22px"
                                  : "26px"
                              }
                              py="5px"
                              ps="10px"
                            >
                              <Flex
                                w="100%"
                                alignItems="center"
                                justifyContent="center"
                              >
                                <Box
                                  color={
                                    activeRoute(subItem.path.toLowerCase())
                                      ? activeIcon
                                      : textColor
                                  }
                                  me="18px"
                                >
                                  {subItem.icon}
                                </Box>
                                <Text
                                  me="auto"
                                  color={
                                    activeRoute(subItem.path.toLowerCase())
                                      ? activeColor
                                      : textColor
                                  }
                                  fontWeight={
                                    activeRoute(subItem.path.toLowerCase())
                                      ? "bold"
                                      : "normal"
                                  }
                                >
                                  {subItem.name}
                                </Text>
                              </Flex>
                              <Box
                                h="36px"
                                w="4px"
                                bg={
                                  activeRoute(subItem.path.toLowerCase())
                                    ? brandColor
                                    : "transparent"
                                }
                                borderRadius="5px"
                              />
                            </HStack>
                          </Box>
                        </SidebarNavLink>
                      ))}
                    </Box>
                  </Collapse>
                )}
              </Box>
            ) : (
              // Regular route without submenu
              <SidebarNavLink to={route.layout + route.path} blank={route.blank}>
                {route.icon ? (
                  <Box>
                    <HStack
                      spacing={
                        activeRoute(route.path.toLowerCase()) ? "22px" : "26px"
                      }
                      py="5px"
                      ps={collapsed ? "0px" : "10px"}
                    >
                      <Flex
                        w="100%"
                        alignItems="center"
                        justifyContent="center"
                      >
                        <Box
                          color={
                            activeRoute(route.path.toLowerCase())
                              ? activeIcon
                              : textColor
                          }
                          me={collapsed ? "0px" : "18px"}
                          position="relative"
                        >
                          {route.icon}
                          {collapsed && route.badgeKey === "drafts" && draftCount > 0 && (
                            <Box
                              data-testid="drafts-dot"
                              position="absolute"
                              top="-2px"
                              right="-4px"
                              boxSize="8px"
                              borderRadius="full"
                              bg="red.500"
                            />
                          )}
                        </Box>
                        {!collapsed && (
                          <Text
                            me="auto"
                            color={
                              activeRoute(route.path.toLowerCase())
                                ? activeColor
                                : textColor
                            }
                            fontWeight={
                              activeRoute(route.path.toLowerCase())
                                ? "bold"
                                : "normal"
                            }
                          >
                            {route.name}
                          </Text>
                        )}
                        {!collapsed && route.badgeKey === "drafts" && draftCount > 0 && (
                          <Badge colorScheme="red" borderRadius="full" px="2" me="2">
                            {draftCount}
                          </Badge>
                        )}
                      </Flex>
                      {!collapsed && (
                        <Box
                          h="36px"
                          w="4px"
                          bg={
                            activeRoute(route.path.toLowerCase())
                              ? brandColor
                              : "transparent"
                          }
                          borderRadius="5px"
                        />
                      )}
                    </HStack>
                  </Box>
                ) : (
                  <Box>
                    <HStack
                      spacing={
                        activeRoute(route.path.toLowerCase()) ? "22px" : "26px"
                      }
                      py="5px"
                      ps="10px"
                    >
                      <Text
                        me="auto"
                        color={
                          activeRoute(route.path.toLowerCase())
                            ? activeColor
                            : inactiveColor
                        }
                        fontWeight={
                          activeRoute(route.path.toLowerCase())
                            ? "bold"
                            : "normal"
                        }
                      >
                        {route.name}
                      </Text>
                      <Box h="36px" w="4px" bg="#174693" borderRadius="5px" />
                    </HStack>
                  </Box>
                )}
              </SidebarNavLink>
            )}
          </Box>
        );
      }
    });
  };
  //  BRAND
  return createLinks(routes);
}

export default SidebarLinks;
