import { ViewTransition } from 'react';

/** Between two pages the words change places; the stage behind them (motion/Stage.jsx) plays on. */
export default function Template({ children }) {
  return (
    <ViewTransition enter="page" exit="page" default="none">
      <div className="page">{children}</div>
    </ViewTransition>
  );
}
