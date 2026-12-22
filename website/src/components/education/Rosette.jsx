/** The sign of the four perspectives, the same as in the platform: hearing above, improvising to the right, writing below, playing to the left. */
export const perspectives = {
  PLAY: { color: '#e0a526', turn: 270, name: ['Játszom', 'I play'], long: ['Hangszeres előadás és technika', 'Performance and technique'] },
  COMPOSE: {
    color: '#8b67dd',
    turn: 180,
    name: ['Megírom', 'I write'],
    long: ['Zeneszerzés, harmonizálás, ellenpont', 'Composition, harmonisation, counterpoint'],
  },
  IMPROVISE: {
    color: '#ee7046',
    turn: 90,
    name: ['Rögtönzöm', 'I improvise'],
    long: ['Improvizáció és kreatív alkalmazás', 'Improvisation and creative use'],
  },
  LISTEN: { color: '#25a797', turn: 0, name: ['Hallom', 'I hear'], long: ['Hallásfejlesztés és zenei elemzés', 'Aural skills and musical analysis'] },
};
export const order = ['PLAY', 'COMPOSE', 'IMPROVISE', 'LISTEN'];
const PETAL = 'M0 0C15 -11 19 -31 0 -47C-19 -31 -15 -11 0 0Z';

export function Petals({ lights = [1, 1, 1, 1], active }) {
  return (
    <>
      {order.map((p, i) => (
        <g key={p} transform={`rotate(${perspectives[p].turn})`} opacity={active && active !== p ? 0.35 : 1}>
          <path d={PETAL} fill={perspectives[p].color} opacity={0.2} />
          <path d={PETAL} fill={perspectives[p].color} transform={`scale(${0.3 + 0.7 * lights[i]})`} />
        </g>
      ))}
      <circle r="4.5" fill="#f4eddf" />
    </>
  );
}

export function Rosette({ size = 48, ...rest }) {
  return (
    <svg width={size} height={size} viewBox="-50 -50 100 100" aria-hidden="true">
      <Petals {...rest} />
    </svg>
  );
}

export const Dot = ({ p }) => <i className="edu-dot" style={{ background: perspectives[p].color }} aria-hidden="true" />;
