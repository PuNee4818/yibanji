-- NULL follows the default identity. An explicit empty array hides every badge.
alter table public.profiles add column display_badges text[]
  check (cardinality(display_badges) <= 3 and coalesce(array_ndims(display_badges),1) = 1);
update public.profiles p set display_badges =
  array_remove(array['level',case when p.author_verified then 'verified' end,p.featured_achievement],null)
where p.featured_achievement is not null;

insert into public.achievement_definitions(id,code,name,description,category,metric,target) values
 ('read1','read1','开卷','完成第一次有效阅读','reading','read',1),
 ('like1','like1','会心','首次为作品点赞','reading','like',1),
 ('bookmark1','bookmark1','折角','第一次收藏作品','reading','bookmark',1),
 ('visit1','visit1','串门','首次浏览社区帖子','discussion','community',1),
 ('read3','read3','三两页','累计有效阅读 3 篇次','reading','read',3),
 ('like10','like10','十次共鸣','为 10 篇不同作品点赞','reading','like',10),
 ('visit30','visit30','常来坐坐','浏览 30 篇不同的帖子','discussion','community',30),
 ('read365','read365','岁岁开卷','累计有效阅读 365 篇次','reading','read',365);

-- Credit previous activity once, without sending a burst of historical notifications.
do $$
begin
  alter table public.user_achievements disable trigger achievement_notification;
  with totals as (
    select user_id,event,case when event='read' then count(*) else count(distinct reference) end n
    from app_private.community_events where event in ('read','like','bookmark','community')
    group by user_id,event
  )
  insert into public.user_achievements(user_id,achievement_id,progress,unlocked_at)
  select t.user_id,d.id,t.n,case when t.n>=d.target then now() end
  from totals t join public.achievement_definitions d on d.metric=t.event
  where d.id in ('read1','like1','bookmark1','visit1','read3','like10','visit30','read365');
  alter table public.user_achievements enable trigger achievement_notification;
end $$;

create or replace function app_private.notify_achievement() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.unlocked_at is not null and (tg_op='INSERT' or old.unlocked_at is null) then
    perform app_private.notify(new.user_id,null,'system','achievement:'||new.achievement_id,
      '获得徽标「'||(select name from public.achievement_definitions where id=new.achievement_id)||'」',
      '/me/rewards/#badges',new.achievement_id);
  end if;
  return null;
end $$;

create function app_private.remove_author_badge() returns trigger
language plpgsql set search_path='' as $$
begin
  if not new.author_verified and new.display_badges is not null then
    new.display_badges := array_remove(new.display_badges,'verified');
  end if;
  return new;
end $$;
revoke all on function app_private.remove_author_badge() from public,anon,authenticated;
create trigger revoke_author_badge before update of author_verified on public.profiles
  for each row execute function app_private.remove_author_badge();

create function public.my_badges() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'level',coalesce(g.level,1),'author_verified',p.author_verified,'display_badges',p.display_badges,
    'achievements',(select jsonb_agg(jsonb_build_object(
      'id',d.id,'description',d.description,'target',d.target,'progress',coalesce(a.progress,0),
      'reward_eggs',d.reward_eggs,'reward_exp',d.reward_exp,'unlocked_at',a.unlocked_at
    ) order by d.target,d.id)
    from public.achievement_definitions d left join public.user_achievements a
      on a.achievement_id=d.id and a.user_id=p.id where not d.hidden)
  ) from public.profiles p left join public.user_progress g on g.user_id=p.id where p.id=auth.uid()
$$;

create function public.save_badges(p_badges text[]) returns text[]
language plpgsql security definer set search_path='' as $$
declare
  u uuid:=app_private.require_actor();
  verified boolean;
  badge text;
  featured text;
begin
  if p_badges is null or cardinality(p_badges)>3 or coalesce(array_ndims(p_badges),1)<>1
    or cardinality(p_badges)<>(select count(distinct id) from unnest(p_badges) as b(id))
    then raise exception 'INVALID_BADGES'; end if;
  select author_verified into strict verified from public.profiles where id=u for update;
  foreach badge in array p_badges loop
    if badge in ('level','member') or (badge='verified' and verified) then continue; end if;
    if badge='verified' or not exists (
      select 1 from public.user_achievements a join public.achievement_definitions d on d.id=a.achievement_id
      where user_id=u and achievement_id=badge and unlocked_at is not null and not d.hidden
    ) then raise exception 'ACHIEVEMENT_LOCKED'; end if;
    featured:=coalesce(featured,badge);
  end loop;
  update public.profiles set display_badges=p_badges,featured_achievement=featured where id=u;
  return p_badges;
end $$;
revoke all on function public.my_badges(),public.save_badges(text[]) from public,anon;
grant execute on function public.my_badges(),public.save_badges(text[]) to authenticated;

-- Keep older clients on the same validated write path.
create or replace function public.select_achievement(p_achievement text) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform public.save_badges(array_remove(array['level',
    case when (select author_verified from public.profiles where id=auth.uid()) then 'verified' end,
    p_achievement],null));
end $$;

-- Public bylines only carry the ordered selection. Progress stays private.
create or replace view public.profile_summaries with(security_invoker=true) as
select p.id,p.username,p.display_name,p.bio,p.created_at,p.updated_at,
(select count(*) from public.user_follows f where f.following_id=p.id) follower_count,
(select count(*) from public.user_follows f where f.follower_id=p.id) following_count,p.author_verified,p.display_badges from public.profiles p;
create or replace view public.catalog_author_profiles with(security_invoker=true) as
select c.name,c.user_id,p.username,p.display_name,p.author_verified,g.level,p.display_badges from public.catalog_authors c left join public.profiles p on p.id=c.user_id left join public.user_progress g on g.user_id=c.user_id;

create or replace view public.discussion_items with(security_invoker=true) as
select d.*,
  case when d.kind='post' and d.status='visible' then p.title else null end as title,
  case when d.kind='post' and d.status='visible' then p.topic else null end as topic,
  coalesce(g.level,1) as level,
  (coalesce(case when d.status='visible' then p.title end,'') || ' ' || d.content) as search_text,
  (select author_verified from public.profiles where id=d.user_id) author_verified,
  (select display_badges from public.profiles where id=d.user_id) display_badges
from (
select 'article'::text kind,c.id,c.user_id,c.article_id::text target,c.parent_id,c.content,c.status,c.created_at,c.updated_at,p.username,p.display_name,p.featured_achievement,
(select count(*) from public.comment_likes l where l.target_id=c.id) like_count,(select count(*) from public.comments r where r.parent_id=c.id and r.status='visible') reply_count,
exists(select 1 from public.comment_likes l where l.target_id=c.id and l.user_id=auth.uid()) liked
from public.comments c join public.profiles p on p.id=c.user_id where exists(select 1 from public.articles a where a.id=c.article_id and a.active)
union all
select 'post',c.id,c.user_id,c.article_id,null::uuid,c.content,c.status,c.created_at,c.updated_at,p.username,p.display_name,p.featured_achievement,
(select count(*) from public.community_post_likes l where l.target_id=c.id),(select count(*) from public.community_post_comments r where r.post_id=c.id and r.status='visible'),
exists(select 1 from public.community_post_likes l where l.target_id=c.id and l.user_id=auth.uid())
from public.community_posts c join public.profiles p on p.id=c.user_id
union all
select 'post_comment',c.id,c.user_id,c.post_id::text,c.parent_id,c.content,c.status,c.created_at,c.updated_at,p.username,p.display_name,p.featured_achievement,
(select count(*) from public.community_post_comment_likes l where l.target_id=c.id),(select count(*) from public.community_post_comments r where r.parent_id=c.id and r.status='visible'),
exists(select 1 from public.community_post_comment_likes l where l.target_id=c.id and l.user_id=auth.uid())
from public.community_post_comments c join public.profiles p on p.id=c.user_id
) d
left join public.community_posts p on d.kind='post' and p.id=d.id
left join public.user_progress g on g.user_id=d.user_id;

create or replace view public.submission_public with(security_invoker=true) as
select s.*,p.display_name,p.username,coalesce(a.like_count,0) like_count,coalesce(a.comment_count,0) comment_count,
coalesce(a.bookmark_count,0) bookmark_count,coalesce(a.view_count,0) view_count,p.author_verified,(select level from public.user_progress where user_id=s.user_id) level,p.display_badges
from public.submissions s join public.profiles p on p.id=s.user_id left join public.article_stats a on a.article_id=s.id::text where s.status='published';

create or replace function public.submission_feed(p_query text default '',p_genre text default '',p_tag text default '',p_sort text default 'latest',p_page integer default 0,p_user uuid default null,p_short boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if p_query is null or char_length(p_query)>100 or p_genre is null or p_tag is null or p_sort is null or p_sort not in('latest','popular','following','random','bookmarks','history') or p_page is null or p_page not between 0 and 10000 or p_short is null then raise exception 'INVALID_FILTER';end if;
 if p_sort in('following','bookmarks','history') and auth.uid() is null then raise exception 'AUTH_REQUIRED';end if;
 return (select coalesce(jsonb_agg(to_jsonb(x)),'[]') from(
 select s.id,s.user_id,s.title,s.genre,s.tags,s.summary,s.word_count,s.published_at,s.updated_at,p.display_name,p.username,p.author_verified,p.display_badges,(select level from public.user_progress where user_id=s.user_id) level,
 coalesce(stats.like_count,0) like_count, coalesce(stats.comment_count,0) comment_count, coalesce(stats.bookmark_count,0) bookmark_count, coalesce(stats.view_count,0) view_count
 from public.submissions s join public.profiles p on p.id=s.user_id left join public.article_stats stats on stats.article_id=s.id::text
 where s.status='published' and (p_user is null or s.user_id=p_user)
 and (p_genre='' or s.genre=p_genre)
 and (p_tag='' or p_tag=any(s.tags)) and (not p_short or s.word_count<=1000)
 and not exists(select 1 from regexp_split_to_table(trim(p_query),'\s+') term where term<>'' and strpos(lower(s.title||' '||s.body||' '||p.display_name||' '||p.username||' '||array_to_string(s.tags,' ')),lower(term))=0)
 and (p_sort<>'following' or exists(select 1 from public.user_follows f where f.follower_id=auth.uid() and f.following_id=s.user_id))
 and (p_sort<>'bookmarks' or exists(select 1 from public.submission_bookmarks b where b.submission_id=s.id and b.user_id=auth.uid()))
 and (p_sort<>'history' or exists(select 1 from public.submission_progress h where h.submission_id=s.id and h.user_id=auth.uid()))
 order by case when p_sort='popular' then ((select count(*)*3 from public.article_likes l where l.article_id=s.id::text and l.created_at>now()-interval '7 days')+(select count(*)*4 from public.bookmarks b where b.article_id=s.id::text and b.created_at>now()-interval '7 days')+(select count(distinct c.user_id)*2 from public.comments c where c.article_id=s.id::text and c.status='visible' and c.created_at>now()-interval '7 days')+ln(1+coalesce((select sum(v.views) from public.article_activity v where v.article_id=s.id::text and v.day>=app_private.today()-6),0))+1)/power(greatest(extract(epoch from(now()-s.published_at))/86400,0)+2,0.5) end desc,
 case when p_sort='random' then md5(s.id::text||now()::text) end,
 case when p_sort='history' then (select h.updated_at from public.submission_progress h where h.submission_id=s.id and h.user_id=auth.uid()) end desc,
 case when p_sort='bookmarks' then (select b.created_at from public.submission_bookmarks b where b.submission_id=s.id and b.user_id=auth.uid()) end desc,
 s.published_at desc,s.id desc limit 20 offset p_page*20
 ) x);
end $$;

notify pgrst, 'reload schema';
