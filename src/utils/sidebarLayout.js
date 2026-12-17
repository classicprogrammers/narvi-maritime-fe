// Desktop screens narrower than this start with the sidebar collapsed to give the page more room
export const SIDEBAR_AUTO_COLLAPSE_BELOW_PX = 1440;

export const isSmallDesktop = (width) => Number(width) < SIDEBAR_AUTO_COLLAPSE_BELOW_PX;
