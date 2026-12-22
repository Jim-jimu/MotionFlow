import { useEffect, useState } from "react";
import { continueRender, delayRender, staticFile } from "remotion";
import { loadFont as loadSpaceGrotesk } from "@remotion/google-fonts/SpaceGrotesk";

const spaceGroteskInfo = loadSpaceGrotesk("normal", {
  weights: ["400", "500", "600", "700"],
  subsets: ["latin"],
});

const CLASH_WEIGHTS = ["500", "600", "700"] as const;

let clashLoadedPromise: Promise<void> | null = null;

function ensureClashDisplayLoaded(): Promise<void> {
  if (typeof document === "undefined" || typeof FontFace === "undefined") {
    return Promise.resolve();
  }
  if (!clashLoadedPromise) {
    clashLoadedPromise = Promise.all(
      CLASH_WEIGHTS.map(async (weight) => {
        const url = staticFile(`fonts/ClashDisplay-${weight}.woff2`);
        const face = new FontFace("Clash Display", `url("${url}") format("woff2")`, {
          weight,
          style: "normal",
        });
        const loaded = await face.load();
        document.fonts.add(loaded);
      })
    ).then(() => undefined);
  }
  return clashLoadedPromise;
}

export const ONDA_DISPLAY_STACK =
  '"Clash Display", "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", sans-serif';
export const ONDA_BODY_STACK = `${spaceGroteskInfo.fontFamily}, "Space Grotesk", "PingFang SC", "Hiragino Sans GB", sans-serif`;

export function useOndaFonts(): void {
  const [handle] = useState(() => delayRender("Loading Onda typography (Clash Display + Space Grotesk)"));

  useEffect(() => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        continueRender(handle);
      }
    };
    Promise.all([ensureClashDisplayLoaded(), spaceGroteskInfo.waitUntilDone()])
      .then(finish)
      .catch((err) => {
        console.error("Font load warning:", err);
        finish();
      });
    return () => {
      finish();
    };
  }, [handle]);
}
