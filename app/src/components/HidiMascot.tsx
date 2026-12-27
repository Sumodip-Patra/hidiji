import type { HidiMood } from '../types';

interface HidiMascotProps {
  mood: HidiMood;
  size?: number;
}

export function HidiMascot({ mood, size = 128 }: HidiMascotProps) {
  const isCheering = mood === 'cheering';
  const isSleepy = mood === 'sleepy';
  const isResting = mood === 'resting';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 140 140"
      role="img"
      aria-label={`Hidi mascot feeling ${mood}`}
      className={isCheering ? 'hidi-bounce' : undefined}
    >
      {/* Warm halo for cheering */}
      {isCheering && (
        <circle cx="70" cy="72" r="62" fill="#FFC93C" opacity="0.28" />
      )}
      {isResting && (
        <circle cx="70" cy="72" r="58" fill="#12B5A5" opacity="0.2" />
      )}

      {/* Little headband */}
      <ellipse cx="70" cy="119" rx="34" ry="8" fill="#2B2440" opacity="0.12" />

      {/* Arms */}
      {isCheering ? (
        <>
          <path d="M26 70 Q12 48 22 30" stroke="#FF6B5E" strokeWidth="14" strokeLinecap="round" fill="none" />
          <path d="M114 70 Q128 48 118 30" stroke="#FF6B5E" strokeWidth="14" strokeLinecap="round" fill="none" />
          <circle cx="22" cy="29" r="7" fill="#FFC93C" />
          <circle cx="118" cy="29" r="7" fill="#FFC93C" />
        </>
      ) : (
        <>
          <path d="M29 76 Q18 88 26 98" stroke="#FF6B5E" strokeWidth="13" strokeLinecap="round" fill="none" />
          <path d="M111 76 Q122 88 114 98" stroke="#FF6B5E" strokeWidth="13" strokeLinecap="round" fill="none" />
        </>
      )}

      {/* Body */}
      <rect x="30" y="34" width="80" height="82" rx="40" fill="#FF6B5E" />
      {/* Belly highlight */}
      <ellipse cx="70" cy="86" rx="26" ry="22" fill="#FFF8EC" opacity="0.92" />

      {/* Sporty teal headband */}
      <path d="M32 52 Q70 42 108 52 L106 60 Q70 50 34 60 Z" fill="#12B5A5" />

      {/* Cute sprout / antenna */}
      <path d="M70 35 Q70 22 60 18" stroke="#12B5A5" strokeWidth="4.5" strokeLinecap="round" fill="none" />
      <ellipse cx="56" cy="17" rx="8" ry="5" transform="rotate(-24 56 17)" fill="#12B5A5" />
      <ellipse cx="79" cy="19" rx="7" ry="4.5" transform="rotate(20 79 19)" fill="#FFC93C" />

      {/* Eyes */}
      {isSleepy ? (
        <>
          <path d="M49 69 Q55 74 61 69" stroke="#2B2440" strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M79 69 Q85 74 91 69" stroke="#2B2440" strokeWidth="4" strokeLinecap="round" fill="none" />
          <text x="98" y="36" fill="#2B2440" fontWeight="800" fontSize="14">zZ</text>
        </>
      ) : isResting ? (
        <>
          <path d="M49 71 Q55 66 61 71" stroke="#2B2440" strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M79 71 Q85 66 91 71" stroke="#2B2440" strokeWidth="4" strokeLinecap="round" fill="none" />
          <circle cx="102" cy="40" r="8" fill="#12B5A5" />
          <text x="98" y="44" fill="#fff" fontWeight="800" fontSize="10">★</text>
        </>
      ) : (
        <>
          <circle cx="55" cy="69" r="5.5" fill="#2B2440" />
          <circle cx="85" cy="69" r="5.5" fill="#2B2440" />
          <circle cx="57" cy="67" r="2" fill="#fff" />
          <circle cx="87" cy="67" r="2" fill="#fff" />
        </>
      )}

      {/* Cheeks */}
      <ellipse cx="45" cy="79" rx="6" ry="3.5" fill="#FFC93C" opacity="0.85" />
      <ellipse cx="95" cy="79" rx="6" ry="3.5" fill="#FFC93C" opacity="0.85" />

      {/* Mouth */}
      {isCheering ? (
        <path d="M58 80 Q70 96 82 80 Z" fill="#2B2440" />
      ) : isSleepy ? (
        <ellipse cx="70" cy="83" rx="4.5" ry="3.5" fill="#2B2440" />
      ) : (
        <path d="M60 80 Q70 89 80 80" stroke="#2B2440" strokeWidth="4" strokeLinecap="round" fill="none" />
      )}
    </svg>
  );
}
