import React from "react";
import { Composition } from "remotion";
import { MotionFlowCanvas } from "./components/MotionFlowCanvas";
import { MotionFlowStoryboard } from "./components/MotionFlowStoryboard";
import { DEFAULT_CITY_SCENE } from "./defaultScene";
import {
  computeStoryboardTotalFrames,
  MotionFlowCompositionProps,
  MotionFlowStoryboardProps,
  StoryboardSpec,
} from "./shared/types";

const DEFAULT_STORYBOARD: StoryboardSpec = {
  fps: DEFAULT_CITY_SCENE.fps,
  size: DEFAULT_CITY_SCENE.size,
  style: "onda",
  palette: DEFAULT_CITY_SCENE.palette,
  shots: [
    {
      id: "shot_1",
      transition: "none",
      transitionFrames: 0,
      scene: DEFAULT_CITY_SCENE,
    },
  ],
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition<any, MotionFlowCompositionProps>
        id="MotionFlowScene"
        component={MotionFlowCanvas}
        durationInFrames={DEFAULT_CITY_SCENE.frames}
        fps={DEFAULT_CITY_SCENE.fps}
        width={DEFAULT_CITY_SCENE.size[0]}
        height={DEFAULT_CITY_SCENE.size[1]}
        defaultProps={{
          scene: DEFAULT_CITY_SCENE,
          showDebugOverlay: false,
        }}
        calculateMetadata={({ props }) => ({
          durationInFrames: Math.max(1, props.scene.frames),
          fps: Math.max(1, props.scene.fps),
          width: Math.max(16, props.scene.size[0]),
          height: Math.max(16, props.scene.size[1]),
        })}
      />
      <Composition<any, MotionFlowCompositionProps>
        id="MotionFlowDebug"
        component={MotionFlowCanvas}
        durationInFrames={DEFAULT_CITY_SCENE.frames}
        fps={DEFAULT_CITY_SCENE.fps}
        width={DEFAULT_CITY_SCENE.size[0]}
        height={DEFAULT_CITY_SCENE.size[1]}
        defaultProps={{
          scene: DEFAULT_CITY_SCENE,
          showDebugOverlay: true,
        }}
        calculateMetadata={({ props }) => ({
          durationInFrames: Math.max(1, props.scene.frames),
          fps: Math.max(1, props.scene.fps),
          width: Math.max(16, props.scene.size[0]),
          height: Math.max(16, props.scene.size[1]),
        })}
      />
      <Composition<any, MotionFlowStoryboardProps>
        id="MotionFlowStoryboard"
        component={MotionFlowStoryboard}
        durationInFrames={computeStoryboardTotalFrames(DEFAULT_STORYBOARD)}
        fps={DEFAULT_STORYBOARD.fps}
        width={DEFAULT_STORYBOARD.size[0]}
        height={DEFAULT_STORYBOARD.size[1]}
        defaultProps={{
          storyboard: DEFAULT_STORYBOARD,
          showDebugOverlay: false,
        }}
        calculateMetadata={({ props }) => ({
          durationInFrames: computeStoryboardTotalFrames(props.storyboard),
          fps: Math.max(1, props.storyboard.fps),
          width: Math.max(16, props.storyboard.size[0]),
          height: Math.max(16, props.storyboard.size[1]),
        })}
      />
      <Composition<any, MotionFlowStoryboardProps>
        id="MotionFlowStoryboardDebug"
        component={MotionFlowStoryboard}
        durationInFrames={computeStoryboardTotalFrames(DEFAULT_STORYBOARD)}
        fps={DEFAULT_STORYBOARD.fps}
        width={DEFAULT_STORYBOARD.size[0]}
        height={DEFAULT_STORYBOARD.size[1]}
        defaultProps={{
          storyboard: DEFAULT_STORYBOARD,
          showDebugOverlay: true,
        }}
        calculateMetadata={({ props }) => ({
          durationInFrames: computeStoryboardTotalFrames(props.storyboard),
          fps: Math.max(1, props.storyboard.fps),
          width: Math.max(16, props.storyboard.size[0]),
          height: Math.max(16, props.storyboard.size[1]),
        })}
      />
    </>
  );
};
