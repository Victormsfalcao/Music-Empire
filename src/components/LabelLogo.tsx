interface LabelLogoProps {
  name: string;
  style?: string;
  color?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function LabelLogo({ name, style = 'vinyl', color = '#7C3AED', size = 'md' }: LabelLogoProps) {
  const dim = size === 'lg' ? 56 : size === 'sm' ? 32 : 40;
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'ME';

  return (
    <div
      style={{
        width: dim,
        height: dim,
        backgroundColor: `${color}22`,
        borderColor: `${color}66`,
      }}
      className="relative flex shrink-0 items-center justify-center rounded-lg border"
    >
      {style === 'vinyl' && (
        <svg viewBox="0 0 36 36" className="h-3/4 w-3/4" fill="none" aria-hidden="true">
          <circle cx="18" cy="18" r="15" stroke={color} strokeWidth="2.2" />
          <circle cx="18" cy="18" r="9.5" stroke={color} strokeWidth="1" strokeOpacity="0.45" />
          <circle cx="18" cy="18" r="4" fill={color} />
        </svg>
      )}
      {style === 'waveform' && (
        <svg viewBox="0 0 36 36" className="h-3/4 w-3/4" fill="none" aria-hidden="true">
          <rect x="5" y="13" width="3.5" height="10" rx="1.5" fill={color} />
          <rect x="11" y="7" width="3.5" height="22" rx="1.5" fill={color} />
          <rect x="17" y="10" width="3.5" height="16" rx="1.5" fill={color} />
          <rect x="23" y="5" width="3.5" height="26" rx="1.5" fill={color} />
          <rect x="29" y="14" width="3.5" height="8" rx="1.5" fill={color} />
        </svg>
      )}
      {style === 'monogram' && (
        <span style={{ color }} className="font-display text-sm font-bold tracking-tight">
          {initials}
        </span>
      )}
      {style === 'crown' && (
        <svg viewBox="0 0 36 36" className="h-3/4 w-3/4" fill="none" aria-hidden="true">
          <path
            d="M5 25L8 11L14.5 17L18 9L21.5 17L28 11L31 25H5Z"
            stroke={color}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <line x1="6" y1="28.5" x2="30" y2="28.5" stroke={color} strokeWidth="2" strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
}

interface MediaAvatarProps {
  src?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  shape?: 'circle' | 'square';
}

export function MediaAvatar({ src, name, size = 'md', shape = 'circle' }: MediaAvatarProps) {
  const sizeClass =
    size === 'xl'
      ? 'h-20 w-20 text-lg'
      : size === 'lg'
        ? 'h-14 w-14 text-sm'
        : size === 'sm'
          ? 'h-9 w-9 text-xs'
          : 'h-11 w-11 text-xs';

  const radiusClass = shape === 'circle' ? 'rounded-full' : 'rounded-lg';
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'AR';

  if (src) {
    return (
      <div
        className={`${sizeClass} ${radiusClass} relative flex shrink-0 items-center justify-center overflow-hidden border border-slate-800 bg-gradient-to-br from-violet-950/80 via-[#131829] to-blue-950/70 font-display font-semibold text-slate-200`}
      >
        <span aria-hidden="true">{initials}</span>
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = 'none';
          }}
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} ${radiusClass} flex shrink-0 items-center justify-center border border-slate-800 bg-gradient-to-br from-violet-950/80 via-[#131829] to-blue-950/70 font-display font-semibold text-slate-200`}
    >
      {initials}
    </div>
  );
}
