import { Fragment } from 'react';

/** A heading that enters word by word (or letter by letter), like pipes speaking one after the other. Read aloud it is one sentence. */
export default function Title({ as: Tag = 'h1', text, letters = false, className = '', ...rest }) {
  let n = 0;
  return (
    <Tag {...rest} className={`title ${className}`} aria-label={text}>
      {text.split(' ').map((word, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          <span className="title-word" aria-hidden="true">
            {(letters ? [...word] : [word]).map((part, j) => (
              <span className="title-part" style={{ '--n': n++ }} key={j}>
                {part}
              </span>
            ))}
          </span>
        </Fragment>
      ))}
    </Tag>
  );
}

/** A sentence whose words come into the light one after the other while it is scrolled through. */
export function Reading({ text }) {
  return (
    <p className="reading">
      {text.split(' ').map((word, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          <span style={{ '--n': i }}>{word}</span>
        </Fragment>
      ))}
    </p>
  );
}
