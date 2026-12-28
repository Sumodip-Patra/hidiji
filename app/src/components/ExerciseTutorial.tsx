import { Pause, Play } from 'lucide-react';
import { useState } from 'react';

interface ExerciseTutorialProps {
  exerciseId: string;
  exerciseName: string;
}

type MotionVariant =
  | 'plank'
  | 'pushup'
  | 'climber'
  | 'crunch'
  | 'leg_raise'
  | 'bridge'
  | 'bird_dog'
  | 'curl'
  | 'curl_hold'
  | 'squat'
  | 'jacks'
  | 'march';

function getVariant(id: string): MotionVariant {
  switch (id) {
    case 'plank':
    case 'side-plank':
      return 'plank';
    case 'wall-pushup':
      return 'pushup';
    case 'mountain-climber':
      return 'climber';
    case 'crunch':
    case 'bicycle-crunch':
    case 'russian-twist':
    case 'heel-tap':
      return 'crunch';
    case 'reverse-crunch':
    case 'leg-raise':
    case 'dead-bug':
    case 'hollow-hold':
      return 'leg_raise';
    case 'glute-bridge':
      return 'bridge';
    case 'bird-dog':
    case 'superman':
      return 'bird_dog';
    case 'bicep-curl':
    case 'hammer-curl':
    case 'concentration-curl':
    case 'incline-curl':
    case 'band-curl':
      return 'curl';
    case 'isometric-curl-hold':
      return 'curl_hold';
    case 'bodyweight-squat':
      return 'squat';
    case 'jumping-jacks':
      return 'jacks';
    default:
      return 'march';
  }
}

/**
 * Looping 2D outline-art exercise tutorial player.
 * Pure SVG + CSS keyframes so it works offline and in Android WebView with zero external media failures.
 */
export function ExerciseTutorial({ exerciseId, exerciseName }: ExerciseTutorialProps) {
  const [playing, setPlaying] = useState(true);
  const variant = getVariant(exerciseId);
  const pausedClass = playing ? '' : 'tutorial-paused';

  return (
    <div className={`tutorial-frame ${pausedClass}`}>
      <div className="tutorial-topbar">
        <span className="tutorial-pill">2D Tutorial</span>
        <button
          type="button"
          className="tutorial-toggle"
          aria-label={playing ? 'Pause tutorial' : 'Play tutorial'}
          onClick={() => setPlaying((p) => !p)}
        >
          {playing ? <Pause size={14} /> : <Play size={14} />}
          {playing ? 'Pause' : 'Play'}
        </button>
      </div>

      <svg
        viewBox="0 0 260 120"
        width="100%"
        style={{ maxHeight: 130, display: 'block' }}
        role="img"
        aria-label={`2D outline tutorial for ${exerciseName}`}
      >
        {/* Floor / Mat */}
        <line x1="20" y1="104" x2="240" y2="104" stroke="#EDE2CF" strokeWidth="4" strokeLinecap="round" />

        {variant === 'plank' && (
          <g className="anim-breathe" stroke="#2B2440" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <circle cx="178" cy="64" r="10" fill="#FFF8EC" />
            <line x1="168" y1="68" x2="96" y2="74" />
            <line x1="96" y1="74" x2="54" y2="100" />
            <polyline points="154,70 156,92 170,100" />
            <line x1="166" y1="48" x2="178" y2="48" stroke="#12B5A5" strokeWidth="3" />
          </g>
        )}

        {variant === 'pushup' && (
          <g className="anim-pushup" stroke="#2B2440" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <circle cx="180" cy="60" r="10" fill="#FFF8EC" />
            <line x1="170" y1="64" x2="92" y2="82" />
            <line x1="92" y1="82" x2="54" y2="100" />
            <polyline points="156,68 164,86 164,100" />
          </g>
        )}

        {variant === 'climber' && (
          <g stroke="#2B2440" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <circle cx="182" cy="54" r="10" fill="#FFF8EC" />
            <line x1="172" y1="58" x2="102" y2="74" />
            <line x1="164" y1="60" x2="164" y2="100" />
            <g className="anim-leg-drive">
              <polyline points="102,74 128,84 114,98" stroke="#FF6B5E" />
            </g>
            <line x1="102" y1="74" x2="56" y2="100" />
          </g>
        )}

        {variant === 'crunch' && (
          <g stroke="#2B2440" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none">
            {/* Bent knees */}
            <polyline points="134,98 164,70 186,98" />
            {/* Curling upper body */}
            <g className="anim-crunch">
              <line x1="134" y1="98" x2="84" y2="86" />
              <circle cx="72" cy="82" r="10" fill="#FFF8EC" />
              <polyline points="92,86 78,72 68,74" />
            </g>
            <path d="M74 62 Q88 54 98 62" stroke="#12B5A5" strokeWidth="2.5" />
          </g>
        )}

        {variant === 'leg_raise' && (
          <g stroke="#2B2440" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <circle cx="72" cy="88" r="10" fill="#FFF8EC" />
            <line x1="82" y1="92" x2="132" y2="96" />
            <g className="anim-leg-lift">
              <line x1="132" y1="96" x2="188" y2="62" stroke="#FF6B5E" />
            </g>
            <path d="M188 86 L188 56" stroke="#12B5A5" strokeWidth="2.5" strokeDasharray="3 3" />
          </g>
        )}

        {variant === 'bridge' && (
          <g stroke="#2B2440" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <circle cx="70" cy="88" r="10" fill="#FFF8EC" />
            <g className="anim-bridge">
              <line x1="80" y1="92" x2="134" y2="76" />
              <polyline points="134,76 164,72 178,100" />
            </g>
            <path d="M134 62 L134 48" stroke="#12B5A5" strokeWidth="2.5" />
          </g>
        )}

        {variant === 'bird_dog' && (
          <g stroke="#2B2440" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <circle cx="164" cy="58" r="10" fill="#FFF8EC" />
            <line x1="154" y1="66" x2="100" y2="70" />
            <line x1="146" y1="66" x2="146" y2="100" />
            <polyline points="100,70 100,100 84,100" />
            <g className="anim-reach">
              <line x1="154" y1="64" x2="202" y2="54" stroke="#FF6B5E" />
              <line x1="100" y1="70" x2="54" y2="62" stroke="#12B5A5" />
            </g>
          </g>
        )}

        {(variant === 'curl' || variant === 'curl_hold') && (
          <g stroke="#2B2440" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <circle cx="130" cy="24" r="10" fill="#FFF8EC" />
            <line x1="130" y1="34" x2="130" y2="68" />
            <line x1="130" y1="68" x2="118" y2="100" />
            <line x1="130" y1="68" x2="142" y2="100" />
            {/* Upper arm pinned */}
            <line x1="130" y1="42" x2="140" y2="58" />
            {/* Forearm + dumbbell */}
            <g className={variant === 'curl' ? 'anim-curl' : undefined}>
              <line x1="140" y1="58" x2="164" y2="46" stroke="#FF6B5E" />
              <circle cx="168" cy="44" r="5" fill="#FFC93C" stroke="#2B2440" strokeWidth="2.5" />
            </g>
          </g>
        )}

        {variant === 'squat' && (
          <g className="anim-squat" stroke="#2B2440" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <circle cx="130" cy="24" r="10" fill="#FFF8EC" />
            <line x1="130" y1="34" x2="122" y2="64" />
            <line x1="126" y1="42" x2="152" y2="44" stroke="#12B5A5" />
            <polyline points="122,64 142,80 128,100" />
          </g>
        )}

        {variant === 'jacks' && (
          <g stroke="#2B2440" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <circle cx="130" cy="24" r="10" fill="#FFF8EC" />
            <line x1="130" y1="34" x2="130" y2="68" />
            <g className="anim-arms-wave">
              <polyline points="98,28 130,44 162,28" stroke="#FF6B5E" />
            </g>
            <g className="anim-legs-wide">
              <line x1="130" y1="68" x2="112" y2="100" />
              <line x1="130" y1="68" x2="148" y2="100" />
            </g>
          </g>
        )}

        {variant === 'march' && (
          <g stroke="#2B2440" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <circle cx="130" cy="24" r="10" fill="#FFF8EC" />
            <line x1="130" y1="34" x2="130" y2="68" />
            <polyline points="108,52 130,44 152,52" />
            <line x1="130" y1="68" x2="120" y2="100" />
            <g className="anim-knee-march">
              <polyline points="130,68 148,74 146,94" stroke="#FF6B5E" />
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}
