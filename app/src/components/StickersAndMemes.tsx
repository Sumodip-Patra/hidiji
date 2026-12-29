interface StickerSvgProps {
  id: string;
  size?: number;
}

/** 8 original SVG stickers for Hidiji chat. */
export function StickerSvg({ id, size = 76 }: StickerSvgProps) {
  switch (id) {
    case 'high-five':
      return (
        <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="High five sticker">
          <circle cx="50" cy="50" r="46" fill="#FFC93C" />
          <path d="M36 62 L32 34 Q32 28 38 30 L42 46 L44 26 Q47 21 52 26 L53 45 L58 28 Q63 25 65 31 L62 49 L68 38 Q74 37 72 44 L64 66 Q58 78 46 76 Q38 74 36 62 Z" fill="#FF6B5E" stroke="#2B2440" strokeWidth="3" />
          <path d="M22 22 L15 15 M50 14 L50 6 M78 22 L85 15" stroke="#2B2440" strokeWidth="4" strokeLinecap="round" />
        </svg>
      );
    case 'hidi-cheer':
      return (
        <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Hidi cheer sticker">
          <circle cx="50" cy="50" r="46" fill="#D7F5F2" />
          <rect x="26" y="28" width="48" height="48" rx="24" fill="#FF6B5E" stroke="#2B2440" strokeWidth="3" />
          <circle cx="42" cy="48" r="4" fill="#2B2440" />
          <circle cx="58" cy="48" r="4" fill="#2B2440" />
          <path d="M40 58 Q50 70 60 58 Z" fill="#2B2440" />
          <path d="M18 36 L26 42 M82 36 L74 42" stroke="#FFC93C" strokeWidth="6" strokeLinecap="round" />
        </svg>
      );
    case 'water-sip':
      return (
        <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Hydrate sticker">
          <circle cx="50" cy="50" r="46" fill="#E0F7FF" />
          <path d="M50 16 C64 38 74 50 74 64 A24 24 0 1 1 26 64 C26 50 36 38 50 16 Z" fill="#12B5A5" stroke="#2B2440" strokeWidth="3" />
          <circle cx="42" cy="60" r="4" fill="#2B2440" />
          <circle cx="58" cy="60" r="4" fill="#2B2440" />
          <path d="M44 68 Q50 74 56 68" stroke="#2B2440" strokeWidth="3" strokeLinecap="round" fill="none" />
        </svg>
      );
    case 'rest-mode':
      return (
        <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Rest mode sticker">
          <circle cx="50" cy="50" r="46" fill="#EDE7FF" />
          <path d="M62 22 A28 28 0 1 0 78 66 A22 22 0 1 1 62 22 Z" fill="#FFC93C" stroke="#2B2440" strokeWidth="3" />
          <text x="58" y="42" fill="#2B2440" fontWeight="900" fontSize="16">Z</text>
          <text x="72" y="31" fill="#2B2440" fontWeight="900" fontSize="12">z</text>
        </svg>
      );
    case 'spark-star':
      return (
        <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Gold star sticker">
          <circle cx="50" cy="50" r="46" fill="#FFF1C2" />
          <polygon points="50,14 60,38 86,40 66,57 72,82 50,68 28,82 34,57 14,40 40,38" fill="#FFC93C" stroke="#2B2440" strokeWidth="3.5" strokeLinejoin="round" />
          <circle cx="44" cy="49" r="3" fill="#2B2440" />
          <circle cx="56" cy="49" r="3" fill="#2B2440" />
          <path d="M44 57 Q50 62 56 57" stroke="#2B2440" strokeWidth="3" strokeLinecap="round" fill="none" />
        </svg>
      );
    case 'bicep-flex':
      return (
        <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Arm pump sticker">
          <circle cx="50" cy="50" r="46" fill="#FFE4E0" />
          <path d="M26 70 Q24 44 44 38 L52 34 Q64 34 62 46 L52 50 Q74 44 76 62 Q76 76 58 76 L32 76 Q26 76 26 70 Z" fill="#FF6B5E" stroke="#2B2440" strokeWidth="3.5" />
          <path d="M68 22 L76 16 M74 30 L84 28" stroke="#FFC93C" strokeWidth="5" strokeLinecap="round" />
        </svg>
      );
    case 'plank-king':
      return (
        <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Plank hero sticker">
          <circle cx="50" cy="50" r="46" fill="#D7F5F2" />
          <polygon points="22,60 32,32 50,48 68,32 78,60" fill="#FFC93C" stroke="#2B2440" strokeWidth="3.5" strokeLinejoin="round" />
          <rect x="22" y="60" width="56" height="12" rx="6" fill="#FF6B5E" stroke="#2B2440" strokeWidth="3" />
        </svg>
      );
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Juice up sticker">
          <circle cx="50" cy="50" r="46" fill="#FFF1C2" />
          <rect x="30" y="28" width="40" height="50" rx="10" fill="#fff" stroke="#2B2440" strokeWidth="3.5" />
          <rect x="34" y="46" width="32" height="28" rx="6" fill="#12B5A5" />
          <rect x="28" y="20" width="44" height="10" rx="5" fill="#FF6B5E" stroke="#2B2440" strokeWidth="3" />
        </svg>
      );
  }
}

interface MemeCardProps {
  templateId: string;
  topText: string;
  bottomText: string;
  compact?: boolean;
}

function wrapCaptionLines(text: string, maxChars = 24): string[] {
  const words = (text || '').toUpperCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current = `${current} ${w}`;
    } else {
      lines.push(current);
      current = w;
      if (lines.length === 1) break;
    }
  }
  if (lines.length < 2 && current) {
    lines.push(current);
  }
  return lines.slice(0, 2);
}

/** 6 original SVG meme templates with customizable top & bottom text. */
export function MemeCard({ templateId, topText, bottomText, compact = false }: MemeCardProps) {
  const palettes: Record<string, { bg: string; accent: string; badge: string }> = {
    'plank-time': { bg: '#2B2440', accent: '#FFC93C', badge: 'PLANK' },
    'rest-timer': { bg: '#FF6B5E', accent: '#FFF8EC', badge: '00:01' },
    'one-more-set': { bg: '#12B5A5', accent: '#FFC93C', badge: '+1 SET' },
    'juice-jar': { bg: '#3B2F63', accent: '#12B5A5', badge: '800' },
    'hidi-watching': { bg: '#FF8A5B', accent: '#2B2440', badge: 'HIDI' },
    'showed-up': { bg: '#0F9F91', accent: '#FFF1C2', badge: '100%' },
  };
  const p = palettes[templateId] || palettes['plank-time'];
  const height = compact ? 132 : 168;
  const topLines = wrapCaptionLines(topText);
  const bottomLines = wrapCaptionLines(bottomText);

  return (
    <svg
      width="100%"
      viewBox="0 0 280 180"
      style={{ maxHeight: height, borderRadius: 16, display: 'block' }}
      role="img"
      aria-label={`${topText} ${bottomText}`}
    >
      <rect width="280" height="180" rx="16" fill={p.bg} />
      <circle cx="140" cy="92" r="46" fill={p.accent} opacity="0.22" />
      <circle cx="140" cy="92" r="32" fill={p.accent} />
      <text
        x="140"
        y="99"
        textAnchor="middle"
        fill={p.bg}
        fontWeight="900"
        fontSize="16"
        fontFamily="Nunito, sans-serif"
      >
        {p.badge}
      </text>
      <text
        x="140"
        y={topLines.length > 1 ? 22 : 30}
        textAnchor="middle"
        fill="#FFFFFF"
        stroke="#2B2440"
        strokeWidth="3"
        paintOrder="stroke"
        fontWeight="900"
        fontSize="14"
        fontFamily="Nunito, sans-serif"
      >
        {topLines.map((line, i) => (
          <tspan key={i} x="140" dy={i === 0 ? 0 : 16}>
            {line}
          </tspan>
        ))}
      </text>
      <text
        x="140"
        y={bottomLines.length > 1 ? 150 : 162}
        textAnchor="middle"
        fill="#FFC93C"
        stroke="#2B2440"
        strokeWidth="3"
        paintOrder="stroke"
        fontWeight="900"
        fontSize="14"
        fontFamily="Nunito, sans-serif"
      >
        {bottomLines.map((line, i) => (
          <tspan key={i} x="140" dy={i === 0 ? 0 : 16}>
            {line}
          </tspan>
        ))}
      </text>
    </svg>
  );
}
