import { useEffect, useRef, useState } from 'react';
import { ORB_PLAY_MS, isPlayMood, startOrbMoods, type OrbMood } from './orbMoodScheduler';

export type { OrbMood };
export { ORB_PLAY_MS, isPlayMood };

// While `enabled`, the idle orb peeks to its bottom left or plays (a short trip and back) every 5 to 9 seconds. `blocked` (the agent is
// talking) only holds a move back for a moment: it never cancels or restarts the wait, so a live call, where sounds come and go all the
// time, still gets its moves. Not `enabled` puts the orb back in its place and stops the timer.
// `blockTrip` is asked only when the TRIP is about to start (not for a peek): true holds it back, like `blocked` does.
export function useOrbMood(
  enabled: boolean,
  blocked: boolean,
  blockTrip: () => boolean = () => false,
): OrbMood {
  const [mood, setMood] = useState<OrbMood>('rest');
  const blockedRef = useRef(blocked);
  blockedRef.current = blocked;
  const blockTripRef = useRef(blockTrip);
  blockTripRef.current = blockTrip;

  useEffect(() => {
    if (!enabled) {
      setMood('rest');
      return undefined;
    }
    return startOrbMoods(
      setMood,
      (kind) => blockedRef.current || (kind === 'play' && blockTripRef.current()),
    );
  }, [enabled]);

  return enabled ? mood : 'rest';
}

// A getter that says whether the user spoke within the last `quietMs` (or is speaking now). For useOrbMood's `blockTrip`: the orb only goes
// on its trip once the user has been quiet that long.
export function useRecentVoice(speakingNow: boolean, quietMs = 5000): () => boolean {
  const last = useRef(0);
  const now = useRef(speakingNow);
  now.current = speakingNow;
  useEffect(() => {
    if (speakingNow) last.current = Date.now();
  }, [speakingNow]);
  return () => now.current || Date.now() - last.current < quietMs;
}
