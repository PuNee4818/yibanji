export const tabs = {
  users: '用户管理',
  pending: '待处理举报',
  posts: '动态',
  comments: '评论',
  resolved: '已处理举报',
  audit: '操作日志',
};
export type Tab = keyof typeof tabs;
export const names: Record<string, string> = {
  normal: '正常',
  restricted: '限制互动',
  suspended: '暂停互动',
  visible: '公开',
  hidden: '已隐藏',
  spam: '垃圾内容',
  deleted: '已删除',
  pending: '待处理',
  resolved: '已处理',
  dismissed: '已驳回',
  profile: '用户',
  community_post: '动态',
  community_post_comment: '动态评论',
  comment: '文章评论',
  article: '文章评论',
  post_comment: '动态评论',
  post: '动态',
  admin: '管理员',
  verified: '认证作者',
  today: '今日注册',
  author_verification: '作者认证',
  author_verified: '作者认证',
  economy_adjustment: '资产调整',
  admin_grant: '授予管理权限',
  admin_revoke: '撤销管理权限',
};
export const actions: Record<string, string> = {
  normal: '恢复正常',
  restricted: '限制互动',
  suspended: '暂停互动',
  visible: '恢复显示',
  hidden: '隐藏内容',
  spam: '标记垃圾内容',
  dismiss: '驳回举报',
  verify: '认证作者 / 关联署名',
  unverify: '取消作者认证',
  adjust: '调整资产',
};
const content = ['visible', 'hidden', 'spam', 'deleted'];
const kinds = ['profile', 'community_post', 'comment', 'community_post_comment'];
export const filters: Record<Tab, string[]> = {
  users: ['today', 'normal', 'restricted', 'suspended', 'verified', 'admin'],
  posts: content,
  comments: [...content, 'article', 'post_comment'],
  pending: kinds,
  resolved: ['resolved', 'dismissed', ...kinds],
  audit: ['economy_adjustment', 'author_verification', ...kinds],
};
export const hints: Record<Tab, string> = {
  users: '昵称、@用户名、文集署名或用户 ID',
  pending: '举报理由、当事人、内容或 ID',
  resolved: '处理说明、举报理由、当事人或 ID',
  posts: '标题、正文、作者或 ID',
  comments: '评论、来源、作者或 ID',
  audit: '管理员、用户、处理原因或 ID',
};
export interface Entry {
  id: string;
  created_at: string;
  updated_at?: string;
  status?: string;
  username?: string;
  display_name?: string;
  bio?: string;
  is_admin?: boolean;
  author_verified?: boolean;
  byline?: string;
  level?: number;
  egg_balance?: number;
  exp?: number;
  following_count?: number;
  follower_count?: number;
  last_checkin?: string;
  post_count?: number;
  comment_count?: number;
  works?: number;
  kind?: 'post' | 'article' | 'post_comment';
  target?: string;
  title?: string;
  topic?: string;
  context_title?: string;
  user_id?: string;
  content?: string;
  like_count?: number;
  reply_count?: number;
  parent_id?: string;
  target_kind?: string;
  target_id?: string;
  subject?: Entry | null;
  reporter?: string;
  reporter_id?: string;
  reason?: string;
  resolver?: string;
  resolved_by?: string;
  resolution?: string;
  resolved_at?: string;
  target_content?: string;
  action?: string;
  actor?: string;
  admin_id?: string;
  eggs?: number;
  verified?: boolean;
}
export interface Query {
  tab: Tab;
  query: string;
  filter: string;
  page: number;
  oldest: boolean;
}
export interface Result {
  rows: Entry[];
  total: number;
  stats?: Record<string, number>;
  legacyNext?: boolean;
}
export function kindOf(r: Entry) {
  return (
    r.target_kind ??
    (r.kind === 'article'
      ? 'comment'
      : r.kind === 'post'
        ? 'community_post'
        : r.kind === 'post_comment'
          ? 'community_post_comment'
          : 'profile')
  );
}
export const label = (key?: string) => (key ? (names[key] ?? key) : '—');
export const actionLabel = (key: string) => actions[key] ?? label(key);
export const byUser = (r: Entry) =>
  r.username ? `${r.display_name} · @${r.username}` : (r.user_id ?? r.target_id ?? r.id);
export const signed = (n: number) => (n > 0 ? '+' + n : String(n));
const clock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai',
  dateStyle: 'short',
  timeStyle: 'medium',
});
export const dateTime = (date?: string) => (date ? clock.format(new Date(date)) : '—');
export const select = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string | number,
  css?: string,
) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = String(text);
  if (css) node.className = css;
  return node;
}
