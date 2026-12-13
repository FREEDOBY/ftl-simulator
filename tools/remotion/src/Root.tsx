import React from 'react';
import {Composition} from 'remotion';
import {videos} from './videos';

const FPS = 30;

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {videos.map((v) => (
        <Composition
          key={v.id}
          id={v.id}
          component={v.component}
          durationInFrames={v.durationInFrames}
          fps={FPS}
          width={1920}
          height={1080}
          defaultProps={v.defaultProps}
        />
      ))}
    </>
  );
};
