import { Pause, Play } from 'lucide-react';
import { useState } from 'react';

interface ExerciseTutorialProps {
  exerciseId: string;
  exerciseName: string;
}

type CharacterGender = 'girl' | 'boy';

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

function CharacterHead({
  cx,
  cy,
  gender,
}: {
  cx: number;
  cy: number;
  gender: CharacterGender;
}) {
  return (
    <g transform={`translate(${cx}, ${cy})`}>
      {/* Back ponytail for girl */}
      {gender === 'girl' && (
        <g>
          <path
            d="M-8 -4 Q-22 -14 -24 2 Q-18 8 -10 2 Z"
            fill="url(#hair3d)"
          />
          <circle cx="-11" cy="-3" r="3.5" fill="url(#yellow3d)" />
        </g>
      )}
      {/* 3D Head sphere */}
      <circle cx="0" cy="0" r="12" fill="url(#skin3d)" />
      {/* Hair cap */}
      {gender === 'girl' ? (
        <path
          d="M-12 -2 C-12 -13 12 -13 12 -2 C7 -6 -7 -6 -12 -2 Z"
          fill="url(#hair3d)"
        />
      ) : (
        <path
          d="M-12 -1 C-13 -12 -3 -16 4 -13 C10 -15 13 -8 12 -1 C7 -5 -6 -5 -12 -1 Z"
          fill="url(#hair3d)"
        />
      )}
      {/* Teal Hidiji headband */}
      <path d="M-11 -4 Q0 -8 11 -4 L10 -1 Q0 -4 -10 -1 Z" fill="url(#teal3d)" />
      {/* Eyes + rosy cheeks */}
      <circle cx="-4" cy="1" r="1.6" fill="#2B2440" />
      <circle cx="4" cy="1" r="1.6" fill="#2B2440" />
      <ellipse cx="-6.5" cy="4" rx="2.3" ry="1.3" fill="#FF6B5E" opacity="0.45" />
      <ellipse cx="6.5" cy="4" rx="2.3" ry="1.3" fill="#FF6B5E" opacity="0.45" />
      <path d="M-3 5 Q0 8 3 5" stroke="#2B2440" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </g>
  );
}

/**
 * 3D-shaded clay/toy style Boy or Girl character performing each exercise,
 * matching Hidiji's coral/teal/yellow/cream palette with zero external media dependencies.
 */
export function ExerciseTutorial({ exerciseId, exerciseName }: ExerciseTutorialProps) {
  const [playing, setPlaying] = useState(true);
  const [gender, setGender] = useState<CharacterGender>('girl');
  const variant = getVariant(exerciseId);

  return (
    <div className={`tutorial-frame ${playing ? '' : 'tutorial-paused'}`}>
      <div className="tutorial-topbar">
        <div className="row" style={{ gap: 4 }}>
          <button
            type="button"
            className={`tutorial-chip ${gender === 'girl' ? 'active' : ''}`}
            onClick={() => setGender('girl')}
          >
            Girl
          </button>
          <button
            type="button"
            className={`tutorial-chip ${gender === 'boy' ? 'active' : ''}`}
            onClick={() => setGender('boy')}
          >
            Boy
          </button>
        </div>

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
        viewBox="0 0 260 132"
        width="100%"
        style={{ maxHeight: 148, display: 'block' }}
        role="img"
        aria-label={`3D ${gender} character tutorial for ${exerciseName}`}
      >
        <defs>
          <linearGradient id="stageBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFF8EC" />
            <stop offset="100%" stopColor="#FFEED6" />
          </linearGradient>
          <radialGradient id="skin3d" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FFD8B8" />
            <stop offset="65%" stopColor="#F5B88E" />
            <stop offset="100%" stopColor="#D68C63" />
          </radialGradient>
          <linearGradient id="coral3d" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FF9186" />
            <stop offset="55%" stopColor="#FF6B5E" />
            <stop offset="100%" stopColor="#C94136" />
          </linearGradient>
          <linearGradient id="teal3d" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3DE0CF" />
            <stop offset="60%" stopColor="#12B5A5" />
            <stop offset="100%" stopColor="#09796E" />
          </linearGradient>
          <radialGradient id="yellow3d" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FFE484" />
            <stop offset="65%" stopColor="#FFC93C" />
            <stop offset="100%" stopColor="#D49500" />
          </radialGradient>
          <radialGradient id="hair3d" cx="35%" cy="25%" r="75%">
            <stop offset="0%" stopColor="#4F4470" />
            <stop offset="100%" stopColor="#231D36" />
          </radialGradient>
          <filter id="drop3d" x="-15%" y="-15%" width="130%" height="135%">
            <feDropShadow dx="0" dy="3" stdDeviation="2.2" floodColor="#2B2440" floodOpacity="0.18" />
          </filter>
        </defs>

        {/* Studio backdrop + 3D floor mat */}
        <rect x="4" y="4" width="252" height="124" rx="14" fill="url(#stageBg)" />
        <ellipse cx="130" cy="112" rx="92" ry="10" fill="#12B5A5" opacity="0.22" />
        <ellipse cx="130" cy="110" rx="76" ry="6" fill="#2B2440" opacity="0.1" />

        {variant === 'plank' && (
          <g className="anim-breathe" filter="url(#drop3d)">
            {/* Back leg & shoe */}
            <path d="M56 105 L96 76" stroke="url(#skin3d)" strokeWidth="10" strokeLinecap="round" />
            <ellipse cx="52" cy="106" rx="7" ry="4" fill="url(#yellow3d)" />
            {/* Shorts */}
            <rect x="88" y="69" width="26" height="14" rx="7" fill="url(#teal3d)" transform="rotate(-6 101 76)" />
            {/* Torso */}
            <rect x="110" y="63" width="44" height="17" rx="8.5" fill="url(#coral3d)" transform="rotate(-6 132 71)" />
            {/* Supporting forearm */}
            <polyline points="150,74 152,98 168,104" fill="none" stroke="url(#skin3d)" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
            <CharacterHead cx={170} cy={62} gender={gender} />
          </g>
        )}

        {variant === 'pushup' && (
          <g className="anim-pushup" filter="url(#drop3d)">
            <path d="M54 104 L94 82" stroke="url(#skin3d)" strokeWidth="10" strokeLinecap="round" />
            <ellipse cx="50" cy="105" rx="7" ry="4" fill="url(#yellow3d)" />
            <rect x="88" y="72" width="26" height="14" rx="7" fill="url(#teal3d)" transform="rotate(-14 101 79)" />
            <rect x="110" y="62" width="46" height="17" rx="8.5" fill="url(#coral3d)" transform="rotate(-14 133 70)" />
            <polyline points="154,68 162,88 162,106" fill="none" stroke="url(#skin3d)" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
            <CharacterHead cx={172} cy={56} gender={gender} />
          </g>
        )}

        {variant === 'climber' && (
          <g filter="url(#drop3d)">
            <path d="M56 105 L100 76" stroke="url(#skin3d)" strokeWidth="10" strokeLinecap="round" />
            <ellipse cx="52" cy="106" rx="7" ry="4" fill="url(#yellow3d)" />
            <g className="anim-leg-drive">
              <polyline points="100,76 128,86 116,101" fill="none" stroke="url(#skin3d)" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
              <ellipse cx="114" cy="103" rx="7" ry="4" fill="url(#yellow3d)" />
            </g>
            <rect x="94" y="68" width="26" height="14" rx="7" fill="url(#teal3d)" transform="rotate(-14 107 75)" />
            <rect x="116" y="58" width="44" height="17" rx="8.5" fill="url(#coral3d)" transform="rotate(-14 138 66)" />
            <line x1="158" y1="64" x2="160" y2="106" stroke="url(#skin3d)" strokeWidth="9" strokeLinecap="round" />
            <CharacterHead cx={174} cy={52} gender={gender} />
          </g>
        )}

        {variant === 'crunch' && (
          <g filter="url(#drop3d)">
            <polyline points="134,100 162,74 184,103" fill="none" stroke="url(#skin3d)" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
            <ellipse cx="188" cy="105" rx="7" ry="4" fill="url(#yellow3d)" />
            <rect x="120" y="90" width="26" height="14" rx="7" fill="url(#teal3d)" />
            <g className="anim-crunch">
              <rect x="82" y="84" width="42" height="17" rx="8.5" fill="url(#coral3d)" transform="rotate(12 103 92)" />
              <polyline points="90,88 76,74 68,78" fill="none" stroke="url(#skin3d)" strokeWidth="8" strokeLinecap="round" />
              <CharacterHead cx={68} cy={82} gender={gender} />
            </g>
          </g>
        )}

        {variant === 'leg_raise' && (
          <g filter="url(#drop3d)">
            <rect x="84" y="90" width="42" height="16" rx="8" fill="url(#coral3d)" />
            <rect x="120" y="91" width="24" height="14" rx="7" fill="url(#teal3d)" />
            <g className="anim-leg-lift">
              <line x1="138" y1="98" x2="192" y2="66" stroke="url(#skin3d)" strokeWidth="10" strokeLinecap="round" />
              <ellipse cx="195" cy="64" rx="7" ry="4" fill="url(#yellow3d)" />
            </g>
            <CharacterHead cx={70} cy={92} gender={gender} />
          </g>
        )}

        {variant === 'bridge' && (
          <g filter="url(#drop3d)">
            <CharacterHead cx={66} cy={92} gender={gender} />
            <g className="anim-bridge">
              <rect x="78" y="82" width="42" height="16" rx="8" fill="url(#coral3d)" transform="rotate(-14 99 90)" />
              <rect x="116" y="73" width="26" height="14" rx="7" fill="url(#teal3d)" transform="rotate(-10 129 80)" />
              <polyline points="138,78 164,74 176,104" fill="none" stroke="url(#skin3d)" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
              <ellipse cx="179" cy="105" rx="7" ry="4" fill="url(#yellow3d)" />
            </g>
          </g>
        )}

        {variant === 'bird_dog' && (
          <g filter="url(#drop3d)">
            <line x1="148" y1="70" x2="148" y2="105" stroke="url(#skin3d)" strokeWidth="9" strokeLinecap="round" />
            <polyline points="100,72 100,104 86,104" fill="none" stroke="url(#skin3d)" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
            <g className="anim-reach">
              <line x1="154" y1="68" x2="202" y2="58" stroke="url(#skin3d)" strokeWidth="8.5" strokeLinecap="round" />
              <line x1="98" y1="72" x2="52" y2="62" stroke="url(#skin3d)" strokeWidth="10" strokeLinecap="round" />
              <ellipse cx="49" cy="61" rx="7" ry="4" fill="url(#yellow3d)" />
            </g>
            <rect x="92" y="64" width="26" height="15" rx="7.5" fill="url(#teal3d)" />
            <rect x="114" y="61" width="42" height="17" rx="8.5" fill="url(#coral3d)" />
            <CharacterHead cx={166} cy={56} gender={gender} />
          </g>
        )}

        {(variant === 'curl' || variant === 'curl_hold') && (
          <g filter="url(#drop3d)">
            {/* Legs & shoes */}
            <line x1="122" y1="76" x2="116" y2="106" stroke="url(#skin3d)" strokeWidth="10" strokeLinecap="round" />
            <line x1="138" y1="76" x2="144" y2="106" stroke="url(#skin3d)" strokeWidth="10" strokeLinecap="round" />
            <ellipse cx="115" cy="108" rx="8" ry="4" fill="url(#yellow3d)" />
            <ellipse cx="145" cy="108" rx="8" ry="4" fill="url(#yellow3d)" />
            {/* Shorts & torso */}
            <rect x="116" y="64" width="28" height="16" rx="7" fill="url(#teal3d)" />
            <rect x="115" y="38" width="30" height="30" rx="11" fill="url(#coral3d)" />
            {/* Upper arm */}
            <line x1="142" y1="44" x2="148" y2="60" stroke="url(#skin3d)" strokeWidth="9" strokeLinecap="round" />
            {/* Animated curling forearm + 3D dumbbell */}
            <g className={variant === 'curl' ? 'anim-curl' : undefined}>
              <line x1="148" y1="60" x2="170" y2="48" stroke="url(#skin3d)" strokeWidth="8.5" strokeLinecap="round" />
              <circle cx="174" cy="46" r="6" fill="url(#yellow3d)" />
            </g>
            <CharacterHead cx={130} cy={24} gender={gender} />
          </g>
        )}

        {variant === 'squat' && (
          <g className="anim-squat" filter="url(#drop3d)">
            <polyline points="124,72 146,84 130,106" fill="none" stroke="url(#skin3d)" strokeWidth="10.5" strokeLinecap="round" strokeLinejoin="round" />
            <ellipse cx="132" cy="108" rx="8" ry="4" fill="url(#yellow3d)" />
            <rect x="112" y="62" width="26" height="16" rx="7" fill="url(#teal3d)" />
            <rect x="115" y="36" width="26" height="30" rx="10" fill="url(#coral3d)" transform="rotate(8 128 51)" />
            <line x1="132" y1="44" x2="162" y2="46" stroke="url(#skin3d)" strokeWidth="8.5" strokeLinecap="round" />
            <CharacterHead cx={132} cy={22} gender={gender} />
          </g>
        )}

        {variant === 'jacks' && (
          <g filter="url(#drop3d)">
            <g className="anim-legs-wide">
              <line x1="124" y1="74" x2="108" y2="106" stroke="url(#skin3d)" strokeWidth="10" strokeLinecap="round" />
              <line x1="136" y1="74" x2="152" y2="106" stroke="url(#skin3d)" strokeWidth="10" strokeLinecap="round" />
              <ellipse cx="107" cy="108" rx="8" ry="4" fill="url(#yellow3d)" />
              <ellipse cx="153" cy="108" rx="8" ry="4" fill="url(#yellow3d)" />
            </g>
            <g className="anim-arms-wave">
              <polyline points="94,28 118,46 142,46 166,28" fill="none" stroke="url(#skin3d)" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" />
            </g>
            <rect x="116" y="64" width="28" height="16" rx="7" fill="url(#teal3d)" />
            <rect x="115" y="38" width="30" height="30" rx="11" fill="url(#coral3d)" />
            <CharacterHead cx={130} cy={24} gender={gender} />
          </g>
        )}

        {variant === 'march' && (
          <g filter="url(#drop3d)">
            <line x1="122" y1="74" x2="118" y2="106" stroke="url(#skin3d)" strokeWidth="10" strokeLinecap="round" />
            <ellipse cx="117" cy="108" rx="8" ry="4" fill="url(#yellow3d)" />
            <g className="anim-knee-march">
              <polyline points="136,74 156,78 152,98" fill="none" stroke="url(#skin3d)" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
              <ellipse cx="152" cy="100" rx="8" ry="4" fill="url(#yellow3d)" />
            </g>
            <rect x="116" y="64" width="28" height="16" rx="7" fill="url(#teal3d)" />
            <rect x="115" y="38" width="30" height="30" rx="11" fill="url(#coral3d)" />
            <polyline points="106,54 118,44 142,44 154,54" fill="none" stroke="url(#skin3d)" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" />
            <CharacterHead cx={130} cy={24} gender={gender} />
          </g>
        )}
      </svg>
    </div>
  );
}
