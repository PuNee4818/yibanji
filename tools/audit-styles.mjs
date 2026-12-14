import fs from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';

const directory = 'src/styles';
const failures = [];
let rules = 0;

/** 递归收集样式文件（相对 src/styles 的 posix 路径）。 */
function collect(dir) {
  const out = [];
  for (const entry of fs.readdirSync(path.join(directory, dir), { withFileTypes: true })) {
    const rel = dir ? dir + '/' + entry.name : entry.name;
    if (entry.isDirectory()) out.push(...collect(rel));
    else if (entry.name.endsWith('.css') && rel !== 'global.css') out.push(rel);
  }
  return out;
}

// Read layer declarations from both the shared sheet and route bundles.
const styles = collect('');
const layerOf = new Map();
for (const file of ['global.css', ...styles]) {
  const css = fs.readFileSync(path.join(directory, file), 'utf8');
  for (const [, target, layer] of css.matchAll(/@import\s+['"](.+?)['"]\s+layer\((\w+)\)/g)) {
    layerOf.set(path.posix.join(path.posix.dirname(file), target), layer);
  }
}
const crossFile = new Map();

for (const file of styles) {
  const css = fs.readFileSync(path.join(directory, file), 'utf8');
  const root = postcss.parse(css, { from: file });
  const fileLayer = layerOf.get(file) ?? '(none)';
  const seen = new Map();
  root.walkRules((rule) => {
    if (rule.parent.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
    rules++;
    const parents = [];
    let layer = fileLayer;
    let parent = rule.parent;
    while (parent && parent.type !== 'root') {
      if (parent.type === 'atrule' && parent.name === 'layer') layer = parent.params;
      else if (parent.type === 'atrule') parents.unshift('@' + parent.name + ' ' + parent.params);
      parent = parent.parent;
    }
    const scope = layer + (parents.length ? ' / ' + parents.join(' / ') : '');
    // A shared base group followed by disjoint properties is not an override.
    // Detect repeated blocks and repeated selector/property pairs instead.
    const blockKey = scope + ' :: ' + rule.selector;
    if (seen.has('block:' + blockKey))
      failures.push(file + ': repeated rule block ' + rule.selector);
    seen.set('block:' + blockKey, true);
    for (const selector of rule.selectors ?? []) {
      rule.walkDecls((decl) => {
        const key = scope + ' :: ' + selector.trim() + ' :: ' + decl.prop;
        const previousFile = crossFile.get(key);
        if (previousFile && previousFile !== file)
          failures.push(
            file +
              ': cross-file override of ' +
              previousFile +
              ' / ' +
              selector +
              ' / ' +
              decl.prop,
          );
        crossFile.set(key, file);
        if (seen.has(key))
          failures.push(
            file + ': redundant override ' + selector + ' / ' + decl.prop + ' (' + scope + ')',
          );
        seen.set(key, true);
      });
    }
    const properties = new Set();
    rule.walkDecls((decl) => {
      if (properties.has(decl.prop))
        failures.push(file + ': duplicate property ' + decl.prop + ' in ' + rule.selector);
      properties.add(decl.prop);
      // reset 层的动效降级与 print 样式必须压过一切，白名单放行；
      // 其他 !important 需在同一规则上方写 /* audit-allow: 理由 */ 说明原因。
      const allowed = (node) => {
        const parent = node.parent;
        const index = parent.nodes.indexOf(node);
        const before = parent.nodes[index - 1];
        return before?.type === 'comment' && before.text.includes('audit-allow');
      };
      if (
        decl.important &&
        !['global.css', 'core/reset.css'].includes(file) &&
        !(file === 'pages/reader.css' && scope.endsWith('@media print')) &&
        !allowed(rule)
      )
        failures.push(file + ': unscoped !important');
    });
  });
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else
  console.log(
    'Style audit passed: ' +
      rules +
      ' rules; no repeated blocks, redundant same-scope/cross-file overrides, or duplicate declarations.',
  );
