export const AVATAR_PRESETS = [
  { id: 'preset:coral', bg: '#FF6B5E', fg: '#FFFFFF', label: 'Coral' },
  { id: 'preset:teal', bg: '#12B5A5', fg: '#FFFFFF', label: 'Teal' },
  { id: 'preset:yellow', bg: '#FFC93C', fg: '#2B2440', label: 'Sunny' },
  { id: 'preset:plum', bg: '#2B2440', fg: '#FFC93C', label: 'Plum' },
  { id: 'preset:mint', bg: '#D7F5F2', fg: '#0D8E82', label: 'Mint' },
  { id: 'preset:peach', bg: '#FFE4E0', fg: '#A83026', label: 'Peach' },
] as const;

interface AvatarBadgeProps {
  name: string;
  avatarUrl?: string;
  size?: number;
}

export function AvatarBadge({ name, avatarUrl = '', size = 48 }: AvatarBadgeProps) {
  const initial = (name || 'H').trim().charAt(0).toUpperCase();
  const isImage = avatarUrl.startsWith('data:image/') || avatarUrl.startsWith('http');
  const preset = AVATAR_PRESETS.find((p) => p.id === avatarUrl) || AVATAR_PRESETS[0];

  if (isImage) {
    return (
      <img
        src={avatarUrl}
        alt={`${name} avatar`}
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          objectFit: 'cover',
          border: '2px solid #EDE2CF',
          flexShrink: 0,
          display: 'block',
        }}
      />
    );
  }

  return (
    <div
      aria-label={`${name} avatar`}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: preset.bg,
        color: preset.fg,
        border: '2px solid #EDE2CF',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 900,
        fontSize: Math.round(size * 0.42),
        flexShrink: 0,
      }}
    >
      {initial}
    </div>
  );
}
