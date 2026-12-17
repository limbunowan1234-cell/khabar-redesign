import { formationSpots, type Player } from '@/lib/sports';

// One team's line-up on a half pitch, attacking upwards. Works on the
// server and in the browser (no hooks), so the admin form can preview it.

type Props = {
  formation: string;
  starters: (Player | null)[];
  color?: string | null;
  label?: string;
};

function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  const last = parts.length > 1 ? parts[parts.length - 1] : parts[0];
  return last.length > 11 ? last.slice(0, 10) + '…' : last;
}

// Dark text on light shirts, white text on dark ones.
function ink(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? '#111' : '#fff';
}

export default function Pitch({ formation, starters, color, label }: Props) {
  const spots = formationSpots(formation);
  const shirt = color && /^#[0-9a-f]{6}$/i.test(color) ? color : '#c41e3a';
  const W = 300, H = 360;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label || `Formation ${formation}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
      <rect x="0" y="0" width={W} height={H} rx="10" fill="#2f7d3b" />
      {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x="0" y={i * 60} width={W} height="30" fill="#2a7235" />)}
      <g fill="none" stroke="rgba(255,255,255,.7)" strokeWidth="2">
        <rect x="10" y="10" width={W - 20} height={H - 20} rx="4" />
        <path d={`M10 10 H${W - 10}`} />
        <path d={`M${W / 2 - 50} 10 A50 50 0 0 0 ${W / 2 + 50} 10`} />
        <rect x={W / 2 - 80} y={H - 80} width="160" height="70" />
        <rect x={W / 2 - 36} y={H - 36} width="72" height="26" />
        <path d={`M${W / 2 - 34} ${H - 80} A40 40 0 0 1 ${W / 2 + 34} ${H - 80}`} />
      </g>
      {spots.map((sp, i) => {
        const p = starters[i] || null;
        const cx = 14 + (sp.x / 100) * (W - 28);
        const cy = 14 + (sp.y / 100) * (H - 28);
        const gk = i === 0;
        const fill = gk ? '#f2c014' : shirt;
        return (
          <g key={i}>
            <circle cx={cx} cy={cy} r="15" fill={p ? fill : 'rgba(255,255,255,.18)'} stroke="#fff" strokeWidth="2" />
            <text x={cx} y={cy + 4.5} textAnchor="middle" fontSize="12" fontWeight="800" fill={p ? ink(fill) : '#fff'} fontFamily="system-ui, sans-serif">
              {p ? (p.number ?? '') : '?'}
            </text>
            <text x={cx} y={cy + 30} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#fff" fontFamily="system-ui, sans-serif"
              style={{ paintOrder: 'stroke', stroke: 'rgba(0,0,0,.55)', strokeWidth: 3 }}>
              {p ? shortName(p.name) : gk ? 'GK' : ''}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
