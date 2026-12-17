import React, { useEffect, useState } from 'react';

// The agent's face in the test call: a glass ball that floats and blinks. After a while with nothing happening
// (nobody speaking), the face slides to look at the top left once, holds, and comes back.
const IDLE_BEFORE_LOOK_MS = 7000;
const LOOK_MS = 9000 * 0.5; // the glance part of the 9 s keyframe loop, played once

interface PixelOrbAgentProps {
  // true while the caller or the agent is speaking: resets the idle time and keeps the eyes forward
  active: boolean;
  // true while the agent talks: the screen glows brighter
  speaking?: boolean;
  // true while someone is talking and their boxes are showing to the orb's right: it looks toward them (top right)
  gazeRight?: boolean;
  // the same, but toward the bottom right (the chat widget: the orb sits at the top left of its panel)
  gazeBottomRight?: boolean;
  // look toward the bottom left (the small orb on the canvas peeks down at its node)
  gazeBottomLeft?: boolean;
  // turn the whole face to a side view looking to the right (the face narrows and sits at the ball's right edge, the eyes come together)
  sideRight?: boolean;
  // the same, looking to the left
  sideLeft?: boolean;
  // seen from behind: no face, no eyes
  back?: boolean;
  // hit: the eyes become X X and the body bends a little toward the bottom right (the parent turns it off again after a moment)
  hurt?: boolean;
  // angry: the eyes lean in toward the middle and glow red
  mad?: boolean;
  size?: number;
}

const CSS = `
.po-stage { position: relative; }
.po-agent { position: relative; width: 280px; height: 280px; animation: po-bob 4.6s ease-in-out infinite; transform-origin: center; }
.po-shadow {
  position: absolute; left: 50%; bottom: 30px; width: 250px; height: 40px; margin-left: -125px;
  border-radius: 50%; filter: blur(16px); animation: po-shade 4.6s ease-in-out infinite;
  background: radial-gradient(closest-side, rgba(90,120,255,.6), rgba(120,90,255,.2) 60%, transparent);
}
@keyframes po-bob   { 0%,100% { transform: translateY(10px) rotate(-2deg); } 50% { transform: translateY(-18px) rotate(2deg); } }
@keyframes po-shade { 0%,100% { transform: scale(1); opacity: .9; } 50% { transform: scale(.72); opacity: .5; } }

.po-sphere {
  position: absolute; inset: 0; border-radius: 50%; overflow: hidden;
  background: radial-gradient(circle at 50% 50%, #02030a 52%, #0d1536 82%, #2a2a6a 100%);
  box-shadow: inset 0 0 0 1.5px rgba(120,150,255,.38), inset 0 0 44px rgba(110,100,255,.4), 0 0 70px rgba(90,110,255,.24);
}
.po-rim {
  position: absolute; inset: 0; border-radius: 50%; z-index: 4; pointer-events: none;
  background: radial-gradient(circle at 30% 14%, rgba(150,180,255,.28), transparent 26%);
}
.po-face { position: absolute; inset: 0; z-index: 2; }
.po-face.po-looking { animation: po-look ${LOOK_MS}ms 1; }
.po-face { transition: transform .45s cubic-bezier(.55,0,.25,1), opacity .3s ease; }
.po-face.po-side-left { transform: translate(-70px, 0) scale(.42, .96); }
.po-face.po-side-left .po-eyes { gap: 40px; }
.po-face.po-back { opacity: 0; transform: scale(.3, .96); }
.po-hit { transition: transform .16s ease-out; transform-origin: 50% 85%; }
.po-hit.po-hurt { transform: translate(18px, 16px) rotate(13deg); }
.po-eyes.po-hurt i {
  position: relative; width: 26px; height: 26px; background: transparent; box-shadow: none; animation: none; margin-top: 8px;
}
.po-eyes.po-hurt i::before, .po-eyes.po-hurt i::after {
  content: ''; position: absolute; left: 50%; top: 50%; width: 30px; height: 6px; border-radius: 4px; background: #fff;
  box-shadow: 0 0 12px 3px rgba(255,255,255,.7); transform: translate(-50%, -50%) rotate(45deg);
}
.po-eyes.po-hurt i::after { transform: translate(-50%, -50%) rotate(-45deg); }
.po-eyes.po-mad i { height: 32px; background: #ffe3e3; box-shadow: 0 0 16px 4px rgba(255,80,80,.8); animation: none; transition: transform .2s ease; }
.po-eyes.po-mad i:first-child { transform: rotate(24deg); }
.po-eyes.po-mad i:last-child { transform: rotate(-24deg); }
.po-face.po-gaze-right { transform: translate(38px, -34px) scale(.92, .95) rotate(5deg); }
.po-face.po-gaze-br { transform: translate(38px, 30px) scale(.92, .95) rotate(-5deg); }
.po-face.po-gaze-bl { transform: translate(-38px, 30px) scale(.92, .95) rotate(5deg); }
.po-face.po-side-right { transform: translate(70px, 0) scale(.42, .96); }
.po-face.po-side-right .po-eyes { gap: 40px; }
.po-eyes { transition: transform .45s cubic-bezier(.55,0,.25,1); }
.po-eyes.po-gaze-bl { transform: translate(-12px, 10px); }
.po-eyes.po-gaze-br { transform: translate(12px, 10px); }
.po-eyes.po-gaze-right { transform: translate(12px, -10px); }
.po-screen, .po-grid {
  position: absolute; left: 17%; right: 17%; top: 33%; height: 34%; border-radius: 44px;
  -webkit-mask-image: radial-gradient(ellipse at center, #000 52%, transparent 100%);
          mask-image: radial-gradient(ellipse at center, #000 52%, transparent 100%);
}
.po-screen { background: linear-gradient(115deg, #6a5cff 0%, #43c2ff 45%, #67e6e0 70%, #b78bff 100%); animation: po-glow 3.6s ease-in-out infinite; }
.po-speaking .po-screen { animation: po-talk .5s ease-in-out infinite; }
.po-grid { z-index: 1; background: radial-gradient(circle, rgba(0,0,0,0) 0 38%, rgba(0,0,6,.62) 46%) 0 0 / 5px 5px; }

.po-eyes { position: absolute; left: 0; right: 0; top: 38%; z-index: 3; display: flex; justify-content: center; gap: 38px; }
.po-eyes.po-looking { animation: po-look-eyes ${LOOK_MS}ms 1; }
.po-eyes i {
  display: block; width: 10px; height: 42px; border-radius: 6px; background: #fff;
  box-shadow: 0 0 16px 4px rgba(255,255,255,.75); animation: po-blink 5.5s infinite;
}
.po-eyes i:last-child { animation-delay: .04s; }

@keyframes po-glow  { 0%,100% { filter: saturate(1.15) brightness(1); } 50% { filter: saturate(1.3) brightness(1.18); } }
@keyframes po-talk  { 0%,100% { filter: saturate(1.3) brightness(1.15); } 50% { filter: saturate(1.45) brightness(1.45); } }
@keyframes po-blink { 0%, 90%, 100% { transform: scaleY(1); } 94% { transform: scaleY(.08); } }

/* glances to the top left, holds, comes back (played once) */
@keyframes po-look {
  0%        { transform: translate(0, 0) scale(1) rotate(0); animation-timing-function: cubic-bezier(.55, 0, .25, 1); }
  18%, 70%  { transform: translate(-38px, -34px) scale(.92, .95) rotate(-5deg); animation-timing-function: cubic-bezier(.55, 0, .25, 1); }
  100%      { transform: translate(0, 0) scale(1) rotate(0); }
}
@keyframes po-look-eyes {
  0%        { transform: translate(0, 0); animation-timing-function: cubic-bezier(.55, 0, .25, 1); }
  18%, 70%  { transform: translate(-12px, -10px); animation-timing-function: cubic-bezier(.55, 0, .25, 1); }
  100%      { transform: translate(0, 0); }
}
@media (prefers-reduced-motion: reduce) {
  .po-agent, .po-shadow, .po-face, .po-eyes, .po-eyes i, .po-screen { animation: none !important; }
}
`;

const PixelOrbAgent: React.FC<PixelOrbAgentProps> = ({
  active,
  speaking = false,
  gazeRight = false,
  gazeBottomRight = false,
  gazeBottomLeft = false,
  sideRight = false,
  sideLeft = false,
  back = false,
  hurt = false,
  mad = false,
  size = 200,
}) => {
  const [looking, setLooking] = useState(false);

  useEffect(() => {
    if (
      active ||
      gazeRight ||
      gazeBottomRight ||
      gazeBottomLeft ||
      sideRight ||
      sideLeft ||
      back ||
      hurt ||
      mad
    ) {
      setLooking(false);
      return undefined;
    }
    // nothing happening: after a while look to the top left once, then wait again
    let lookTimer: ReturnType<typeof setTimeout>;
    const wait = setTimeout(function glance() {
      setLooking(true);
      lookTimer = setTimeout(() => {
        setLooking(false);
        lookTimer = setTimeout(glance, IDLE_BEFORE_LOOK_MS);
      }, LOOK_MS + 100);
    }, IDLE_BEFORE_LOOK_MS);
    return () => {
      clearTimeout(wait);
      clearTimeout(lookTimer);
    };
  }, [active, gazeRight, gazeBottomRight, gazeBottomLeft, sideRight, sideLeft, back, hurt, mad]);

  const scale = size / 280;
  return (
    <div className="po-stage" style={{ width: size, height: size }}>
      <style>{CSS}</style>
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width: 280,
          height: 280,
          transform: `translate(-50%, -50%) scale(${scale})`,
          transformOrigin: 'center',
        }}
      >
        <div className={`po-hit${hurt ? ' po-hurt' : ''}`}>
          <div className={`po-agent${speaking ? ' po-speaking' : ''}`}>
            <div className="po-shadow" />
            <div className="po-sphere" />
            <div
              className={`po-face${looking ? ' po-looking' : ''}${gazeRight ? ' po-gaze-right' : ''}${gazeBottomRight ? ' po-gaze-br' : ''}${gazeBottomLeft ? ' po-gaze-bl' : ''}${sideRight ? ' po-side-right' : ''}${sideLeft ? ' po-side-left' : ''}${back ? ' po-back' : ''}`}
            >
              <div className="po-screen" />
              <div className="po-grid" />
              <div
                className={`po-eyes${hurt ? ' po-hurt' : ''}${mad && !hurt ? ' po-mad' : ''}${looking ? ' po-looking' : ''}${gazeRight ? ' po-gaze-right' : ''}${gazeBottomRight ? ' po-gaze-br' : ''}${gazeBottomLeft ? ' po-gaze-bl' : ''}`}
              >
                <i />
                <i />
              </div>
            </div>
            <div className="po-rim" />
          </div>
        </div>
      </div>
    </div>
  );
};

export default PixelOrbAgent;
