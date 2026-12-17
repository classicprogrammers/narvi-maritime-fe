// Chakra imports
import { Box, useDisclosure } from "@chakra-ui/react";
import Footer from "components/footer/FooterAdmin.js";
// Layout components
import Navbar from "components/navbar/NavbarAdmin.js";
import Sidebar from "components/sidebar/Sidebar.js";
import { SidebarContext } from "contexts/SidebarContext";
import React, { useState, useEffect, useMemo, useRef } from "react";
import { Redirect, Route, Switch, useHistory, useLocation } from "react-router-dom";
import routes, { hiddenRoutes, getFilteredRoutes } from "routes.js";
// API Modal component
import { useUser } from "redux/hooks/useUser";
import { isClientUserType } from "utils/userType";
import { getCurrentStoredToken } from "utils/authStorage";
import ApiModal from "components/ApiModal";
import { preloadAll, getCached, MASTER_KEYS } from "utils/masterDataCache";
import { useDraftsSync } from "hooks/useDraftsSync";
import ChristmasToggle from "components/seasonal/ChristmasToggle";
import { isSmallDesktop } from "utils/sidebarLayout";
import { isStagingEnvironment, STAGING_BANNER_HEIGHT } from "components/StagingBanner";
import FloatingChatButton from "components/chat/FloatingChatButton";
import { useChatAccess } from "hooks/useChatAccess";
import ChristmasTree from "components/seasonal/ChristmasTree";
import SnowFall from "components/seasonal/SnowFall";
import useChristmasTheme from "hooks/useChristmasTheme";

// Custom Chakra theme
// Height of the footer under the page content, so a short page fits the screen without a page scrollbar
const FOOTER_HEIGHT = "50px";

export default function Dashboard(props) {
  const { ...rest } = props;
  // states and functions
  const [fixed] = useState(false);
  const [toggleSidebar, setToggleSidebar] = useState(() => !isSmallDesktop(window.innerWidth));
  const [isSidebarHovered, setIsSidebarHovered] = useState(false);
  // Collapse when the window shrinks to a small desktop, expand when it grows back (a manual toggle in between is kept)
  useEffect(() => {
    let wasSmall = isSmallDesktop(window.innerWidth);
    const onResize = () => {
      const small = isSmallDesktop(window.innerWidth);
      if (small !== wasSmall) {
        wasSmall = small;
        setToggleSidebar(!small);
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const history = useHistory();
  const location = useLocation();
  const { user, checkAuth } = useUser();
  useDraftsSync();
  const { enabled: themed } = useChristmasTheme();

  // Check auth on mount to ensure user data is loaded from localStorage
  // Run this ONLY once on mount to avoid update loops
  useEffect(() => {
    checkAuth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Preload master data once when user is authenticated (ref prevents re-running and infinite loop)
  const hasPreloadedRef = useRef(false);
  useEffect(() => {
    if (!user || !getCurrentStoredToken()) return;
    if (hasPreloadedRef.current) return;
    const cachedClients = getCached(MASTER_KEYS.CLIENTS);
    const cachedCountries = getCached(MASTER_KEYS.COUNTRIES);
    const hasCachedData = (Array.isArray(cachedClients) && cachedClients.length > 0) ||
      (Array.isArray(cachedCountries) && cachedCountries.length > 0);
    if (hasCachedData) {
      hasPreloadedRef.current = true;
      return;
    }
    hasPreloadedRef.current = true;
    preloadAll().catch((err) => console.warn("Master data preload failed:", err));
  }, [user]);

  // Filter routes based on user type - use useMemo to recalculate when user changes
  const filteredRoutes = useMemo(() => {
    if (isClientUserType(user?.user_type)) return [];
    const userType = user?.user_type || "user";
    return getFilteredRoutes(userType);
  }, [user?.user_type]);

  const filteredHiddenRoutes = useMemo(() => {
    const isAdmin = (user?.user_type || "user") === "admin";
    return hiddenRoutes.filter((route) => !route.adminOnly || isAdmin);
  }, [user?.user_type]);

  // functions for changing the states from components
  const getRoute = () => {
    return window.location.pathname !== "/admin/full-screen-maps";
  };
  // Match pathname to route path (handles dynamic segments like :id?)
  const pathMatchesRoute = (pathname, layout, path, exact = false) => {
    const full = ((layout || "") + (path || "")).replace(/\/:[^/]*/g, "");
    const basePath = full.replace(/\/$/, "") || "/";
    const normalizedPath = (pathname || "").replace(/\/$/, "") || "/";
    if (exact) {
      return normalizedPath === basePath;
    }
    return normalizedPath === basePath || normalizedPath.startsWith(`${basePath}/`);
  };
  const findBestSubmenuMatch = (pathname, layout, submenu = []) => {
    let bestMatch = null;
    submenu.forEach((subItem) => {
      if (!pathMatchesRoute(pathname, layout, subItem.path, subItem.exact)) return;
      const matchLength = `${layout || ""}${subItem.path || ""}`.length;
      if (!bestMatch || matchLength > bestMatch.matchLength) {
        bestMatch = { item: subItem, matchLength };
      }
    });
    return bestMatch?.item ?? null;
  };
  const isQuotationFormPath = (pathname) => {
    const p = (pathname || "").toLowerCase().replace(/\/$/, "") || "/";
    return (
      p === "/admin/quotations/create" ||
      p.startsWith("/admin/quotations/create/") ||
      p === "/admin/quotations/manual" ||
      /^\/admin\/quotations\/edit\/\d+/.test(p) ||
      /^\/admin\/quotations\/view\/\d+/.test(p)
    );
  };
  const getStockManagePageTitle = (pathname, location) => {
    const normalizedPath = (pathname || "").replace(/\/$/, "") || "/";
    if (normalizedPath !== "/admin/stock-list/stock") {
      return null;
    }
    const state = location?.state || {};
    const hasSelectedItems = Array.isArray(state.selectedItems) && state.selectedItems.length > 0;
    const hasBulkIds = Boolean(new URLSearchParams(location?.search || "").get("ids"));
    return hasSelectedItems || hasBulkIds ? "Edit Stock" : "Add Stock";
  };
  const getRateManagePageTitle = (pathname, location) => {
    const normalizedPath = (pathname || "").replace(/\/$/, "") || "/";
    if (normalizedPath !== "/admin/quotations/rate-list/rate") {
      return null;
    }
    const state = location?.state || {};
    const hasSelectedItems = Array.isArray(state.selectedItems) && state.selectedItems.length > 0;
    return hasSelectedItems ? "Edit Rate" : "Add Rate";
  };
  const getActiveRoute = (routes, location = {}) => {
    const pathname = location.pathname || window.location.pathname;
    if (isQuotationFormPath(pathname)) {
      return "Quotations";
    }
    const stockManageTitle = getStockManagePageTitle(pathname, location);
    if (stockManageTitle) {
      return stockManageTitle;
    }
    const rateManageTitle = getRateManagePageTitle(pathname, location);
    if (rateManageTitle) {
      return rateManageTitle;
    }
    let activeRoute = "Dashboard";
    for (let i = 0; i < routes.length; i++) {
      if (routes[i].collapse) {
        let collapseActiveRoute = getActiveRoute(routes[i].items, location);
        if (collapseActiveRoute !== activeRoute) {
          return collapseActiveRoute;
        }
      } else if (routes[i].category) {
        let categoryActiveRoute = getActiveRoute(routes[i].items, location);
        if (categoryActiveRoute !== activeRoute) {
          return categoryActiveRoute;
        }
      } else if (routes[i].submenu) {
        const submenuMatch = findBestSubmenuMatch(pathname, routes[i].layout, routes[i].submenu);
        if (submenuMatch) {
          return submenuMatch.name;
        }
      } else {
        if (pathMatchesRoute(pathname, routes[i].layout, routes[i].path)) {
          return routes[i].name;
        }
      }
    }
    return activeRoute;
  };

  const activeBrandText = useMemo(
    () => getActiveRoute([...routes, ...hiddenRoutes], location),
    [location.pathname, location.search, location.state]
  );

  const getActiveNavbar = (routes, pathname = window.location.pathname) => {
    let activeNavbar = false;
    for (let i = 0; i < routes.length; i++) {
      if (routes[i].collapse) {
        let collapseActiveNavbar = getActiveNavbar(routes[i].items, pathname);
        if (collapseActiveNavbar !== activeNavbar) {
          return collapseActiveNavbar;
        }
      } else if (routes[i].category) {
        let categoryActiveNavbar = getActiveNavbar(routes[i].items, pathname);
        if (categoryActiveNavbar !== activeNavbar) {
          return categoryActiveNavbar;
        }
      } else if (routes[i].submenu) {
        const submenuMatch = findBestSubmenuMatch(pathname, routes[i].layout, routes[i].submenu);
        if (submenuMatch?.secondary !== undefined) {
          return submenuMatch.secondary;
        }
      } else {
        if (pathMatchesRoute(pathname, routes[i].layout, routes[i].path)) {
          return routes[i].secondary;
        }
      }
    }
    return activeNavbar;
  };
  const getActiveNavbarText = (routes, pathname = window.location.pathname) => {
    let activeNavbar = false;
    for (let i = 0; i < routes.length; i++) {
      if (routes[i].collapse) {
        let collapseActiveNavbar = getActiveNavbarText(routes[i].items, pathname);
        if (collapseActiveNavbar !== activeNavbar) {
          return collapseActiveNavbar;
        }
      } else if (routes[i].category) {
        let categoryActiveNavbar = getActiveNavbarText(routes[i].items, pathname);
        if (categoryActiveNavbar !== activeNavbar) {
          return categoryActiveNavbar;
        }
      } else if (routes[i].submenu) {
        const submenuMatch = findBestSubmenuMatch(pathname, routes[i].layout, routes[i].submenu);
        if (submenuMatch?.messageNavbar !== undefined) {
          return submenuMatch.messageNavbar;
        }
      } else {
        if (pathMatchesRoute(pathname, routes[i].layout, routes[i].path)) {
          return routes[i].messageNavbar;
        }
      }
    }
    return activeNavbar;
  };
  const getRoutes = (routes) => {
    return routes.map((prop, key) => {
      if (prop.layout === "/admin" && prop.path) {
        return (
          <Route
            path={prop.layout + prop.path}
            component={prop.component}
            key={key}
            exact={prop.exact}
          />
        );
      }
      if (prop.collapse) {
        return getRoutes(prop.items);
      }
      if (prop.category) {
        return getRoutes(prop.items);
      }
      if (prop.submenu) {
        return prop.submenu.map((subItem, subKey) => (
          <Route
            path={prop.layout + subItem.path}
            component={subItem.component}
            key={`${key}-${subKey}`}
            exact={subItem.exact}
          />
        ));
      } else {
        return null;
      }
    });
  };
  document.documentElement.dir = "ltr";
  const { onOpen } = useDisclosure();
  const { canChat } = useChatAccess();
  document.documentElement.dir = "ltr";
  return (
    <Box>
      {themed ? <SnowFall count={14} zIndex={1100} /> : null}
      {themed ? <ChristmasTree /> : null}
      <ChristmasToggle bottom={canChat ? "74px" : "16px"} />
      <FloatingChatButton />
      <Box>
        <SidebarContext.Provider
          value={{
            toggleSidebar,
            setToggleSidebar,
            isSidebarHovered,
            setIsSidebarHovered,
          }}
        >
          <Sidebar
            routes={filteredRoutes}
            display="none"
            onHoverChange={setIsSidebarHovered}
            {...rest}
          />
          <Box
            float="right"
            minHeight="90vh"
            height="100%"
            overflow="auto"
            position="relative"
            maxHeight="100%"
            w={{
              base: "100%",
              xl:
                toggleSidebar || isSidebarHovered
                  ? "calc( 100% - 225px )"
                  : "calc( 100% - 80px )",
            }}
            maxWidth={{
              base: "100%",
              xl:
                toggleSidebar || isSidebarHovered
                  ? "calc( 100% - 225px )"
                  : "calc( 100% - 80px )",
            }}
            ml={{
              base: "0px",
              xl: toggleSidebar || isSidebarHovered ? "225px" : "80px",
            }}
            pr={{ base: "0px", xl: "20px" }}
            pl={{ base: "0px", xl: "20px" }}
            transition="all 0.33s cubic-bezier(0.685, 0.0473, 0.346, 1)"
            transitionDuration=".2s, .2s, .35s"
            transitionProperty="top, bottom, width, margin-left"
            transitionTimingFunction="linear, linear, ease"
          >
            <Box position="relative" zIndex="1001">
              <Navbar
                onOpen={onOpen}
                logoText={"Narvi Maritime"}
                brandText={activeBrandText}
                secondary={getActiveNavbar(routes)}
                message={getActiveNavbarText(routes)}
                fixed={fixed}
                toggleSidebar={toggleSidebar}
                isSidebarHovered={isSidebarHovered}
                {...rest}
              />
            </Box>

            {getRoute() ? (
              <Box
                mx="auto"
                pl="15px"
                pt={{ base: "20px", md: "30px" }}
                pb={{ base: "20px", md: "30px" }}
                pe="20px"
                minH={`calc(100vh - ${isStagingEnvironment ? STAGING_BANNER_HEIGHT : "0px"} - ${FOOTER_HEIGHT})`}
                position="relative"
                zIndex="1000"
              >
                <Switch>
                  {getRoutes(filteredHiddenRoutes)}
                  {getRoutes(filteredRoutes)}
                  <Redirect from="/" to="/admin/default" />
                </Switch>
              </Box>
            ) : null}
            <Box position="relative" zIndex="1002">
              <Footer />
            </Box>
          </Box>
        </SidebarContext.Provider>
      </Box>

      {/* Global API Modal */}
      <ApiModal />
    </Box>
  );
}
