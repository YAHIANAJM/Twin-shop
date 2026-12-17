import PixelOrbAgent from './orb/PixelOrbAgent'
import { useOrbMood } from './orb/useOrbMood'

// The assistant's face: the glass orb (from the Tybot studio call). It follows what the assistant is doing:
// idle: bobs and now and then peeks down-left, listening: eyes front and steady, thinking: looks up-right, talking: the screen glows brighter.
// `facing` turns it side-on while it flies somewhere (left = toward the sidebar).
export type Mood = 'idle' | 'listening' | 'thinking' | 'talking'

export default function Orb({ mood = 'idle', size = 160, facing, className }: { mood?: Mood; size?: number; facing?: 'left' | 'right'; className?: string }) {
  // The idle "trip" (running away and back) needs extra page animation: only the peek is used, so trips are always held back.
  const idle = useOrbMood(mood === 'idle' && !facing, false, () => true)
  return (
    <div className={className} style={{ width: size, height: size }} role="img" aria-label="Twin Assistant">
      <PixelOrbAgent
        size={size}
        active={mood !== 'idle' || !!facing}
        speaking={mood === 'talking'}
        gazeRight={mood === 'thinking' && !facing}
        gazeBottomLeft={mood === 'idle' && !facing && idle === 'peek'}
        sideLeft={facing === 'left'}
        sideRight={facing === 'right'}
      />
    </div>
  )
}
