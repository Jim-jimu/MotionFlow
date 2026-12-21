import { SceneSpec } from "./shared/types";

export const DEFAULT_CITY_SCENE: SceneSpec = {
  fps: 30,
  frames: 180,
  size: [1920, 1080],
  safe: 0.05,
  palette: ["#081F47", "#408AEF", "#B6F7FF", "#FFFFFF"],
  slots: {
    t1: "MOVE WITH THE CITY",
  },
  layers: [
    {
      id: "city",
      kind: "skyline",
      show: [0, 180],
      fade: [0, 18],
      color: 1,
    },
    {
      id: "title",
      kind: "text",
      slot: "t1",
      show: [18, 180],
      fade: [18, 42],
      center: [0.5, 0.25],
      fontPx: 86,
      color: 3,
    },
    {
      id: "train",
      kind: "train",
      show: [42, 180],
      path: [
        [-0.18, 0.75],
        [1.18, 0.75],
      ],
      allowEdge: true,
      color: 2,
    },
  ],
  checks: {
    minReadableFrames: 60,
    noOverlap: [["title", "train"]],
  },
};
