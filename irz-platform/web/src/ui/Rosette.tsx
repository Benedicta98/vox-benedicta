import type { Perspective } from '../types';

/* Hearing above, improvising to the right, writing below, playing to the left: the same four
   directions on the rosette, on the map and in the app's icon. */
export const DIRECTION: Record<Perspective, [number, number]> = { LISTEN: [0, -1], IMPROVISE: [1, 0], COMPOSE: [0, 1], PLAY: [-1, 0] };
const TURN: [Perspective, number, number][] = [['LISTEN', 0, 3], ['IMPROVISE', 90, 2], ['COMPOSE', 180, 1], ['PLAY', 270, 0]];
const PETAL = 'M0 0C15 -11 19 -31 0 -47C-19 -31 -15 -11 0 0Z';

/** Four petals, one for each perspective; each opens as far as the work has been explored from there. */
export function Rosette({ lights, size = 44, active, onPick, label, names }: { lights: number[]; size?: number; active?: Perspective | null; onPick?: (p: Perspective) => void; label?: string; names?: Record<Perspective, string> }) {
  return (
    <svg className="rosette" width={size} height={size} viewBox="-50 -50 100 100" role={onPick ? 'group' : label ? 'img' : undefined} aria-label={label} aria-hidden={!label && !onPick ? true : undefined}>
      <Petals lights={lights} active={active} onPick={onPick} names={names} />
    </svg>
  );
}

export function Petals({ lights, active, onPick, names }: { lights: number[]; active?: Perspective | null; onPick?: (p: Perspective) => void; names?: Record<Perspective, string> }) {
  return (
    <>
      {TURN.map(([p, turn, i]) => {
        const l = Math.max(0, Math.min(1, lights[i] ?? 0));
        return (
          <g key={p} className={p} transform={`rotate(${turn})`} opacity={active && active !== p ? 0.4 : 1}
            {...(onPick ? { role: 'button', tabIndex: 0, 'aria-label': names?.[p], 'aria-pressed': active === p, onClick: () => onPick(p), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(p); } } } : {})}>
            <path className="ghost" d={PETAL} />
            {l > 0 && <path className="lit" d={PETAL} style={{ transform: `scale(${0.3 + 0.7 * l})` }} />}
          </g>
        );
      })}
      <circle className="heart" r="4.5" />
    </>
  );
}
