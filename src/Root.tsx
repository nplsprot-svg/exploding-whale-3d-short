import React from "react";
import { Composition } from "remotion";
import { WhaleShort, WHALE_FRAMES } from "./Whale";

export const RemotionRoot: React.FC = () => (
  <Composition
    id="WhaleShort"
    component={WhaleShort}
    durationInFrames={WHALE_FRAMES}
    fps={30}
    width={1080}
    height={1920}
  />
);
