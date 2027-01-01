/** Adatoszlopok a gömbön: a felszínre merőleges hasábok, magasságuk az értékkel arányos. Egyetlen rajzhívás; a takarást a mélységpuffer adja. */
import { type GL, Prog } from '../render/gl.ts';
import type { V3 } from '../render/math.ts';
import type { Frame } from './frame.ts';
import { sph } from './mesh.ts';

export interface Column { lon: number; lat: number; /** magasság földsugárban */ h: number }
const VS = `layout(location=0) in vec4 aP; uniform mat4 uVP; uniform float uW; out float vL;
void main(){ int f=gl_VertexID/6,k=int[6](0,1,2,2,1,3)[gl_VertexID%6]; vec2 q=vec2(float(k&1),float(k>>1)); vec3 U=aP.xyz,E=normalize(vec3(U.z,0.,-U.x)),N=cross(U,E); vec2 s; float z=1.;
if(f<4){ vec2 a=vec2[4](vec2(1,-1),vec2(1,1),vec2(-1,1),vec2(-1,-1))[f],b=vec2[4](vec2(1,1),vec2(-1,1),vec2(-1,-1),vec2(1,-1))[f]; s=mix(a,b,q.x); z=q.y; vL=vec4(.62,.5,.8,.92)[f]; } else { s=q*2.-1.; vL=1.; }
gl_Position=uVP*vec4(U*(1.+aP.w*z)+(E*s.x+N*s.y)*uW,1.); }`;
const FS = `in float vL; out vec4 o; uniform vec3 uCol; void main(){ o=vec4(uCol*vL,1.); }`;
export class ColumnLayer {
  private gl: GL; private prog: Prog | null = null; private vao: WebGLVertexArrayObject | null = null; private buf: WebGLBuffer | null = null; private n = 0;
  constructor(gl: GL) { this.gl = gl; }
  set(l: Column[]): void {
    const gl = this.gl; this.n = l.length; if (!l.length) return; if (!this.vao) { this.vao = gl.createVertexArray(); this.buf = gl.createBuffer(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(0, 1); gl.bindVertexArray(null); }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(l.flatMap((c) => [...sph(c.lon, c.lat), c.h])), gl.DYNAMIC_DRAW);
  }
  draw(F: Frame, color: V3): void { if (!this.n || F.alt < COLUMNS_ALT) return; const gl = this.gl; this.prog ??= new Prog(gl, 'oszlop', VS, FS); gl.disable(gl.BLEND); gl.depthMask(true); this.prog.use().m4('uVP', F.vp).f('uW', 0.0125).v3('uCol', color); gl.bindVertexArray(this.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 30, this.n); gl.depthMask(false); gl.enable(gl.BLEND); }
}
/** ennél közelebbről az oszlopok nem látszanak: bolygónézetre valók */
export const COLUMNS_ALT = 0.95;
