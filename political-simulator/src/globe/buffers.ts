/** Csúcspuffer-segédek a földgömb rétegeihez. */
import type { GL } from '../render/gl.ts';
import type { Lines } from './mesh.ts';

export interface Buf { vao: WebGLVertexArrayObject; n: number; bufs: WebGLBuffer[] }

/** háromszögháló: 4 lebegőpontos/csúcs (x, y, z, azonosító) */
export function surfaceBuf(gl: GL, v: number[], ix: number[]): Buf {
  const vao = gl.createVertexArray()!, a = gl.createBuffer()!, b = gl.createBuffer()!; gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, a); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(ix), gl.STATIC_DRAW); gl.bindVertexArray(null);
  return { vao, n: ix.length, bufs: [a, b] };
}
const inst = (gl: GL, stride: number, attrs: [number, number, number][]): void => {
  for (const [l, s, o] of attrs) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, stride, o); gl.vertexAttribDivisor(l, 1); }
};
/** vonalszakaszok, szakaszonként egy példány */
export function lineBuf(gl: GL, L: Lines): Buf {
  const vao = gl.createVertexArray()!, a = gl.createBuffer()!; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, a); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(L.d), gl.STATIC_DRAW);
  inst(gl, 28, [[0, 3, 0], [1, 3, 12], [2, 1, 24]]); gl.bindVertexArray(null); return { vao, n: L.d.length / 7, bufs: [a] };
}
/** pontok: 8 lebegőpontos/pont (hely, szín és erő, méret) */
export function dotBuf(gl: GL, d: Float32Array): Buf {
  const vao = gl.createVertexArray()!, a = gl.createBuffer()!; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, a); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW);
  inst(gl, 32, [[0, 3, 0], [1, 4, 12], [2, 1, 28]]); gl.bindVertexArray(null); return { vao, n: d.length / 8, bufs: [a] };
}
export function freeBuf(gl: GL, b: Buf | null): void { if (!b) return; for (const x of b.bufs) gl.deleteBuffer(x); gl.deleteVertexArray(b.vao); }
