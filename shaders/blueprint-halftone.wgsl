struct Params {
  time: f32,
  texel: vec2f,
}

@group(0) @binding(0) var<uniform> params: Params;

@fragment fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let t = params.time;
  let gridUv = uv * vec2f(18.0, 12.0) + vec2f(sin(t * 0.15) * 0.4, t * 0.08);
  let grid = abs(fract(gridUv) - 0.5);
  let line = 1.0 - smoothstep(0.46, 0.5, min(grid.x, grid.y));
  let drift = uv + vec2f(sin(t * 0.2 + uv.y * 4.0) * 0.02, cos(t * 0.17 + uv.x * 3.0) * 0.02);
  let dots = length(fract(drift * 42.0) - 0.5);
  let halftone = 1.0 - smoothstep(0.12, 0.28, dots);
  let ink = vec3f(0.12, 0.16, 0.28);
  let paper = vec3f(0.96, 0.94, 0.88);
  let pear = vec3f(0.86, 0.92, 0.28);
  let mixAmt = clamp(line * 0.35 + halftone * 0.18, 0.0, 0.55);
  let color = mix(paper, mix(ink, pear, 0.25), mixAmt);
  return vec4f(color, 0.42);
}
