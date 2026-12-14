import { lineWidth, section } from '../../lib/cover';

// Join all the ribbons into one strip. Duplicate the end vertices between
// ribbons so that the triangles joining two unrelated lines have zero area.
function mesh(volumes: number[], count: number) {
  const steps = 240;
  const sections = Array.from({ length: steps + 1 }, (_, i) => section((3 * i) / steps));
  const data = new Float32Array(count * (steps + 2) * 2 * 7);
  let offset = 0;
  let line = 0;
  volumes.forEach((size, volume) => {
    for (let i = 0; i < size; i++, line++) {
      function vertex(j: number, side: number) {
        data.set(sections[j]!, offset);
        data[offset + 4] = (line + side - (1 - lineWidth) / 2) / count;
        data[offset + 5] = j / steps;
        data[offset + 6] = volume;
        offset += 7;
      }
      vertex(0, 0);
      for (let j = 0; j <= steps; j++) {
        vertex(j, 0);
        vertex(j, 1);
      }
      vertex(steps, 1);
    }
  });
  return data;
}

export function createInk(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', {
    antialias: true,
    depth: false,
    powerPreference: 'low-power',
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) return null;
  const volumes = canvas.dataset.volumes!.split(',').map(Number);
  const count = volumes.reduce((sum, n) => sum + n, 0);
  const program = gl.createProgram();
  if (!program) return null;
  const attach = (type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) return;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  };

  attach(
    gl.VERTEX_SHADER,
    `#version 300 es
    layout(location=0) in vec4 edges;
    layout(location=1) in vec3 strand;
    uniform vec3 palette[${volumes.length}];
    uniform vec2 pointer, drag, lean;
    uniform float time, presence, scroll;
    out vec3 ink;
    out float stripe;
    void main() {
      float z = strand.x;
      float s = strand.y;
      vec2 p = mix(edges.xy, edges.zw, z);
      // The inner lines trail the outer ones as the cursor sweeps past.
      vec2 delta = p - pointer + drag * z;
      vec2 radius = delta / vec2(235., 178.);
      float nearMouse = presence * exp(-dot(radius, radius));
      float wave = 15. * s - time * 1.16 - 4. * scroll;
      float pulse = sin(wave + z * 10. + 0.8 * sin(6. * s + time * 0.73));
      float ripple = sin(26. * s - z * 16. - time * 1.65);
      // Bend the spacing coordinate itself, keeping both edges of a fine
      // line together even at the tight crossing at the top of the fold.
      float spacing = (0.018 + 0.033 * nearMouse) * pulse
                    + (0.006 + 0.010 * nearMouse) * ripple;
      vec2 shift = (edges.zw - edges.xy) * spacing;
      shift += vec2(6. * sin(wave * 0.62 + z * 3.), 7. * cos(wave * 0.74 - z * 2.));
      shift += nearMouse * (drag * 0.32 - delta * 0.15 + vec2(0., -26. + 9. * pulse));
      shift += lean * vec2(17. * sin(s * 7. - z * 1.6), 12. * cos(s * 9. + z * 2.));
      shift.x += scroll * (z - 0.5) * 67.;
      shift.y += scroll * 22. * sin(s * 9. + z * 3.);
      // Keep the printed margin clear as the curve passes under the buttons.
      shift.x *= 1. - smoothstep(820., 940., p.x);
      if (shift.y < 0.) shift.y *= smoothstep(0., 95., p.y);
      shift.y *= 1. - 0.82 * smoothstep(525., 662., p.y);
      p += shift;
      ink = palette[int(strand.z)];
      stripe = z * ${count}.0;
      // Match the canvas overscan (1% horizontally and 6% vertically).
      gl_Position = vec4((p - vec2(150.,330.)) / vec2(765.,-369.6), 0., 1.);
    }`,
  );
  attach(
    gl.FRAGMENT_SHADER,
    `#version 300 es
    precision highp float;
    in vec3 ink;
    in float stripe;
    out vec4 color;
    // Integrate the ink coverage inside a pixel to avoid flicker where
    // several lines converge into less than a pixel at the fold.
    const float width = ${lineWidth};
    float coverage(float u) { return floor(u) * width + min(fract(u), width); }
    void main() {
      float span = max(length(vec2(dFdx(stripe), dFdy(stripe))), 0.001);
      float alpha = (coverage(stripe + span * .5) - coverage(stripe - span * .5)) / span;
      alpha = mix(alpha, width, smoothstep(.48, 1., span));
      color = vec4(ink * alpha, alpha);
    }`,
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  const data = mesh(volumes, count);
  const vertices = data.length / 7;
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16);
  const location = (name: string) => gl.getUniformLocation(program, name);
  const palette = location('palette[0]');
  const pointer = location('pointer');
  const drag = location('drag');
  const lean = location('lean');
  const time = location('time');
  const presence = location('presence');
  const scroll = location('scroll');
  let theme: string | undefined;
  return {
    resize(width: number) {
      const pixels = Math.min(3072, Math.round(width * Math.min(devicePixelRatio, 2) * 1.02));
      const height = Math.round((pixels * 369.6) / 765);
      if (canvas.width === pixels && canvas.height === height) return;
      canvas.width = pixels;
      canvas.height = height;
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    draw(motion: {
      seconds: number;
      strength: number;
      scroll: number;
      px: number;
      py: number;
      dx: number;
      dy: number;
      x: number;
      y: number;
    }) {
      const current = document.documentElement.dataset.theme ?? 'light';
      if (theme !== current) {
        theme = current;
        const style = getComputedStyle(canvas);
        const colors = volumes.flatMap((_, i) => {
          const hex = style.getPropertyValue('--print-' + i).trim();
          const rgb = Number.parseInt(hex.slice(1), 16);
          return [rgb >> 16, (rgb >> 8) & 255, rgb & 255].map((v) => v / 255);
        });
        gl.uniform3fv(palette, colors);
      }
      gl.uniform1f(time, motion.seconds);
      gl.uniform1f(presence, motion.strength);
      gl.uniform1f(scroll, motion.scroll);
      gl.uniform2f(pointer, motion.px, motion.py);
      gl.uniform2f(drag, motion.dx, motion.dy);
      gl.uniform2f(lean, motion.x, motion.y);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, vertices);
    },
  };
}
