export type Pose = "mic" | "joy" | "shy";

// Кукольная анимация одной картинки: шейдер для каждого пикселя считает, из какой точки рисунка его взять.
// Так кот моргает, открывает рот, машет хвостом и наклоняет голову без отдельных кадров и без швов.
// Координаты в пикселях рисунка высотой 900.

type Eye = [x: number, y: number, rx: number, ry: number];
type Bone = { at: [number, number]; pivot: [number, number]; r: [number, number] };
type Rig = {
  src: string;
  w: number;
  eyes: Eye[];
  mouth: [x: number, top: number, halfWidth: number, height: number, limit: number];
  neck: [from: number, to: number, pivotX: number];
  bones: [Bone, Bone, Bone]; // хвост, левая лапа или ухо, правая лапа или ухо
};

export const RIGS: Record<Pose, Rig> = {
  mic: {
    src: "/cats/mic.webp",
    w: 657,
    eyes: [[275, 290, 52, 50], [475, 274, 46, 47]],
    mouth: [381, 347, 40, 57, 80],
    neck: [410, 540, 360],
    bones: [
      { at: [45, 600], pivot: [150, 745], r: [80, 170] },
      { at: [195, 120], pivot: [215, 200], r: [30, 100] },
      { at: [515, 95], pivot: [500, 180], r: [30, 100] },
    ],
  },
  joy: {
    src: "/cats/joy.webp",
    w: 835,
    eyes: [],
    mouth: [378, 248, 60, 88, 130],
    neck: [370, 490, 390],
    bones: [
      { at: [760, 560], pivot: [640, 700], r: [70, 150] },
      { at: [80, 175], pivot: [190, 360], r: [80, 200] },
      { at: [765, 200], pivot: [640, 350], r: [80, 200] },
    ],
  },
  shy: {
    src: "/cats/shy.webp",
    w: 728,
    eyes: [[160, 300, 44, 40], [350, 296, 55, 44]],
    mouth: [255, 372, 42, 26, 60],
    neck: [440, 570, 320],
    bones: [
      { at: [560, 830], pivot: [660, 720], r: [40, 110] },
      { at: [120, 100], pivot: [140, 190], r: [30, 110] },
      { at: [480, 80], pivot: [450, 190], r: [30, 110] },
    ],
  },
};

const VERT = `attribute vec2 a; varying vec2 v; void main(){ v = a*.5+.5; gl_Position = vec4(a,0.,1.); }`;

const FRAG = `precision highp float;
varying vec2 v;
uniform sampler2D tex;
uniform float w, breath, tilt, blink, mouthOpen;
uniform vec2 gaze, shift, squash;
uniform vec4 eye[2];
uniform float mouth[5];
uniform vec3 neck;
uniform vec4 bone[3];
uniform vec2 boneR[3];
uniform float boneA[3];

vec2 rot(vec2 p, vec2 c, float a){ float s=sin(a), k=cos(a); p-=c; return c+vec2(k*p.x+s*p.y, -s*p.x+k*p.y); }
// Сжимает отрезок высотой h до h*k и растягивает шерсть до границы l, чтобы не было дыр.
float sq(float d, float h, float l, float k){
  float e=h*k;
  return d<e ? d/k : d<l ? h+(d-e)*(l-h)/(l-e) : d;
}
void main(){
  // Поле вокруг кота нужно, чтобы хвост и уши не обрезались при движении.
  vec2 p = vec2(v.x, 1.-v.y)*1116.-108.;
  p.x -= (900.-w)*.5;
  p -= shift;
  p = vec2(w*.5,900.)+(p-vec2(w*.5,900.))/squash;
  p.y = 900.-(900.-p.y)/(1.+breath*.014);
  p = rot(p, vec2(neck.z, neck.y), tilt*(1.-smoothstep(neck.x, neck.y, p.y)));
  for(int i=0;i<3;i++) p = rot(p, bone[i].zw, boneA[i]*(1.-smoothstep(boneR[i].x, boneR[i].y, distance(p, bone[i].xy))));

  float lash = 0.;
  for(int i=0;i<2;i++){
    vec4 e = eye[i];
    if(e.z<1.) continue;
    float dx = abs(p.x-e.x)/e.z;
    float k = mix(1., mix(1.,.05,blink), 1.-smoothstep(1.,1.4,dx));
    float a = e.y+e.w*.3;
    float arc = a-e.w*.34*(1.-dx*dx);
    lash = max(lash, (1.-smoothstep(3.2,5.6,abs(p.y-arc)))*(1.-smoothstep(.92,1.04,dx))*smoothstep(.75,.95,blink));
    p.y = p.y<a ? a-sq(a-p.y, e.w*1.3, e.w*1.75, k) : a+sq(p.y-a, e.w*.7, e.w*1.3, k);
    // Взгляд: зрачок ездит внутри глаза, край глаза остаётся на месте.
    vec2 q=(p-e.xy)/e.zw;
    p -= gaze*(1.-smoothstep(.35,.95,length(q)));
  }
  float mx = abs(p.x-mouth[0])/mouth[2];
  float mk = mix(1., mouthOpen, 1.-smoothstep(1.,1.5,mx));
  if(p.y>mouth[1]) p.y = mouth[1]+sq(p.y-mouth[1], mouth[3], mouth[4], mk);

  vec2 uv = vec2(p.x/w, p.y/900.);
  vec4 c = texture2D(tex, clamp(uv,0.,1.));
  c *= step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
  c.rgb = mix(c.rgb, vec3(.27,.11,.05)*c.a, lash);
  gl_FragColor = c;
}`;

export type Frame = {
  breath: number;
  tilt: number;
  blink: number;
  mouth: number;
  gaze: [number, number];
  shift: [number, number];
  squash: [number, number];
  bones: [number, number, number];
};

/** Рисовальщик кота. Возвращает null, если WebGL недоступен: тогда остаётся обычная картинка. */
export function createCat(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  const prog = gl.createProgram()!;
  for (const [type, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, text);
    gl.compileShader(s);
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(prog, 0, "a");
  const at = gl.getAttribLocation(prog, "a");
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const textures: Partial<Record<Pose, WebGLTexture>> = {};

  return {
    load(pose: Pose, img: HTMLImageElement) {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      for (const [k, val] of [
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      ])
        gl.texParameteri(gl.TEXTURE_2D, k, val);
      textures[pose] = t;
    },
    ready: (pose: Pose) => Boolean(textures[pose]),
    draw(pose: Pose, f: Frame) {
      const t = textures[pose];
      if (!t) return;
      const r = RIGS[pose];
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1f(u("w"), r.w);
      gl.uniform1f(u("breath"), f.breath);
      gl.uniform1f(u("tilt"), f.tilt);
      gl.uniform1f(u("blink"), f.blink);
      gl.uniform1f(u("mouthOpen"), Math.max(0.06, f.mouth));
      gl.uniform2fv(u("gaze"), f.gaze);
      gl.uniform2fv(u("shift"), f.shift);
      gl.uniform2fv(u("squash"), f.squash);
      gl.uniform4fv(u("eye"), [...(r.eyes[0] ?? [0, 0, 0, 0]), ...(r.eyes[1] ?? [0, 0, 0, 0])]);
      gl.uniform1fv(u("mouth"), r.mouth);
      gl.uniform3fv(u("neck"), r.neck);
      gl.uniform4fv(u("bone"), r.bones.flatMap((b) => [...b.at, ...b.pivot]));
      gl.uniform2fv(u("boneR"), r.bones.flatMap((b) => b.r));
      gl.uniform1fv(u("boneA"), f.bones);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  };
}
