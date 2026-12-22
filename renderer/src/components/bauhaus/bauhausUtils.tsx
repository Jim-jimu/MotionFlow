import React from "react";

export const BAUHAUS_ZH_FONT =
  '"PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Helvetica Neue", sans-serif';
export const BAUHAUS_DISPLAY_FONT =
  '"Helvetica Neue", "Clash Display", "PingFang SC", sans-serif';
export const BAUHAUS_COND_FONT =
  '"Helvetica Neue", "Arial Narrow", "Clash Display", "PingFang SC", sans-serif';
export const BAUHAUS_MONO_FONT =
  '"Menlo", "SF Mono", ui-monospace, monospace';

export interface BauhausInks {
  bg: string;
  fg: string;
  paper: string;
  ink: string;
  blue: string;
  red: string;
  yellow: string;
}

export function lim(x: number): number {
  return Math.max(0, Math.min(1, x));
}

export function lerp(x: number, y: number, t: number): number {
  return x + (y - x) * t;
}

export function norm(a: number, b: number, x: number): number {
  if (Math.abs(b - a) < 1e-6) return x >= b ? 1 : 0;
  return lim((x - a) / (b - a));
}

export function ease(a: number, b: number, t: number): number {
  const x = norm(a, b, t);
  return x * x * (3 - 2 * x);
}

export function qEase(a: number, b: number, t: number): number {
  const x = norm(a, b, t);
  return x < 0.5 ? 4 * x * x * x : 1 - 4 * Math.pow(1 - x, 3);
}

export function outCubic(a: number, b: number, t: number): number {
  return 1 - Math.pow(1 - norm(a, b, t), 3);
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return [17, 20, 26];
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return [r, g, b];
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function hasCjk(text: string): boolean {
  for (const ch of text) {
    if ((ch.codePointAt(0) ?? 0) > 0x2e80) return true;
  }
  return false;
}

/**
 * Resolves the 5-ink V11 Bauhaus print system from `scene.palette`,
 * gracefully supporting background switches (#F7F1DF cream, #11141A ink, #FFCC18 yellow, #163FD2 blue).
 */
export function resolveBauhausInks(palette: string[]): BauhausInks {
  const bg = palette[0] ?? "#F7F1DF";
  let paper = "#F7F1DF";
  let ink = "#11141A";
  let blue = "#163FD2";
  let red = "#F3462B";
  let yellow = "#FFCC18";

  let bestLightLum = -1;
  let bestDarkLum = 2;

  for (const c of palette) {
    const lum = relativeLuminance(c);
    const [r, g, b] = parseHexRgb(c);
    if (lum > 0.74 && lum > bestLightLum) {
      paper = c;
      bestLightLum = lum;
    }
    if (lum < 0.06 && lum < bestDarkLum) {
      ink = c;
      bestDarkLum = lum;
    }
    if (b > r + 45 && b > g + 25) {
      blue = c;
    } else if (r > 190 && g < 120 && b < 110) {
      red = c;
    } else if (r > 200 && g > 155 && b < 100) {
      yellow = c;
    }
  }

  const fg = relativeLuminance(bg) > 0.42 ? ink : paper;
  return { bg, fg, paper, ink, blue, red, yellow };
}

export const BauhausMarkSvg: React.FC<{
  x?: number;
  y?: number;
  scale?: number;
  color?: string;
  tricolor?: boolean;
  inks?: BauhausInks;
  gap?: number;
}> = ({
  x = 0,
  y = 0,
  scale = 1,
  color = "#11141A",
  tricolor = false,
  inks,
  gap = 0,
}) => {
  const cols = tricolor && inks ? [inks.blue, inks.red, inks.ink] : [color, color, color];
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {[0, 1, 2].map((i) => (
        <polygon
          key={i}
          transform={`translate(${i * (38 + gap)}, 0)`}
          points="0,80 30,0 62,0 32,80"
          fill={cols[i]}
        />
      ))}
    </g>
  );
};

export const BauhausArrowSvg: React.FC<{
  x?: number;
  y?: number;
  scale?: number;
  color?: string;
  angle?: number;
}> = ({ x = 0, y = 0, scale = 1, color = "#11141A", angle = 0 }) => (
  <g transform={`translate(${x}, ${y}) rotate(${angle}) scale(${scale})`}>
    <polygon
      points="0,-6 61,-6 40,-27 49,-36 85,0 49,36 40,27 61,6 0,6"
      fill={color}
    />
  </g>
);

export const BauhausTileSvg: React.FC<{
  x: number;
  y: number;
  kind: number;
  zoom?: number;
  quarterTurns?: number;
  inks: BauhausInks;
  uid: string;
}> = ({ x, y, kind, zoom = 1, quarterTurns = 0, inks, uid }) => {
  if (zoom <= 0.001) return null;
  const k = ((kind % 8) + 8) % 8;
  const clipId = `bh-tile-${uid}`;
  const semiLeftId = `bh-semi0-${uid}`;
  const semiRightId = `bh-semi1-${uid}`;

  return (
    <g
      transform={`translate(${x + 120}, ${y + 120}) scale(${zoom}) rotate(${quarterTurns * 90}) translate(-120, -120)`}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x={0} y={0} width={240} height={240} />
        </clipPath>
        {k === 5 && (
          <>
            <clipPath id={semiLeftId}>
              <rect x={0} y={0} width={120} height={240} />
            </clipPath>
            <clipPath id={semiRightId}>
              <rect x={120} y={0} width={120} height={240} />
            </clipPath>
          </>
        )}
      </defs>
      <g clipPath={`url(#${clipId})`}>
        {k === 0 && (
          <>
            <rect x={0} y={0} width={240} height={240} fill={inks.blue} />
            <circle cx={240} cy={240} r={240} fill={inks.yellow} />
            <circle cx={240} cy={240} r={120} fill={inks.ink} />
          </>
        )}
        {k === 1 && (
          <>
            <rect x={0} y={0} width={240} height={240} fill={inks.paper} />
            <g transform="translate(120, 120)">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <rect
                  key={i}
                  x={-118}
                  y={-17.7}
                  width={236}
                  height={35.4}
                  fill={inks.red}
                  transform={`rotate(${i * 30})`}
                />
              ))}
            </g>
          </>
        )}
        {k === 2 && (
          <>
            <rect x={0} y={0} width={240} height={240} fill={inks.ink} />
            {[-320, -240, -160, -80, 0, 80, 160, 240].map((j) => (
              <polygon
                key={j}
                points={`${j},240 ${j + 36.8},240 ${j + 276.8},0 ${j + 240},0`}
                fill={inks.yellow}
              />
            ))}
          </>
        )}
        {k === 3 && (
          <>
            <rect x={0} y={0} width={240} height={240} fill={inks.yellow} />
            {[0, 1, 2].map((i) => (
              <polygon
                key={i}
                points={`0,${80 * i} 240,${80 * i} 240,${80 * i + 80}`}
                fill={inks.ink}
              />
            ))}
          </>
        )}
        {k === 4 && (
          <>
            <rect x={0} y={0} width={240} height={240} fill={inks.red} />
            <circle cx={120} cy={120} r={96} fill={inks.paper} />
            <circle cx={120} cy={120} r={50} fill={inks.blue} />
          </>
        )}
        {k === 5 && (
          <>
            <rect x={0} y={0} width={240} height={240} fill={inks.paper} />
            <g clipPath={`url(#${semiLeftId})`}>
              <circle cx={0} cy={120} r={120} fill={inks.blue} />
            </g>
            <g clipPath={`url(#${semiRightId})`}>
              <circle cx={120} cy={120} r={120} fill={inks.blue} />
            </g>
          </>
        )}
        {k === 6 && (
          <>
            <rect x={0} y={0} width={240} height={240} fill={inks.red} />
            <BauhausArrowSvg x={43} y={196} scale={2.42} color={inks.ink} angle={-45} />
          </>
        )}
        {k === 7 && (
          <>
            <rect x={0} y={0} width={240} height={240} fill={inks.ink} />
            {[0, 1, 2, 3, 4, 5].map((i) => {
              const r = 30 + 39 * i;
              return (
                <circle
                  key={i}
                  cx={0}
                  cy={240}
                  r={r}
                  fill="none"
                  stroke={inks.paper}
                  strokeWidth={12}
                />
              );
            })}
          </>
        )}
      </g>
    </g>
  );
};
