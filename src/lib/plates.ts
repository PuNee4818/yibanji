/**
 * 版画插图：全部由几何形状生成，只用两种墨（墨色 + 朱砂）。
 * 每幅画都以 800×800 构图，外层用 preserveAspectRatio="xMidYMid slice" 裁切。
 */

export type PlateName =
  | 'ridge'
  | 'stair'
  | 'window'
  | 'orbit'
  | 'verse'
  | 'maze'
  | 'eclipse'
  | 'ladder'
  | 'field'
  | 'arc';

const ink = 'var(--ink)';
const accent = 'var(--accent)';
const paper = 'var(--bg-deep)';

const sky = `<rect width="800" height="800" fill="${paper}"/>`;

const plates: Record<PlateName, string> = {
  /* 封面：日轮与山脊 */
  ridge: `${sky}
    <g stroke="${ink}" stroke-width="1.4" opacity=".22">
      <path d="M0 88h800M0 124h800M0 160h800"/>
    </g>
    <circle cx="512" cy="356" r="182" fill="${accent}"/>
    <path d="M0 468 118 420 234 452 356 406 486 448 606 418 730 454 800 432" fill="none" stroke="${ink}" stroke-width="2.2" opacity=".9"/>
    <path d="M0 552 112 512 248 548 388 504 520 546 646 516 800 556" fill="none" stroke="${ink}" stroke-width="1.6" opacity=".5"/>
    <path d="M0 676C168 636 300 696 468 660S700 620 800 652V800H0Z" fill="${ink}"/>
    <path d="M512 486v30" stroke="${ink}" stroke-width="5" stroke-linecap="round"/>`,

  /* 天井：仰视的圆窗与旋梯 */
  stair: `${sky}
    <g fill="none" stroke="${ink}">
      <circle cx="400" cy="392" r="272" stroke-width="1.8" opacity=".85"/>
      <circle cx="400" cy="392" r="212" stroke-width="1.4" opacity=".55"/>
      <circle cx="400" cy="392" r="152" stroke-width="1.4" opacity=".38"/>
      <circle cx="400" cy="392" r="92" stroke-width="1.4" opacity=".25"/>
    </g>
    <g stroke="${ink}" stroke-width="1.2" opacity=".55">
      ${Array.from({ length: 16 }, (_, i) => {
        const a = (i * 22.5 * Math.PI) / 180;
        const x1 = 400 + Math.cos(a) * 92;
        const y1 = 392 + Math.sin(a) * 92;
        const x2 = 400 + Math.cos(a) * 272;
        const y2 = 392 + Math.sin(a) * 272;
        return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}"/>`;
      }).join('')}
    </g>
    <path d="M400 120A272 272 0 0 1 672 392L612 392A212 212 0 0 0 400 180Z" fill="${accent}"/>
    <circle cx="400" cy="392" r="34" fill="${ink}"/>`,

  /* 故园：一排窗 */
  window: `${sky}
    <g stroke="${ink}" stroke-width="1.6" fill="none">
      <rect x="112" y="150" width="576" height="500"/>
      <path d="M112 316h576M112 482h576M304 150v500M496 150v500"/>
    </g>
    <rect x="304" y="316" width="192" height="166" fill="${accent}" opacity=".92"/>
    <rect x="112" y="650" width="576" height="10" fill="${ink}"/>
    <g stroke="${ink}" stroke-width="1.2" opacity=".35">
      <path d="M160 700v44M240 700v64M320 700v44M400 700v74M480 700v44M560 700v64M640 700v44"/>
    </g>`,

  /* 迷梦：轨道 */
  orbit: `${sky}
    <g fill="none" stroke="${ink}" stroke-width="1.6">
      <ellipse cx="400" cy="400" rx="300" ry="300" opacity=".75"/>
      <ellipse cx="400" cy="400" rx="300" ry="150" transform="rotate(-24 400 400)" opacity=".5"/>
      <ellipse cx="400" cy="400" rx="150" ry="300" transform="rotate(24 400 400)" opacity=".5"/>
    </g>
    <circle cx="400" cy="400" r="86" fill="${ink}"/>
    <circle cx="400" cy="400" r="34" fill="${accent}"/>
    <circle cx="640" cy="286" r="12" fill="${accent}"/>
    <circle cx="196" cy="524" r="7" fill="${ink}"/>
    <circle cx="512" cy="640" r="5" fill="${ink}" opacity=".6"/>`,

  /* 诗笺：竖排的诗行 */
  verse: `${sky}
    <g fill="${ink}">
      <rect x="128" y="150" width="10" height="486"/>
      <rect x="200" y="214" width="10" height="358"/>
      <rect x="272" y="150" width="10" height="422"/>
      <rect x="344" y="270" width="10" height="286"/>
      <rect x="416" y="150" width="10" height="500"/>
      <rect x="488" y="238" width="10" height="310"/>
      <rect x="560" y="150" width="10" height="392"/>
    </g>
    <rect x="632" y="150" width="10" height="212" fill="${accent}"/>
    <rect x="128" y="664" width="514" height="1.5" fill="${ink}" opacity=".45"/>`,

  /* 志异：一条走不通的路 */
  maze: `${sky}
    <g fill="none" stroke="${ink}" stroke-width="2">
      <path d="M120 120h560v560H120Z" opacity=".9"/>
      <path d="M196 196h408v408H268V364h260" opacity=".7"/>
      <path d="M344 532v-160" opacity=".7"/>
    </g>
    <circle cx="376" cy="364" r="13" fill="${accent}"/>`,

  /* 天外：蚀 */
  eclipse: `${sky}
    <circle cx="380" cy="380" r="230" fill="${accent}"/>
    <circle cx="470" cy="336" r="230" fill="${paper}"/>
    <circle cx="470" cy="336" r="230" fill="none" stroke="${ink}" stroke-width="1.5" opacity=".6"/>
    <g stroke="${ink}" stroke-width="1.5" opacity=".4">
      <path d="M96 668h608M96 700h430M96 732h520"/>
    </g>`,

  /* 剪刀：一线 */
  ladder: `${sky}
    <g stroke="${ink}" stroke-width="2">
      <path d="M180 680 620 120M300 700 700 210"/>
      <path d="M264 596h96M302 520h96M340 444h96M378 368h96M416 292h96M454 216h96"/>
    </g>
    <path d="M378 368h96" stroke="${accent}" stroke-width="8"/>
    <circle cx="200" cy="660" r="10" fill="${accent}"/>`,

  /* 笑谈：田垄 */
  field: `${sky}
    <g stroke="${ink}" stroke-width="1.4" opacity=".7">
      <path d="M120 200h560M120 260h420M120 320h480M120 380h340M120 440h520M120 500h400M120 560h460M120 620h300"/>
    </g>
    <rect x="600" y="176" width="80" height="80" fill="${accent}"/>
    <rect x="120" y="660" width="560" height="80" fill="${ink}" opacity=".12"/>`,

  /* 卷末：合拢的弧 */
  arc: `${sky}
    <g fill="none" stroke="${ink}" stroke-width="2">
      <path d="M120 640a400 400 0 0 1 560 0" opacity=".9"/>
      <path d="M200 640a320 320 0 0 1 400 0" opacity=".55"/>
      <path d="M280 640a240 240 0 0 1 240 0" opacity=".35"/>
      <path d="M360 640a160 160 0 0 1 80 0" opacity=".2"/>
    </g>
    <circle cx="400" cy="640" r="26" fill="${accent}"/>
    <path d="M120 700h560" stroke="${ink}" stroke-width="1.5" opacity=".5"/>`,
};

export function plate(name: PlateName): string {
  return plates[name];
}

export const volumePlates: Record<string, PlateName> = {
  卷首: 'ridge',
  故园: 'window',
  笑谈: 'field',
  诗笺: 'verse',
  志异: 'maze',
  迷梦: 'orbit',
  天外: 'eclipse',
  剪刀: 'ladder',
  卷末: 'arc',
};
