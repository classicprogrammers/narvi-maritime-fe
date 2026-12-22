import { mode } from "@chakra-ui/theme-tools";
export const globalStyles = {
  colors: {
    brand: {
      100: "#E9E3FF",
      200: "#174693",
      300: "#174693",
      400: "#174693",
      500: "#174693",
      600: "#174693",
      700: "#174693",
      800: "#174693",
      900: "#174693",
    },
    brandScheme: {
      100: "#E9E3FF",
      200: "#174693",
      300: "#174693",
      400: "#174693",
      500: "#174693",
      600: "#174693",
      700: "#174693",
      800: "#174693",
      900: "#174693",
    },
    brandTabs: {
      100: "#E9E3FF",
      200: "#174693",
      300: "#174693",
      400: "#174693",
      500: "#174693",
      600: "#174693",
      700: "#174693",
      800: "#174693",
      900: "#174693",
    },
    secondaryGray: {
      100: "#E0E5F2",
      200: "#E1E9F8",
      300: "#F4F7FE",
      400: "#E9EDF7",
      500: "#8F9BBA",
      600: "#A3AED0",
      700: "#707EAE",
      800: "#707EAE",
      900: "#174693",
    },
    red: {
      100: "#FEEFEE",
      500: "#EE5D50",
      600: "#E31A1A",
    },
    blue: {
      50: "#EFF4FB",
      500: "#3965FF",
    },
    orange: {
      100: "#FFF6DA",
      500: "#FFB547",
    },
    green: {
      100: "#E6FAF5",
      500: "#01B574",
    },
    navy: {
      50: "#d0dcfb",
      100: "#aac0fe",
      200: "#a3b9f8",
      300: "#728fea",
      400: "#174693",
      500: "#174693",
      600: "#174693",
      700: "#1B254B",
      800: "#111c44",
      900: "#0b1437",
    },
    gray: {
      100: "#FAFCFE",
    },
  },
  styles: {
    global: (props) => ({
      body: {
        overflowX: "hidden",
        fontSize: "sm",
        bg: mode("secondaryGray.300", "navy.900")(props),
        fontFamily: "DM Sans",
        letterSpacing: "-0.5px",
      },
      input: {
        color: "gray.700",
      },
      // Form controls do not inherit the page letter-spacing by default, which made them look looser than table text
      "input, select, textarea, button": {
        letterSpacing: "inherit",
      },
      html: {
        fontFamily: "DM Sans",
        // Chakra sizes text and spacing in rem, so a smaller root size makes the whole UI a bit more compact.
        // Large screens: 13.5px (default 16px). Small desktops: 12.6px. Tablets and phones stay at 16px.
        "@media (min-width: 1700px)": { fontSize: "13.5px" },
        "@media (min-width: 1024px) and (max-width: 1699px)": { fontSize: "12.6px" },
      },
      // Table cells use the base text size, whatever size a screen set on them
      // Checkbox internals are left out: their font size sets the tick size, and a bigger one breaks out of the box
      ".chakra-table td, .chakra-table td *:not(:where(.chakra-checkbox__control *))": {
        fontSize: "sm",
      },
      // Uppercase headings look bigger than the data under them, so they are a touch smaller with the data's spacing
      ".chakra-table th, .chakra-table th *:not(:where(.chakra-checkbox__control *))": {
        fontSize: "calc(0.9375rem * 0.9)",
        letterSpacing: "0.02em",
        fontWeight: "600",
      },
      // Strong keyboard-focus indicator across the app.
      // Keeps tab navigation visible on inputs, selects, buttons, links, etc.
      "a:focus-visible, button:focus-visible, [role='button']:focus-visible, input:focus-visible, textarea:focus-visible, select:focus-visible, [tabindex]:focus-visible": {
        outline: "2px solid #174693 !important",
        outlineOffset: "2px !important",
        boxShadow: "0 0 0 3px rgba(23, 70, 147, 0.25) !important",
        borderColor: "#174693 !important",
      },
    }),
  },
};
