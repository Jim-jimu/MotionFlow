import React from "react";
import { BauhausInks, BauhausMarkSvg, lim } from "./bauhausUtils";

const TOWER_HEIGHTS = [
  190, 310, 141, 216, 116, 333, 239, 130, 203, 266, 170, 125, 294, 256, 155,
  340, 176, 234, 276, 135, 196, 245, 315, 243,
];

/**
 * Streamlined V11 Bauhaus bullet train in side elevation (native body 680 x 132 centered at (0, 0)).
 */
export const BauhausTrainGroup: React.FC<{
  x?: number;
  y?: number;
  scale?: number;
  inks: BauhausInks;
  paint?: string;
}> = ({ x = 0, y = 0, scale = 1, inks, paint }) => {
  const hullPaint = paint ?? inks.paper;
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* 3 Twin-wheel bogies */}
      {[-1, 0, 1].map((i) => (
        <g key={i}>
          <rect
            x={i * 205 - 56}
            y={44}
            width={108}
            height={26}
            rx={13}
            fill={inks.ink}
          />
          {[-1, 1].map((j) => (
            <g key={j}>
              <circle cx={i * 205 + j * 30} cy={61} r={12} fill={inks.ink} />
              <circle cx={i * 205 + j * 30} cy={61} r={5} fill={inks.paper} />
            </g>
          ))}
        </g>
      ))}

      {/* Outer ink outline shell */}
      <path
        d="M -340 54 L -340 -45 C -340 -58 -330 -63 -315 -63 L 197 -63 C 236 -63 253 -47 304 0 C 332 23 348 45 335 54 L -340 54 Z"
        fill={inks.ink}
      />
      {/* Inner painted hull */}
      <path
        d="M -335 49 L -335 -45 C -335 -54 -327 -58 -315 -58 L 197 -58 C 236 -58 252 -40 300 4 C 320 20 341 43 332 49 Z"
        fill={hullPaint}
      />

      {/* Vermilion roof & waist livery stripes */}
      <rect x={-335} y={-47} width={529} height={7} fill={inks.red} />
      <rect x={-335} y={25} width={627} height={13} fill={inks.red} />
      <rect x={-335} y={39} width={654} height={5} fill={inks.ink} />

      {/* Aerodynamic cockpit windshield */}
      <path
        d="M 187 -42 L 237 -42 L 290 3 L 248 3 C 218 3 213 -16 187 -42 Z"
        fill={inks.ink}
      />
      <polygon points="210,-39 229,-39 265,-3 249,-3" fill={inks.blue} />

      {/* Panoramic passenger window band + 10 Klein-blue reflective windows */}
      <rect x={-335} y={-31} width={510} height={44} rx={15} fill={inks.ink} />
      <rect x={-335} y={-31} width={20} height={44} fill={inks.ink} />
      {Array.from({ length: 10 }, (_, i) => {
        const a = -324 + 50 * i;
        return (
          <g key={i}>
            <rect x={a} y={-25} width={41} height={32} rx={7} fill={inks.blue} />
            <polygon
              points={`${a + 3},3 ${a + 11},3 ${a + 34},-21 ${a + 26},-21`}
              fill={inks.paper}
            />
          </g>
        );
      })}

      {/* 2 Flush passenger doors */}
      {[-229, 66].map((b) => (
        <g key={b}>
          <rect x={b - 4} y={-51} width={57} height={100} fill={hullPaint} />
          <rect x={b - 1} y={-46} width={50} height={95} fill={inks.ink} />
          <rect x={b + 2} y={-43} width={44} height={92} fill={hullPaint} />
          <rect x={b + 6} y={-31} width={36} height={44} rx={8} fill={inks.ink} />
          <rect x={b + 22} y={-44} width={3} height={93} fill={inks.ink} />
        </g>
      ))}

      {/* Articulated car seams */}
      {[-280, -36].map((b) => (
        <g key={b}>
          <rect x={b} y={-58} width={7} height={108} fill={inks.ink} />
          <rect x={b + 2} y={-58} width={2} height={108} fill={inks.blue} />
        </g>
      ))}

      {/* MotionFlow triple-slash emblem & Bauhaus yellow headlight */}
      <BauhausMarkSvg x={186} y={13} scale={0.26} color={inks.ink} />
      <rect x={291} y={17} width={21} height={8} rx={4} fill={inks.yellow} />
    </g>
  );
};

const BauhausBirdsGroup: React.FC<{
  x: number;
  y: number;
  scale: number;
  t: number;
  color: string;
}> = ({ x, y, scale, t, color }) => (
  <g transform={`translate(${x}, ${y}) scale(${scale})`}>
    {[0, 1, 2].map((i) => {
      const u = i * 42;
      const w = i === 1 ? 22 : 0;
      const d = Math.sin(t * 5 + i) * 5;
      return (
        <path
          key={i}
          d={`M ${u - 15} ${w - 6 - d} L ${u} ${w} L ${u + 15} ${w - 6 - d}`}
          fill="none"
          stroke={color}
          strokeWidth={4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    })}
  </g>
);

const BauhausTowerGroup: React.FC<{
  index: number;
  x: number;
  bottom: number;
  w: number;
  h: number;
  fill: string;
  detailInk: string;
  redInk: string;
  uid: string;
}> = ({ index, x, bottom, w, h, fill, detailInk, redInk, uid }) => {
  if (h <= 1 || x + w < -80 || x > 2000) return null;
  const y = bottom - h;
  const arch = ((index % 7) + 7) % 7;
  const clipId = `bh-tw-${uid}-${index}`;
  const stripeClipId = `bh-tw-st-${uid}-${index}`;

  return (
    <g>
      <defs>
        <clipPath id={clipId}>
          <rect x={x} y={y - 120} width={w} height={h + 120} />
        </clipPath>
        {arch === 2 && (
          <clipPath id={stripeClipId}>
            <rect x={x} y={y} width={w * 0.38} height={h} />
          </clipPath>
        )}
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect x={x} y={y} width={w} height={h} fill={fill} />
        {arch === 0 && (
          <>
            <circle cx={x + w / 2} cy={y} r={w * 0.5} fill={fill} />
            {[1, 2, 3, 4].map((a) => (
              <rect
                key={a}
                x={x + (w * a) / 5 - 3}
                y={y}
                width={6}
                height={h}
                fill={detailInk}
              />
            ))}
          </>
        )}
        {arch === 1 && (
          <>
            <rect x={x + w * 0.32} y={y - 28} width={w * 0.36} height={28} fill={fill} />
            <rect x={x + w * 0.5 - 3} y={y - 80} width={6} height={63} fill={fill} />
            <circle cx={x + w * 0.5} cy={y - 80} r={7} fill={redInk} />
            {Array.from({ length: 12 }, (_, j) =>
              [0, 1, 2].map((a) =>
                (a + j) % 4 !== 0 ? (
                  <rect
                    key={`${j}-${a}`}
                    x={x + w * 0.1 + a * w * 0.295}
                    y={y + 19 + 36 * j}
                    width={w * 0.2}
                    height={20}
                    fill={detailInk}
                  />
                ) : null
              )
            )}
          </>
        )}
        {arch === 2 && (
          <>
            <polygon
              points={`${x},${y} ${x + w},${y - w * 0.46} ${x + w},${y + 1}`}
              fill={fill}
            />
            <g clipPath={`url(#${stripeClipId})`}>
              {Array.from({ length: 24 }, (_, k) => {
                const j = x - h - 22 + k * 22;
                return (
                  <polygon
                    key={k}
                    points={`${j},${y + h} ${j + 10.1},${y + h} ${j + 10.1 + h},${y} ${j + h},${y}`}
                    fill={detailInk}
                  />
                );
              })}
            </g>
          </>
        )}
        {arch === 3 &&
          Array.from({ length: 18 }, (_, j) => (
            <rect
              key={j}
              x={x + 6}
              y={y + 10 + 23 * j}
              width={w - 12}
              height={7}
              fill={detailInk}
            />
          ))}
        {arch === 4 && (
          <>
            <rect x={x + w * 0.1} y={y - 40} width={w * 0.8} height={40} fill={fill} />
            <rect x={x + w * 0.24} y={y - 80} width={w * 0.52} height={41} fill={fill} />
            {[0, 1, 2].map((j) => (
              <rect
                key={j}
                x={x + w * 0.21 + j * w * 0.22}
                y={y - 18}
                width={w * 0.08}
                height={h}
                fill={detailInk}
              />
            ))}
          </>
        )}
        {arch === 5 &&
          Array.from({ length: 5 }, (_, j) =>
            [0, 1].map((a) => {
              const r = w * 0.138;
              const xc = x + w * (0.28 + a * 0.44);
              const yc = y + 30 + j * 74;
              return (
                <g key={`${j}-${a}`}>
                  <circle cx={xc} cy={yc} r={r} fill={detailInk} />
                  <rect x={xc - r} y={yc} width={r * 2} height={38} fill={detailInk} />
                </g>
              );
            })
          )}
        {arch === 6 && (
          <>
            <rect x={x + w * 0.36} y={y - 56} width={w * 0.28} height={56} fill={fill} />
            {Array.from({ length: 16 }, (_, j) => (
              <rect
                key={j}
                x={x + w * 0.52}
                y={y + 12 + j * 23}
                width={w * 0.34}
                height={9}
                fill={detailInk}
              />
            ))}
          </>
        )}
      </g>
    </g>
  );
};

/**
 * Full 3-speed-plane parallax Bauhaus city illustration in 1920x1080 coordinates.
 */
export const BauhausSkylineGroup: React.FC<{
  timeSec: number;
  reveal?: number;
  inks: BauhausInks;
  uid: string;
}> = ({ timeSec, reveal = 1, inks, uid }) => {
  const move = timeSec - 2;
  const rIn = Math.max(0.001, reveal);
  const archScroll = ((timeSec * 232) % 192 + 192) % 192;

  return (
    <g>
      {/* Plane 1: Vermilion sun, drifting ink cloud bars & flapping birds */}
      <circle cx={1515 - move * 15} cy={489} r={202 * rIn} fill={inks.red} />
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const cx = 130 + i * 385 - timeSec * 38;
        return (
          <rect
            key={i}
            x={cx}
            y={348 + (i % 3) * 52}
            width={86 + (i % 2) * 95}
            height={7}
            rx={3.5}
            fill={inks.ink}
          />
        );
      })}
      <BauhausBirdsGroup
        x={325 + move * 32}
        y={345}
        scale={1.12}
        t={timeSec}
        color={inks.ink}
      />
      <BauhausBirdsGroup
        x={1170 + move * 35}
        y={459}
        scale={0.78}
        t={timeSec}
        color={inks.ink}
      />

      {/* Rolling Bauhaus yellow hills */}
      {[-1, 0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <circle
          key={i}
          cx={i * 322 - move * 33}
          cy={772}
          r={(i % 2 === 0 ? 240 : 194) * rIn}
          fill={inks.yellow}
        />
      ))}

      {/* Plane 2: 19 Midground Klein-blue architectural towers + central observation spire */}
      {Array.from({ length: 19 }, (_, j) => {
        const x = -280 + j * 142 - move * 55;
        const h = TOWER_HEIGHTS[j] * lim(1.55 * rIn - (j % 5) * 0.12);
        return (
          <BauhausTowerGroup
            key={`mid-${j}`}
            index={j}
            x={x}
            bottom={811}
            w={144}
            h={h}
            fill={inks.blue}
            detailInk={inks.paper}
            redInk={inks.red}
            uid={`${uid}-m`}
          />
        );
      })}

      {/* Central black observation spire */}
      <g transform={`translate(${492 - move * 55}, 810) scale(1, ${rIn})`}>
        <polygon points="-54,0 -11,-427 11,-427 54,0" fill={inks.ink} />
        <rect x={-4} y={-518} width={8} height={130} fill={inks.ink} />
        <circle cx={0} cy={-516} r={9} fill={inks.red} />
        <rect x={-64} y={-405} width={128} height={42} rx={20} fill={inks.ink} />
        <rect x={-59} y={-390} width={118} height={9} fill={inks.yellow} />
        <rect x={-35} y={-359} width={70} height={12} fill={inks.ink} />
      </g>

      {/* Plane 3: 23 Faster foreground ink & vermilion contrast structures */}
      {Array.from({ length: 23 }, (_, j) => {
        const x = -312 + j * 115 - move * 105;
        if (j % 3 !== 1) {
          const isRed = j % 3 === 2;
          return (
            <BauhausTowerGroup
              key={`fg-${j}`}
              index={j + 4}
              x={x}
              bottom={830}
              w={116}
              h={TOWER_HEIGHTS[22 - j] * 0.45 * rIn}
              fill={isRed ? inks.red : inks.ink}
              detailInk={isRed ? inks.ink : inks.paper}
              redInk={inks.red}
              uid={`${uid}-f`}
            />
          );
        }
        return (
          <g key={`tree-${j}`}>
            <circle cx={x + 52} cy={768} r={47 * rIn} fill={inks.ink} />
            <rect x={x + 48} y={764} width={8} height={80} fill={inks.ink} />
          </g>
        );
      })}

      {/* Elevated railway viaduct & scrolling Bauhaus masonry arches */}
      <rect x={-40} y={826} width={2000} height={260} fill={inks.ink} />
      <rect x={-40} y={836} width={2000} height={13} fill={inks.paper} />
      <rect x={-40} y={858} width={2000} height={11} fill={inks.red} />
      {Array.from({ length: 14 }, (_, idx) => {
        const i = idx - 2;
        const x = i * 192 - archScroll;
        return (
          <g key={i}>
            <circle cx={x} cy={998} r={78} fill={inks.paper} />
            <rect x={x - 78} y={998} width={156} height={86} fill={inks.paper} />
            <circle cx={x} cy={1002} r={61} fill={inks.blue} />
            <rect x={x - 61} y={1002} width={122} height={82} fill={inks.blue} />
            {[0, 1, 2].map((a) => (
              <rect
                key={a}
                x={x - 50 + a * 13}
                y={1006 + a * 20}
                width={72}
                height={5}
                fill={inks.paper}
              />
            ))}
          </g>
        );
      })}
    </g>
  );
};
