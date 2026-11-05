/*
 * 「纸本 · 玻璃」的运行时部分。
 * 只做三件浏览器自己做不到的事：判断折射能不能用、把滚动位置变成刊头状态、
 * 让高光和视差跟着指针与滚动走。全部可降级，关掉 JS 页面依然完整。
 */

const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- 折射能力探测 ---------- */
// 位移贴图要写进 backdrop-filter 的 url()，只在能吃下这个函数列表的引擎里开。
if (CSS.supports('backdrop-filter', 'blur(4px) url(#yb-refract)')) {
  root.dataset.refract = '';
}

/* ---------- 刊头：滚动即玻璃 ---------- */
const header = document.querySelector<HTMLElement>('.site-header');
if (header) {
  let ticking = false;
  let stuck = false;
  const sync = () => {
    ticking = false;
    const next = window.scrollY > 8;
    if (next === stuck) return;
    stuck = next;
    if (stuck) root.dataset.stuck = '';
    else delete root.dataset.stuck;
  };
  sync();
  addEventListener(
    'scroll',
    () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(sync);
    },
    { passive: true },
  );
}

/* ---------- 镜面高光：光跟着手走 ---------- */
const specular = document.querySelectorAll<HTMLElement>('.glass[data-specular], .button');
if (specular.length && matchMedia('(hover: hover) and (pointer: fine)').matches) {
  for (const surface of specular) {
    let frame = 0;
    surface.addEventListener(
      'pointermove',
      (event) => {
        if (frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          const box = surface.getBoundingClientRect();
          surface.style.setProperty('--mx', `${((event.clientX - box.left) / box.width) * 100}%`);
          surface.style.setProperty('--my', `${((event.clientY - box.top) / box.height) * 100}%`);
        });
      },
      { passive: true },
    );
    surface.addEventListener('pointerleave', () => {
      surface.style.removeProperty('--mx');
      surface.style.removeProperty('--my');
    });
  }
}

/* ---------- 视差：插图比正文慢半拍 ---------- */
const parallax = [...document.querySelectorAll<HTMLElement>('[data-parallax]')];
if (parallax.length && !reduced.matches) {
  let queued = false;
  const drift = () => {
    queued = false;
    for (const el of parallax) {
      const box = el.getBoundingClientRect();
      if (box.bottom < -200 || box.top > innerHeight + 200) continue;
      // 以视口中线为原点，行程控制在 ±18px —— 再多就变成「漂浮特效」了
      const progress = (box.top + box.height / 2 - innerHeight / 2) / innerHeight;
      const depth = Number(el.dataset.parallax) || 18;
      el.style.setProperty('--drift', `${(-progress * depth).toFixed(2)}px`);
    }
  };
  drift();
  addEventListener(
    'scroll',
    () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(drift);
    },
    { passive: true },
  );
}
