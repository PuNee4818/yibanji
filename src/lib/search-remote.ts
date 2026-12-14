import { submissionGenres, submissionUrl, type Submission } from '../lib/submissions';
import { discussionUrl, type Discussion } from '../lib/discussion';
import { supabase } from './supabase';
import type { Result } from './search';
function pattern(query: string) {
  return '%' + query.replace(/[\\%_]/g, (c) => '\\' + c) + '%';
}

interface Query {
  source: string;
  query: string;
  genre: string;
  page: number;
  signal: AbortSignal;
}
export async function searchRemote({ source, query, genre, page, signal }: Query) {
  const results: Result[] = [];
  const errors: string[] = [];
  let remoteMore = false;
  const pending: Promise<void>[] = [];
  const start = page * 20;
  if (['all', 'submissions'].includes(source))
    pending.push(
      (async () => {
        const { data, error } = await supabase
          .rpc('submission_feed', {
            p_query: query,
            p_genre: genre,
            p_page: page,
          })
          .abortSignal(signal);
        if (error) throw new Error('投稿作品暂时不可用');

        remoteMore ||= data.length === 20;
        for (const row of data as Submission[])
          results.push({
            key: 'submission:' + row.id,
            title: row.title,
            meta: '投稿 · ' + row.display_name + ' · ' + submissionGenres[row.genre],
            text: row.summary,
            href: submissionUrl(row.id),
            preview: [row.summary],
          });
      })(),
    );
  if (['all', 'community'].includes(source))
    pending.push(
      (async () => {
        const active = await supabase
          .from('articles')
          .select('id')
          .eq('active', true)
          .abortSignal(signal);
        if (active.error) throw new Error('社区讨论暂时不可用');
        const ids = active.data
          .map((a) => String(a.id))
          .filter((id) => /^[a-zA-Z0-9_-]+$/.test(id));
        let req = supabase
          .from('discussion_items')
          .select('kind,id,target,content,display_name,username,created_at,title,topic')
          .eq('status', 'visible')
          .in('kind', ['article', 'post']);
        req = ids.length
          ? req.or('target.is.null,target.in.(' + ids.join(',') + ')')
          : req.is('target', null);
        for (const word of query.split(/\s+/)) req = req.ilike('search_text', pattern(word));
        const { data, error } = await req
          .order('created_at', { ascending: false })
          .order('id')
          .range(start, start + 19)
          .abortSignal(signal);
        if (error) throw new Error('社区讨论暂时不可用');

        remoteMore ||= data.length === 20;
        for (const row of data) {
          const value = row as Discussion;
          results.push({
            key: row.kind + ':' + row.id,
            title:
              row.kind === 'post'
                ? row.title || row.display_name + '的帖子'
                : row.display_name + '的文章评论',
            meta: '社区 · ' + new Date(row.created_at).toLocaleDateString('zh-CN'),
            text: row.content.slice(0, 160),
            href: discussionUrl(value),
            preview: [row.content],
          });
        }
      })(),
    );
  if (['all', 'people'].includes(source))
    pending.push(
      (async () => {
        const output = await Promise.all(
          ['display_name', 'username'].map((field) =>
            supabase
              .from('profiles')
              .select('username,display_name,bio')
              .ilike(field, pattern(query))
              .order('username')
              .range(start, start + 19)
              .abortSignal(signal),
          ),
        );
        if (output.every((r) => r.error)) throw new Error('书友资料暂时不可用');

        for (const r of output) {
          if (r.error) {
            errors.push('部分书友资料暂时不可用');
            continue;
          }
          remoteMore ||= r.data.length === 20;
          for (const row of r.data)
            results.push({
              key: 'person:' + row.username,
              title: row.display_name,
              meta: '书友 · @' + row.username,
              text: row.bio || '这位书友还没有写下简介。',
              href: '/u/' + encodeURIComponent(row.username) + '/',
              preview: [row.bio || '这位书友还没有写下简介。'],
            });
        }
      })(),
    );
  const settled = await Promise.allSettled(pending);

  for (const item of settled)
    if (item.status === 'rejected')
      errors.push(item.reason instanceof Error ? item.reason.message : '部分来源暂时不可用');

  return { results, errors, remoteMore };
}
