import { readingUrl } from '../../lib/reading';
import { actionLabel, byUser, dateTime, el, label, signed, type Entry, type Tab } from './model';

function status(value: string | undefined) {
  const badge = el('span', label(value), 'desk-state');
  badge.dataset.state = value;
  return badge;
}
function pair(title: string, detail: string) {
  const div = el('span', undefined, 'desk-pair');
  div.append(el('strong', title), el('small', detail));
  return div;
}
function role(r: Entry) {
  return (
    [r.is_admin ? '管理员' : '', r.author_verified ? '认证作者' : ''].filter(Boolean).join(' · ') ||
    '普通书友'
  );
}
function subjectText(r: Entry) {
  return (
    r.subject?.title ||
    r.subject?.content ||
    r.subject?.display_name ||
    r.target_content ||
    '原记录已不存在'
  );
}
function heading(tab: Tab) {
  if (tab === 'users') return ['昵称与用户名', '身份与等级', '社区互动', '账号状态', '注册时间'];
  if (tab === 'posts' || tab === 'comments')
    return ['内容摘要', '发布者', '互动', '可见性', '发布时间'];
  if (tab === 'audit') return ['操作与原因', '操作人', '对象', '类型', '操作时间'];
  return ['举报原因与原文', '举报人', '举报对象', '处理状态', '举报时间'];
}
export function listRecords(tab: Tab, rows: Entry[], open: (r: Entry) => void) {
  const root = el('div');
  const head = el('div', undefined, 'desk-row desk-columns');
  head.setAttribute('aria-hidden', 'true');
  head.append(...heading(tab).map((s) => el('span', s)));
  root.append(head);
  for (const r of rows) {
    const b = el('button', undefined, 'desk-row desk-record');
    const when = dateTime(r.created_at);
    const stamp = pair(when.slice(0, 10), when.slice(11));
    stamp.classList.add('desk-stamp');
    if (tab === 'users') {
      const person = el('span', undefined, 'desk-person');
      const avatar = el('span', Array.from(r.display_name ?? '')[0] || '读', 'desk-initial');
      avatar.setAttribute('aria-hidden', 'true');
      person.append(avatar, pair(r.display_name ?? '—', '@' + r.username));
      b.append(
        person,
        pair(role(r), r.level ? 'Lv. ' + r.level : ''),
        pair(
          r.post_count != null
            ? `${r.post_count} 动态 · ${r.comment_count} 评论`
            : `${r.following_count ?? '—'} 关注`,
          `${r.follower_count ?? '—'} 粉丝`,
        ),
        status(r.status),
      );
    } else if (tab === 'posts' || tab === 'comments') {
      b.append(
        pair(
          r.title || r.content || '无正文',
          r.title
            ? (r.content ?? '')
            : [label(r.kind), r.context_title].filter(Boolean).join(' · '),
        ),
        pair(r.display_name ?? '—', '@' + r.username),
        pair(`${r.like_count} 赞`, `${r.reply_count} 回复`),
        status(r.status),
      );
    } else if (tab === 'audit' && r.action) {
      b.append(
        pair(actionLabel(r.action), r.reason ?? ''),
        el('span', r.actor || '系统 / 原账号已注销'),
        el('span', r.username ? '@' + r.username : r.target_id),
        el('span', label(r.target_kind)),
      );
    } else {
      b.append(
        pair(r.reason ?? '', subjectText(r)),
        el('span', r.reporter ?? r.reporter_id),
        pair(label(r.target_kind), r.subject?.display_name ?? r.target_id ?? ''),
        status(r.status),
      );
    }
    b.append(stamp, el('span', tab === 'pending' ? '处理 →' : '详情 →', 'desk-open'));
    b.onclick = () => open(r);
    root.append(b);
  }
  return root;
}

type Jump = (tab: Tab, id: string) => void;
function link(name: string, href: string) {
  const a = el('a', name + ' ↗', 'link-btn');
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}
function source(r: Entry) {
  return r.kind === 'post'
    ? '/community/posts/' + r.id + '/'
    : (r.kind === 'article' ? readingUrl(r.target ?? '') : `/community/posts/${r.target}/`) +
        '#comment-' +
        r.id;
}
export function detail(r: Entry, tab: Tab, legacy: boolean, jump: Jump) {
  const root = el('div', undefined, 'desk-facts');
  const links = el('div', undefined, 'desk-links');
  function route(name: string, to: Tab, id?: string) {
    if (!id || legacy) return;
    const button = el('button', name, 'link-btn');
    button.onclick = () => jump(to, id);
    links.append(button);
  }
  function fact(name: string, value?: string | number | null) {
    if (value == null || value === '') return;
    const line = el('div', undefined, 'desk-fact');
    line.append(el('span', name), el('span', value));
    root.append(line);
  }
  function idLine(name: string, value: string) {
    const line = el('div', undefined, 'desk-id');
    const copy = el('button', '复制', 'link-btn');
    copy.setAttribute('aria-label', '复制' + name);
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(value);
        copy.textContent = '已复制';
      } catch {
        copy.textContent = '请手动复制';
      }
    };
    line.append(el('span', name), el('code', value), copy);
    root.append(line);
  }
  const header = (title: string) => root.append(el('h3', title));
  function content(item: Entry) {
    if (item.title) header(item.title);
    if (item.content) root.append(el('p', item.content, 'desk-text'));
    fact('发布者', byUser(item));
    fact('类型', [label(item.kind), item.topic].filter(Boolean).join(' · '));
    fact('来源', item.context_title || item.target);
    fact('互动', `${item.like_count} 赞 · ${item.reply_count} 回复`);
    fact('发布时间', dateTime(item.created_at));
    if (item.updated_at !== item.created_at) fact('更新时间', dateTime(item.updated_at));
    if (item.status === 'visible') links.append(link('查看原文', source(item)));
    route('管理发布者', 'users', item.user_id);
  }
  if (tab === 'users') {
    header(r.display_name ?? '—');
    fact('用户名', '@' + r.username);
    idLine('用户 ID', r.id);
    fact('账号身份', [role(r), r.level && 'Lv. ' + r.level].filter(Boolean).join(' · '));
    fact('关联署名', r.byline);
    fact('注册时间', dateTime(r.created_at));
    fact('资料更新', dateTime(r.updated_at));
    fact('个人简介', r.bio || '未填写');
    fact('社交', `${r.following_count ?? '—'} 关注 · ${r.follower_count ?? '—'} 粉丝`);
    if (!legacy) {
      fact('发表记录', `${r.post_count} 动态 · ${r.comment_count} 评论 · ${r.works} 篇已发布来稿`);
      fact('最近签到', r.last_checkin || '暂无签到');
      fact('当前资产', `${r.egg_balance} 枚臭鸡蛋 · ${r.exp} 墨迹`);
    }
    links.append(link('公开主页', `/u/${encodeURIComponent(r.username!)}/`));
    route('查动态', 'posts', r.id);
    route('查评论', 'comments', r.id);
  } else if (tab === 'audit' && r.action) {
    header(actionLabel(r.action));
    fact('操作人', r.actor || '系统 / 原账号已注销');
    fact('操作时间', dateTime(r.created_at));
    fact('对象类型', label(r.target_kind));
    if (r.username) fact('账号', byUser(r));
    fact('处理原因', r.reason);
    if (r.eggs != null) fact('调整明细', `臭鸡蛋 ${signed(r.eggs)} · 墨迹 ${signed(r.exp ?? 0)}`);
    if (r.verified != null) fact('认证结果', r.verified ? '认证为作者' : '取消认证');
    fact('关联署名', r.byline);
    idLine('日志 ID', r.id);
    route(
      '查看对象',
      r.target_kind === 'profile'
        ? 'users'
        : r.target_kind === 'community_post'
          ? 'posts'
          : 'comments',
      r.target_id,
    );
  } else if (tab === 'pending' || tab === 'resolved') {
    header('举报原因');
    root.append(el('p', r.reason, 'desk-text'));
    fact('举报人', r.reporter ?? r.reporter_id);
    fact('举报时间', dateTime(r.created_at));
    idLine('举报 ID', r.id);
    if (tab === 'resolved') {
      fact('处理人', r.resolver ?? r.resolved_by);
      fact('处理时间', dateTime(r.resolved_at));
      fact('处理说明', r.resolution);
    }
    header('被举报的' + label(r.target_kind));
    if (r.subject) {
      fact('当前状态', label(r.subject.status));
      if (r.target_kind === 'profile') {
        fact('用户', byUser(r.subject));
        fact('简介', r.subject.bio || '未填写');
        route('管理用户', 'users', r.subject.id);
      } else content(r.subject);
    } else root.append(el('p', subjectText(r), 'desk-text'));
  } else content(r);
  if (tab !== 'users') idLine('对象 ID', r.target_id ?? r.id);
  if (tab !== 'audit') {
    root.prepend(status(r.status));
    route('操作记录', 'audit', r.target_id ?? r.id);
  }
  root.append(links);
  return root;
}
