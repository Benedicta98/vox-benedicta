/**
 * Holds the page still while something stands over it (the photo viewer, the video theatre): `on` is the element
 * whose overflow is hidden, the body or the root. Returns how to let the page go again.
 *
 * Where scrollbars take room, the page would grow by that much the moment its scrollbar goes, and everything on it
 * would step sideways: the body is given that much padding instead, so the page stays exactly as it was, and what
 * flies back to its place on it finds the place where it will still be a moment later.
 */
export function holdPage(on) {
  const body = document.body;
  const was = { overflow: on.style.overflow, padding: body.style.paddingRight };
  const wide = body.getBoundingClientRect().width;
  on.style.overflow = 'hidden';
  const grown = body.getBoundingClientRect().width - wide;
  if (grown > 0) {
    body.style.paddingRight = `${parseFloat(getComputedStyle(body).paddingRight) + grown}px`;
  }
  return () => {
    on.style.overflow = was.overflow;
    body.style.paddingRight = was.padding;
  };
}
