// Small DOM helpers shared by all panels.

/**
 * Creates an element: h('button.btn.btn--primary', { onclick, title, dataset: { id } }, 'Text', child…)
 * Children may be strings, numbers, nodes, arrays, or null/false (skipped).
 * Use { html: '<svg…>' } only for trusted markup (icons).
 */
export function h(spec, props, ...children) {
  const parts = spec.split('.');
  const tagAndId = parts[0].split('#');
  const el = document.createElement(tagAndId[0] || 'div');
  if (tagAndId[1]) el.id = tagAndId[1];
  if (parts.length > 1) el.className = parts.slice(1).join(' ');
  if (props && (typeof props !== 'object' || props.nodeType || Array.isArray(props))) {
    children.unshift(props);
    props = null;
  }
  if (props) {
    for (const k of Object.keys(props)) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'class' || k === 'className') el.className += (el.className ? ' ' : '') + v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k in el && k !== 'list' && k !== 'form') el[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else if (c.nodeType) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
}

/** Removes all children. */
export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

/** Replaces the children of el. */
export function setChildren(el, ...children) {
  clear(el);
  append(el, children);
  return el;
}

/** Sets textContent only when it changed (cheap to call every frame). */
export function setText(el, text) {
  const s = String(text);
  if (el.textContent !== s) el.textContent = s;
}

/** Calls fn at most once per `ms` (trailing call included). */
export function throttle(fn, ms) {
  let last = 0, timer = 0, lastArgs = null;
  return (...args) => {
    const now = performance.now();
    lastArgs = args;
    if (now - last >= ms) {
      last = now;
      fn(...args);
    } else if (!timer) {
      timer = setTimeout(() => {
        timer = 0;
        last = performance.now();
        fn(...lastArgs);
      }, ms - (now - last));
    }
  };
}
