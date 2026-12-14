import { supabase, friendlyError } from '../../lib/supabase';
import { dateTime, type Entry, type Query, type Result } from './model';

export class AccessDenied extends Error {}
export function checkError(error: { code?: string; message: string } | null) {
  if (!error) return;
  const { message, code } = error;
  if (/ADMIN_REQUIRED|AUTH_REQUIRED|ACCOUNT_RESTRICTED|JWT/.test(message) || code === '42501')
    throw new AccessDenied('当前账号没有管理权限或登录已失效。');
  if (
    /REPORT_ALREADY_RESOLVED|STALE_PROFILE|TARGET_NOT_FOUND|REPORT_TARGET_MISMATCH|INVALID_ACTION/.test(
      message,
    )
  )
    throw new Error('记录已变更或无法处理，请关闭详情并刷新列表。');
  if (/INSUFFICIENT_EGGS|INVALID_ADJUSTMENT|user_progress_exp_check/.test(message))
    throw new Error('请核对调整金额，臭鸡蛋和墨迹余额不能低于零。');
  throw new Error(friendlyError(error));
}

// Deployments can upgrade the web application before applying the SQL migration.
// The old queue is page-scoped. Never present its counts as site-wide totals.
async function oldQueue({ tab, page, filter, query, oldest }: Query): Promise<Result> {
  if (tab === 'audit') return { rows: [], total: 0 };
  const { data, error } = await supabase.rpc('moderation_queue', { p_tab: tab, p_page: page });
  checkError(error);
  const rows = data as Entry[];
  if (rows.length && tab === 'users') {
    const ids = rows.map((r) => r.id);
    const [people, levels, authors] = await Promise.all([
      supabase
        .from('profile_summaries')
        .select(
          'id,username,display_name,created_at,updated_at,bio,author_verified,follower_count,following_count',
        )
        .in('id', ids),
      supabase.from('user_progress').select('user_id,level').in('user_id', ids),
      supabase.from('catalog_authors').select('name,user_id').in('user_id', ids),
    ]);
    checkError(people.error);
    for (const r of rows) {
      Object.assign(
        r,
        people.data?.find((p) => p.id === r.id),
      );
      r.level = levels.data?.find((p) => p.user_id === r.id)?.level;
      r.byline = authors.data
        ?.filter((p) => p.user_id === r.id)
        .map((p) => p.name)
        .join('、');
    }
  }
  const today = dateTime(new Date().toISOString()).slice(0, 10);
  const found = rows.filter(
    (r) =>
      (!filter ||
        [r.status, r.kind, r.target_kind].includes(filter) ||
        (filter === 'admin' && r.is_admin) ||
        (filter === 'verified' && r.author_verified) ||
        (filter === 'today' && dateTime(r.created_at).startsWith(today))) &&
      [
        r.id,
        r.username,
        r.byline,
        r.display_name,
        r.title,
        r.content,
        r.topic,
        r.user_id,
        r.reason,
        r.target_id,
        r.target_content,
        r.reporter_id,
        r.resolution,
      ]
        .join(' ')
        .toLowerCase()
        .includes(query.replace(/^@/, '').toLowerCase()),
  );
  return {
    rows: oldest ? found.reverse() : found,
    total: found.length,
    legacyNext: rows.length === 30 && page < 100,
  };
}

export async function loadRecords(state: Query): Promise<Result> {
  const { data, error } = await supabase.rpc('admin_workspace', {
    p_tab: state.tab,
    p_page: state.page,
    p_query: state.query,
    p_filter: state.filter,
    p_oldest: state.oldest,
  });
  if (error?.code === 'PGRST202') return oldQueue(state);
  checkError(error);
  return data as Result;
}
