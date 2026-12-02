import React, { useMemo } from "react";
import { Box } from "@chakra-ui/react";
import { keyframes } from "@emotion/react";
import snow1 from "assets/img/christmas/snow-1.png";
import snow2 from "assets/img/christmas/snow-2.png";

const fall = keyframes`
  0%   { transform: translate3d(0, -8vh, 0) rotate(0deg); }
  100% { transform: translate3d(var(--drift), 108vh, 0) rotate(var(--spin)); }
`;

const IMAGES = [snow1, snow2];

// Deterministic pseudo-random so flakes don't jump on re-render.
const rand = (i, salt) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

// Decorative snow falling from top to bottom: real snowflake images plus
// small soft dots for depth. Never blocks clicks; hidden for print and
// for users who prefer reduced motion.
function SnowFall({ count = 36, zIndex = 0 }) {
  const flakes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const isImage = rand(i, 7) < 0.45;
        const size = isImage ? 16 + rand(i, 2) * 30 : 3 + rand(i, 2) * 6;
        return {
          isImage,
          src: IMAGES[i % IMAGES.length],
          left: rand(i, 1) * 100,
          size,
          duration: (isImage ? 12 : 9) + rand(i, 3) * 12,
          delay: -rand(i, 4) * 22,
          drift: (rand(i, 5) - 0.5) * 70,
          spin: (rand(i, 8) - 0.5) * 360,
          opacity: isImage ? 0.55 + rand(i, 6) * 0.35 : 0.5 + rand(i, 6) * 0.4,
        };
      }),
    [count]
  );

  return (
    <Box
      aria-hidden="true"
      position="fixed"
      top={0}
      left={0}
      right={0}
      bottom={0}
      overflow="hidden"
      pointerEvents="none"
      zIndex={zIndex}
      sx={{ "@media print, (prefers-reduced-motion: reduce)": { display: "none" } }}
    >
      {flakes.map((f, i) => {
        const common = {
          position: "absolute",
          top: 0,
          left: `${f.left}%`,
          w: `${f.size}px`,
          opacity: f.opacity,
          willChange: "transform",
          style: { "--drift": `${f.drift}px`, "--spin": `${f.spin}deg` },
          animation: `${fall} ${f.duration}s linear ${f.delay}s infinite`,
        };
        return f.isImage ? (
          <Box key={i} as="img" src={f.src} alt="" draggable={false} h="auto" {...common} />
        ) : (
          <Box
            key={i}
            h={`${f.size}px`}
            borderRadius="full"
            bg="white"
            boxShadow="0 0 6px rgba(112, 144, 176, 0.55)"
            {...common}
          />
        );
      })}
    </Box>
  );
}

export default SnowFall;
