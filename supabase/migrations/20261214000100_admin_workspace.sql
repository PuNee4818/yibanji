-- Search and paginate on the server. No access to private tables is granted to clients.
create view app_private.admin_discussions as
select d.id,d.kind,d.user_id,d.username,d.display_name,d.status,d.content,d.created_at,d.updated_at,
       d.target,d.parent_id,d.like_count,d.reply_count,d.level,d.author_verified,
       post.title,post.topic,coalesce(parent.title,article.title) as context_title,
       case d.kind when 'article' then 'comment' when 'post' then 'community_post'
         else 'community_post_comment' end as target_kind
from public.discussion_items d
left join public.community_posts post on d.kind='post' and post.id=d.id
left join public.community_posts parent on d.kind='post_comment' and parent.id::text=d.target
left join public.articles article on d.kind<>'post_comment' and article.id=d.target;
revoke all on app_private.admin_discussions from public,anon,authenticated;

create function public.admin_workspace(
  p_tab text default 'users',p_query text default '',p_filter text default '',
  p_page integer default 0,p_oldest boolean default false
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  q text:=lower(trim(p_query));
  day_start timestamptz;
  stats jsonb;
begin
  perform app_private.require_admin();
  if p_tab is null or p_tab not in ('users','posts','comments','pending','resolved','audit')
    or p_page is null or p_page not between 0 and 1000000 or p_oldest is null
    or q is null or length(q)>120 or p_filter is null or length(p_filter)>40
    then raise exception 'INVALID_FILTER' using errcode='22023'; end if;
  select app_private.today()::timestamp at time zone timezone into day_start from app_private.site_config where id;
  select jsonb_build_object(
    'users',count(*),'today',count(*) filter(where created_at>=day_start),
    'pending',(select count(*) from public.reports where status='pending'),
    'posts',(select count(*) from public.community_posts),
    'comments',(select count(*) from public.discussion_items where kind<>'post')
  ) into stats from public.profiles;

  -- Keep only matching keys in the sort. Fetch balances, counts and full text for the requested page.
  return (
    with matches as (
      select p.id,p.created_at, 'profile' as kind
      from public.profiles p join app_private.account_states s on s.user_id=p.id
      where p_tab='users'
        and (p_filter='' or p_filter=s.status or (p_filter='today' and p.created_at>=day_start)
          or (p_filter='admin' and s.is_admin) or (p_filter='verified' and p.author_verified))
        and (q='' or strpos(lower(concat_ws(' ',p.id,'@'||p.username,p.display_name)),q)>0
          or exists(select 1 from public.catalog_authors c where c.user_id=p.id and strpos(lower(c.name),q)>0))
      union all
      select d.id,d.created_at,d.kind from app_private.admin_discussions d
      where ((p_tab='posts' and d.kind='post') or (p_tab='comments' and d.kind<>'post'))
        and (p_filter='' or p_filter=d.status or p_filter=d.kind)
        and (q='' or strpos(lower(concat_ws(' ',d.id,d.user_id,'@'||d.username,d.display_name,
              d.title,d.topic,d.content,d.context_title,d.target)),q)>0)
      union all
      select r.id,r.created_at,'report' from public.reports r
      join public.profiles sender on sender.id=r.reporter_id
      left join public.profiles subject on r.target_kind='profile' and subject.id=r.target_id
      left join app_private.admin_discussions d on d.target_kind=r.target_kind and d.id=r.target_id
      where ((p_tab='pending' and r.status='pending') or (p_tab='resolved' and r.status<>'pending'))
        and (p_filter='' or p_filter=r.target_kind or p_filter=r.status)
        and (q='' or strpos(lower(concat_ws(' ',r.id,r.target_id,r.reason,r.resolution,
              sender.id,'@'||sender.username,sender.display_name,subject.display_name,'@'||subject.username,
              d.user_id,'@'||d.username,d.display_name,d.title,d.content)),q)>0)
      union all
      select a.id,a.created_at,'audit' from app_private.moderation_audit a
      left join public.profiles actor on actor.id=a.admin_id
      left join public.profiles subject on a.target_kind='profile' and subject.id::text=a.target_id
      where p_tab='audit' and (p_filter='' or p_filter=a.action or p_filter=a.target_kind)
        and (q='' or strpos(lower(concat_ws(' ',a.id,a.admin_id,actor.display_name,'@'||actor.username,
          a.target_id,subject.display_name,'@'||subject.username,a.reason,a.action)),q)>0)
    ), page as (
      select * from matches
      order by case when p_oldest then created_at end asc,created_at desc,id desc,kind
      limit 20 offset 20*p_page
    )
    select jsonb_build_object('stats',stats,'total',(select count(*) from matches),
      'rows',coalesce(jsonb_agg(
        case m.kind
        when 'profile' then (
          select jsonb_build_object('id',p.id,'username',p.username,'display_name',p.display_name,
            'status',s.status,'is_admin',s.is_admin,'author_verified',p.author_verified,
            'created_at',p.created_at,'updated_at',p.updated_at,'bio',p.bio,'level',g.level,
            'exp',g.exp,'egg_balance',w.egg_balance,'following_count',p.following_count,
            'follower_count',p.follower_count,'last_checkin',(select max(checkin_date) from public.daily_checkins where user_id=p.id),
            'post_count',(select count(*) from public.community_posts where user_id=p.id),
            'comment_count',(select count(*) from public.comments where user_id=p.id)
                          +(select count(*) from public.community_post_comments where user_id=p.id),
            'works',(select count(*) from public.submissions where user_id=p.id and status='published'),
            'byline',(select string_agg(name,'、' order by name) from public.catalog_authors where user_id=p.id))
          from public.profile_summaries p join app_private.account_states s on s.user_id=p.id
          left join public.user_progress g on g.user_id=p.id left join public.user_wallets w on w.user_id=p.id
          where p.id=m.id)
        when 'report' then (
          select to_jsonb(r)||jsonb_build_object(
            'reporter',sender.display_name||' · @'||sender.username,
            'resolver',actor.display_name||' · @'||actor.username,
            'subject',case when r.target_kind='profile' and p.id is not null then
              jsonb_build_object('id',p.id,'username',p.username,'display_name',p.display_name,
                'bio',p.bio,'status',s.status,'is_admin',s.is_admin,'created_at',p.created_at)
              else to_jsonb(d) end)
          from public.reports r join public.profiles sender on sender.id=r.reporter_id
          left join public.profiles actor on actor.id=r.resolved_by
          left join public.profiles p on r.target_kind='profile' and p.id=r.target_id
          left join app_private.account_states s on s.user_id=p.id
          left join app_private.admin_discussions d on d.target_kind=r.target_kind and d.id=r.target_id
          where r.id=m.id)
        when 'audit' then (
          select jsonb_build_object('id',a.id,'created_at',a.created_at,'target_kind',a.target_kind,
            'target_id',a.target_id,'action',a.action,'reason',a.reason,
            'actor',actor.display_name||' · @'||actor.username,'admin_id',a.admin_id,
            'display_name',p.display_name,'username',p.username,
            'eggs',a.payload->'eggs','exp',a.payload->'exp','verified',a.payload->'verified','byline',a.payload->'author')
          from app_private.moderation_audit a left join public.profiles actor on actor.id=a.admin_id
          left join public.profiles p on a.target_kind='profile' and p.id::text=a.target_id where a.id=m.id)
        else (select to_jsonb(d) from app_private.admin_discussions d where d.id=m.id and d.kind=m.kind)
        end order by case when p_oldest then m.created_at end asc,m.created_at desc,m.id desc,m.kind
      ),'[]'::jsonb)) from page m
  );
end $$;

-- Bind the existing username-based verification RPC to the account the operator inspected.
create function public.admin_verify_profile(p_id uuid,p_username text,p_verified boolean,p_reason text,p_key uuid,p_author text)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform app_private.require_admin();
  perform 1 from public.profiles where id=p_id and username=p_username for update;
  if not found then raise exception 'STALE_PROFILE'; end if;
  if p_author<>'' then perform 1 from public.catalog_authors where name=p_author for update; end if;
  perform public.set_author_verification(p_username,p_verified,p_reason,p_key,p_author);
end $$;

-- Reject a second decision even when two moderators had the same report open.
-- Raising here also rolls back the target update, notification and audit insert.
create function app_private.guard_report_resolution() returns trigger language plpgsql set search_path='' as $$
begin
  if old.status<>'pending' then raise exception 'REPORT_ALREADY_RESOLVED'; end if;
  return new;
end $$;
create trigger guard_report_resolution before update of status on public.reports
  for each row execute function app_private.guard_report_resolution();
revoke all on function app_private.guard_report_resolution() from public,anon,authenticated;
revoke all on function public.admin_workspace(text,text,text,integer,boolean),
  public.admin_verify_profile(uuid,text,boolean,text,uuid,text) from public,anon;
grant execute on function public.admin_workspace(text,text,text,integer,boolean),
  public.admin_verify_profile(uuid,text,boolean,text,uuid,text) to authenticated;
notify pgrst, 'reload schema';
