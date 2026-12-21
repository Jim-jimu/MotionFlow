import React from "react";
import { Composition } from "remotion";
import { MotionFlowCanvas } from "./components/MotionFlowCanvas";
import { DEFAULT_CITY_SCENE } from "./defaultScene";
import { MotionFlowCompositionProps } from "./shared/types";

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
    </>
  );
};
