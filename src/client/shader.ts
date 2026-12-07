const VERTEX_SHADER = `#version 300 es
in vec2 aPosition;
out vec2 vUv;

void main() {
  // The canvas upload is not CPU-flipped; invert V here instead.
  vUv = vec2(aPosition.x * 0.5 + 0.5, 0.5 - aPosition.y * 0.5);
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform sampler2D uScene;
uniform vec2 uResolution;
uniform float uTime;
uniform float uRain;
uniform float uWind;
uniform float uLightning;
uniform float uGrain;

in vec2 vUv;
out vec4 outColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  vec2 uv = vUv;
  vec2 centered = uv - 0.5;
  float radius = length(centered);
  float rain = clamp(uRain, 0.0, 1.0);
  float wind = clamp(uWind, 0.0, 1.0);

  // A barely visible lens curve; the world should still read as flat.
  vec2 warped = uv + centered * radius * 0.0008;
  warped.x += sin(uv.y * 19.0 + uTime * 0.65) * 0.00005 * wind;
  warped.y += cos(uv.x * 23.0 - uTime * 0.4) * 0.00004 * wind;

  // Rain on the glass: soft vertical streaks, not a second particle system.
  float streak = noise(vec2((uv.x + uv.y * 0.16) * 34.0 + wind * 4.0, uv.y * 3.0 - uTime * 0.48));
  streak += 0.48 * noise(vec2(uv.x * 84.0, uv.y * 8.0 - uTime * 0.82));
  float wet = smoothstep(0.72, 1.0, streak) * rain;
  vec2 rainOffset = vec2(
    (streak - 0.72) * 0.0002 * rain,
    (noise(vec2(uv.x * 70.0, uTime * 0.35)) - 0.5) * 0.0001 * rain
  );

  vec2 sampleUv = clamp(warped + rainOffset, 0.0, 1.0);
  float aberration = (0.00005 + 0.00012 * rain + 0.00035 * uLightning) * (0.35 + radius);
  vec3 color;
  color.r = texture(uScene, clamp(sampleUv + centered * aberration, 0.0, 1.0)).r;
  color.g = texture(uScene, sampleUv).g;
  color.b = texture(uScene, clamp(sampleUv - centered * aberration, 0.0, 1.0)).b;

  // Cold, damp shadow grade with a little life left in the highlights.
  float luma = dot(color, vec3(0.299, 0.587, 0.114));
  vec3 graded = mix(vec3(luma) * vec3(0.985, 1.002, 0.996), color, 0.94);
  color = mix(color, graded, 0.06);
  color *= 1.0 - wet * 0.006;
  color += vec3(0.09, 0.13, 0.17) * wet * 0.006;

  // Lightning gets a short, cold glass bloom on top of the scene flash.
  color += vec3(0.52, 0.64, 0.88) * uLightning * 0.025;

  // Fine animated grain; the CSS film layer is the fallback when GLSL is unavailable.
  float grain = hash(uv * uResolution + floor(uTime * 24.0) * vec2(17.0, 31.0)) - 0.5;
  color += grain * uGrain * 0.0015 * (0.65 + 0.35 * (1.0 - luma));

  outColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

export interface ShaderState {
  rain: number;
  wind: number;
  lightning: number;
  grain: number;
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Could not allocate a shader.");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? "Unknown shader error.";
    gl.deleteShader(shader);
    throw new Error(log);
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext): WebGLProgram {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  const program = gl.createProgram();
  if (!program) throw new Error("Could not allocate a shader program.");
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) ?? "Unknown program link error.";
    gl.deleteProgram(program);
    throw new Error(log);
  }
  return program;
}

/**
 * A GLSL glass pass over the 2D scene. The Canvas renderer stays authoritative;
 * this only samples its finished frame and adds atmospheric post-processing.
 */
export class ShaderPass {
  private canvas: HTMLCanvasElement;
  private source: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private buffer: WebGLBuffer | null = null;
  private texture: WebGLTexture | null = null;
  private textureWidth = 0;
  private textureHeight = 0;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private scaled = document.createElement("canvas");
  private scaledContext = this.scaled.getContext("2d", { alpha: false });
  private available = false;
  private enabled = false;

  constructor(source: HTMLCanvasElement, canvas: HTMLCanvasElement) {
    this.source = source;
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    });
    if (!gl) {
      canvas.classList.add("is-hidden");
      return;
    }
    this.gl = gl;
    try {
      this.program = createProgram(gl);
      this.vao = gl.createVertexArray();
      this.buffer = gl.createBuffer();
      this.texture = gl.createTexture();
      if (!this.vao || !this.buffer || !this.texture) throw new Error("Could not allocate GLSL resources.");
      gl.bindVertexArray(this.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      for (const name of ["uScene", "uResolution", "uTime", "uRain", "uWind", "uLightning", "uGrain"]) {
        this.uniforms[name] = gl.getUniformLocation(this.program, name);
      }
      gl.useProgram(this.program);
      gl.uniform1i(this.uniforms.uScene, 0);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      this.available = true;
      this.resize();
      this.setEnabled(this.enabled);
      canvas.addEventListener("webglcontextlost", (event) => {
        event.preventDefault();
        this.available = false;
        canvas.classList.add("is-hidden");
      });
    } catch (error) {
      console.warn("[hush] GLSL post-processing unavailable:", error);
      canvas.classList.add("is-hidden");
    }
  }

  get active(): boolean {
    return this.available && this.enabled;
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    this.canvas.classList.toggle("is-hidden", !this.active);
  }

  resize() {
    // Cap the post texture at CSS resolution. On high-DPI displays this keeps
    // the upload and fragment cost predictable while the HUD stays native.
    const scale = Math.min(1, 1 / Math.max(1, window.devicePixelRatio || 1));
    const width = Math.max(1, Math.round(this.source.width * scale));
    const height = Math.max(1, Math.round(this.source.height * scale));
    const changed = this.canvas.width !== width || this.canvas.height !== height;
    if (changed) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.scaled.width = width;
      this.scaled.height = height;
      this.textureWidth = 0;
      this.textureHeight = 0;
    }
    this.gl?.viewport(0, 0, width, height);
  }

  render(time: number, state: ShaderState) {
    const gl = this.gl;
    if (!gl || !this.active || !this.program || !this.texture) return;
    this.resize();
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    let upload: HTMLCanvasElement = this.source;
    if (this.scaledContext && (this.canvas.width !== this.source.width || this.canvas.height !== this.source.height)) {
      this.scaledContext.drawImage(this.source, 0, 0, this.canvas.width, this.canvas.height);
      upload = this.scaled;
    }
    if (this.textureWidth !== upload.width || this.textureHeight !== upload.height) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, upload);
      this.textureWidth = upload.width;
      this.textureHeight = upload.height;
    } else {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, upload);
    }
    gl.uniform1f(this.uniforms.uTime, time);
    gl.uniform2f(this.uniforms.uResolution, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.uniforms.uRain, state.rain);
    gl.uniform1f(this.uniforms.uWind, state.wind);
    gl.uniform1f(this.uniforms.uLightning, state.lightning);
    gl.uniform1f(this.uniforms.uGrain, state.grain);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
