// What the idle agent orb is doing. 'rest' = its place. 'peek' = it looks toward its bottom left for a moment. The three 'play-*' moods
// are one trip, in order: 'play-out' (side on, looking right, running away from its place), 'play-turn' (at the far end it turns around
// and shows its back, no face), 'play-back' (side on, looking left toward where it came from, running back). Then 'rest' again, face front.
export type OrbMood = 'rest' | 'peek' | 'play-out' | 'play-turn' | 'play-back';

export const isPlayMood = (m: OrbMood): boolean =>
  m === 'play-out' || m === 'play-turn' || m === 'play-back';

export const ORB_PEEK_MS = 2200;
export const ORB_PLAY_OUT_MS = 2400;
export const ORB_PLAY_TURN_MS = 700;
export const ORB_PLAY_BACK_MS = 1900;
export const ORB_PLAY_MS = ORB_PLAY_OUT_MS + ORB_PLAY_TURN_MS + ORB_PLAY_BACK_MS; // the length of the position animation
export const ORB_MIN_REST_MS = 5000;
export const ORB_MAX_REST_MS = 9000;
export const ORB_RETRY_MS = 1500; // the wait when the moment was not right (the agent is talking): ask again soon, do not start over

interface Scheduler {
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (id: unknown) => void;
  random: () => number;
}

const real: Scheduler = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
  random: Math.random,
};

// The timing of the orb's idle moves, apart from React so it can be tested. Every 5 to 9 seconds it peeks (45%) or goes on its trip (55%),
// then rests again. `isBlocked(kind)` is asked only at the moment a move is about to start: when it says yes (the agent is talking, or, for
// the trip, the user spoke in the last 5 seconds) the move waits 1.5 s and asks again, and the 5 to 9 s wait is NOT restarted. A move that has started always finishes, so the orb is never snapped
// back. Returns a function that stops everything.
export function startOrbMoods(
  onMood: (mood: OrbMood) => void,
  isBlocked: (kind: 'peek' | 'play') => boolean,
  s: Scheduler = real,
): () => void {
  let timer: unknown;
  let stopped = false;

  const after = (ms: number, fn: () => void) => {
    timer = s.setTimeout(() => {
      if (!stopped) fn();
    }, ms);
  };
  const rest = (ms: number) => after(ms, attempt);
  const backToRest = () => {
    onMood('rest');
    rest(ORB_MIN_REST_MS + s.random() * (ORB_MAX_REST_MS - ORB_MIN_REST_MS));
  };
  const attempt = () => {
    const kind: 'peek' | 'play' = s.random() < 0.45 ? 'peek' : 'play';
    if (isBlocked(kind)) {
      rest(ORB_RETRY_MS);
      return;
    }
    if (kind === 'peek') {
      onMood('peek');
      after(ORB_PEEK_MS, backToRest);
      return;
    }
    onMood('play-out');
    after(ORB_PLAY_OUT_MS, () => {
      onMood('play-turn');
      after(ORB_PLAY_TURN_MS, () => {
        onMood('play-back');
        after(ORB_PLAY_BACK_MS, backToRest);
      });
    });
  };

  rest(ORB_MIN_REST_MS + s.random() * (ORB_MAX_REST_MS - ORB_MIN_REST_MS));
  return () => {
    stopped = true;
    s.clearTimeout(timer);
    onMood('rest');
  };
}
