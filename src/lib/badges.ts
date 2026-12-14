import { levelNames, levelDescriptions, normalizedLevel } from './growth';

export const badgeLimit = 3;
export const tiers = ['常品', '佳品', '珍品', '绝品'] as const;
export interface Identity {
  level?: number | null;
  author_verified?: boolean;
  display_badges?: string[] | null;
  featured_achievement?: string | null;
}
const icons = {
  quill: 'M3 21 16 8M6 18C4 8 13 3 21 3c0 5-1 8-4 11h-5l2 2c-2 2-5 3-8 2Z',
  verified: 'm12 2 9 4v6q-1 7-9 10-8-3-9-10V6ZM8 12l3 3 5-6',
  book: 'M12 7Q7 4 2 5v13q5-1 10 2 5-3 10-2V5q-5-1-10 2v13',
  bookmark: 'M5 3h14v18l-7-5-7 5z',
  calendar: 'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4m-7 8 2 2 4-4',
  pen: 'm3 21 3-9 9-9 6 6-9 9ZM12 6l6 6M6 12l6 6',
  chat: 'M3 4h18v13H10l-6 4v-4H3ZM7 9h10M7 13h6',
  heart: 'M12 21C9 18 2 13 2 8c0-6 7-7 10-2 3-5 10-4 10 2 0 5-7 10-10 13Z',
  moon: 'M21 14A10 10 0 0 1 10 3a9 9 0 1 0 11 11Z',
  egg: 'M19 14a7 7 0 1 1-14 0C5 9 9 2 12 2s7 7 7 12ZM6 12l4 2 4-4 4 2',
  star: 'M12 2Q12 12 2 12q10 0 10 10 0-10 10-10Q12 12 12 2Z',
  pages: 'M3 6l9-4 9 4-9 4zM3 12l9 4 9-4M3 18l9 4 9-4',
};
type Mark = [name: string, tier: 0 | 1 | 2 | 3, icon: keyof typeof icons];
const catalog = new Map<string, Mark>([
  ['member', ['新书友', 0, 'quill']],
  ['verified', ['认证作者', 3, 'verified']],
  ['first_checkin', ['初次赴约', 0, 'calendar']],
  ['read1', ['开卷', 0, 'book']],
  ['bookmark1', ['折角', 0, 'bookmark']],
  ['like1', ['会心', 0, 'heart']],
  ['visit1', ['串门', 0, 'chat']],
  ['comment1', ['初有回声', 0, 'pen']],
  ['egg1', ['破壳一刻', 0, 'egg']],
  ['read3', ['三两页', 1, 'pages']],
  ['streak7', ['七日不辍', 1, 'calendar']],
  ['read10', ['翻页之间', 1, 'book']],
  ['like10', ['十次共鸣', 1, 'heart']],
  ['visit30', ['常来坐坐', 1, 'chat']],
  ['bookmark20', ['夹页藏珍', 2, 'bookmark']],
  ['comment20', ['纸上相逢', 2, 'pen']],
  ['streak30', ['月下常客', 2, 'moon']],
  ['egg50', ['有话直说', 2, 'egg']],
  ['read100', ['常驻书房', 2, 'pages']],
  ['streak100', ['百日读者', 3, 'calendar']],
  ['egg500', ['满纸飞蛋', 3, 'egg']],
  ['read365', ['岁岁开卷', 3, 'star']],
]);

export const badgeIds = Array.from(catalog.keys());

export function badgeInfo(id: string, value = 1) {
  const i = normalizedLevel(value) - 1;
  const mark: Mark | undefined =
    id === 'level'
      ? [
          ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ'][i] + ' ' + levelNames[i],
          ([0, 0, 1, 1, 2, 3] as const)[i]!,
          'book',
        ]
      : catalog.get(id);
  if (!mark) return;
  const [name, tier, key] = mark;
  const title =
    id === 'level' ? levelDescriptions[i] : id === 'verified' ? '作者身份已由一班集确认' : name;
  return { id, name, tier, icon: icons[key], title, level: i + 1 };
}
export function displayed(row: Identity) {
  const ids = row.display_badges ?? ['level', 'verified', row.featured_achievement];
  return [...new Set(ids)]
    .filter(
      (id): id is string => !!id && (id !== 'verified' || !!row.author_verified) && !!badgeInfo(id),
    )
    .slice(0, badgeLimit);
}

// SSR and client use the same template. All interpolated strings come from the
// static catalog above. Never interpolate an author name or API description here.
export function badgeHTML(id: string, value = 1) {
  const badge = badgeInfo(id, value);
  if (!badge) return '';
  const { name, tier, icon, title, level } = badge;
  const kind = id === 'level' ? 'level-badge' : id === 'verified' ? 'author-badge' : '';
  const detail =
    id === 'level'
      ? ' data-level="' + level + '" aria-label="等级 ' + level + '，' + levelNames[level - 1] + '"'
      : '';
  return `<span class="insignia ${kind}" data-badge="${id}" data-tier="${tier}" title="${tiers[tier]} · ${title}"${detail}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icon}"/></svg>${name}</span>`;
}
export function makeBadge(id: string, level = 1) {
  const template = document.createElement('template');
  template.innerHTML = badgeHTML(id, level);
  return template.content.firstElementChild as HTMLSpanElement;
}
export const levelBadge = (level: number) => makeBadge('level', level);
export function appendBadges(target: Element, row: Identity) {
  const ids = displayed(row);
  if (!ids.length) return;
  const group = document.createElement('span');
  group.className = 'badge-strip';
  group.append(...ids.map((id) => makeBadge(id, row.level ?? 1)));
  target.append(group);
}
