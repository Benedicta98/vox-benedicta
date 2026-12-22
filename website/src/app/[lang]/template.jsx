/** Replays the short page transition on every navigation. */
export default function Template({ children }) {
  return <div className="page-enter">{children}</div>;
}
