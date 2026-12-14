import { displayed, type Identity } from './badges';
import { friendlyError, rpc, supabase } from './supabase';

export interface Achievement {
  id: string;
  description: string;
  target: number;
  progress: number;
  unlocked_at: string | null;
  reward_eggs: number;
  reward_exp: number;
}
export interface Collection extends Identity {
  level: number;
  achievements: Achievement[];
  legacy?: boolean;
}

// Legacy installations have owner-only achievement rows and a single featured
// achievement. Use that contract only when PostgREST reports a missing RPC.
async function legacyCollection(userId: string, signal: AbortSignal): Promise<Collection> {
  const [profile, progress, definitions, earned] = await Promise.all([
    supabase
      .from('profiles')
      .select('author_verified,featured_achievement')
      .eq('id', userId)
      .abortSignal(signal)
      .single(),
    supabase
      .from('user_progress')
      .select('level')
      .eq('user_id', userId)
      .abortSignal(signal)
      .maybeSingle(),
    supabase
      .from('achievement_definitions')
      .select('id,description,target,reward_eggs,reward_exp')
      .eq('hidden', false)
      .order('target')
      .abortSignal(signal),
    supabase
      .from('user_achievements')
      .select('achievement_id,progress,unlocked_at')
      .eq('user_id', userId)
      .abortSignal(signal),
  ]);
  for (const result of [profile, progress, definitions, earned]) {
    if (result.error) throw new Error(friendlyError(result.error));
  }
  const owned = new Map(earned.data!.map((row) => [row.achievement_id, row]));
  return {
    ...profile.data!,
    legacy: true,
    level: progress.data?.level ?? 1,
    achievements: definitions.data!.map((item) => {
      const unlocked = owned.get(item.id);
      return {
        ...item,
        progress: unlocked?.progress ?? 0,
        unlocked_at: unlocked?.unlocked_at ?? null,
      };
    }),
  };
}

export async function loadCollection(userId: string, signal: AbortSignal): Promise<Collection> {
  const { data, error } = await supabase.rpc('my_badges').abortSignal(signal);
  if (error?.code === 'PGRST202' || error?.code === '42883')
    return legacyCollection(userId, signal);
  if (error?.code === '42501') throw new Error('当前账号没有读取徽标的权限，请重新登录。');
  if (error) throw new Error(friendlyError(error));
  if (!data) throw new Error('尚未找到你的个人资料，请重新登录后重试。');
  if (!Array.isArray(data.achievements)) throw new Error('徽标数据不完整，请稍后重试。');
  return data;
}

export async function saveCollection(collection: Collection, ids: string[]) {
  if (!collection.legacy) return rpc<string[]>('save_badges', { p_badges: ids });
  const featured = ids.find((id) => id !== 'level' && id !== 'verified') ?? null;
  await rpc('select_achievement', { p_achievement: featured });
  return displayed({ ...collection, featured_achievement: featured });
}
