import { supabase } from '../../lib/supabase';
import {
  actions,
  actionLabel,
  byUser,
  kindOf,
  label,
  select,
  signed,
  type Entry,
  type Tab,
} from './model';
import { AccessDenied, checkError } from './data';

const form = select<HTMLFormElement>('#desk-decision');
const fieldset = form.querySelector('fieldset')!;
const review = select('#desk-review');
const edit = select<HTMLButtonElement>('#desk-edit');
const commit = select<HTMLButtonElement>('#desk-commit');
const error = select('#desk-error');
const impact = select('#desk-impact');
const author = select<HTMLSelectElement>('#desk-author select');
const action = select<HTMLSelectElement>('#desk-decision [name=action]');
const reason = form.querySelector('textarea')!;
const eggs = select<HTMLInputElement>('#desk-assets [name=eggs]');
const exp = select<HTMLInputElement>('#desk-assets [name=exp]');
const close = select<HTMLButtonElement>('#desk-close');
const dialog = select<HTMLDialogElement>('#desk-detail');
const jump = select<HTMLButtonElement>('#desk-jump');
jump.onclick = () => {
  form.scrollIntoView({ block: 'start' });
  (review.hidden ? action : edit).focus({ preventScroll: true });
};

export function clearDecision() {
  form.reset();
  fieldset.disabled = false;
  fieldset.hidden = false;
  review.hidden = true;
  review.querySelector('p')!.textContent = '';
  error.textContent = '';
  impact.textContent = '';
  form.onsubmit = form.oninput = commit.onclick = edit.onclick = null;
  commit.disabled = edit.disabled = close.disabled = false;
  commit.textContent = '确认执行';
  dialog.oncancel = null;
}
export function prepareDecision(
  tab: Tab,
  r: Entry,
  legacy: boolean,
  done: () => void,
  denied: (s: string) => void,
) {
  clearDecision();
  const report = tab === 'pending';
  const profile = kindOf(r) === 'profile';
  const target = report ? r.subject : r;
  const id = r.target_id ?? r.id;
  const choices: string[] = [];
  if (tab !== 'audit' && tab !== 'resolved') {
    if (report) choices.push('dismiss');
    if ((target || legacy) && target?.status !== 'deleted' && !(profile && target?.is_admin)) {
      const options = profile
        ? ['restricted', 'suspended', 'normal']
        : ['hidden', 'spam', 'visible'];
      choices.push(...options.filter((x) => x !== target?.status));
    }
    if (tab === 'users') {
      choices.push('verify');
      if (r.author_verified) choices.push('unverify');
      choices.push('adjust');
    }
  }
  form.hidden = jump.hidden = !choices.length;
  if (form.hidden) return;
  action.replaceChildren(
    new Option('请选择操作', ''),
    ...choices.map((x) => new Option(actions[x], x)),
  );
  function preview() {
    const choice = action.value;
    const adjusting = choice === 'adjust';
    select('#desk-author').hidden = choice !== 'verify';
    select('#desk-assets').hidden = !adjusting;
    eggs.disabled = exp.disabled = !adjusting;
    const a = Number(eggs.value),
      b = Number(exp.value);
    error.textContent = '';
    if (adjusting) {
      impact.textContent = legacy
        ? '负数表示扣减，余额不能低于零。'
        : `调整后预计有 ${(r.egg_balance ?? 0) + a} 枚臭鸡蛋、${(r.exp ?? 0) + b} 墨迹。负数表示扣减。`;
      impact.textContent += '用户会收到含处理原因的通知。';
    } else if (choice === 'verify') {
      impact.textContent = author.value
        ? `将「${author.value}」名下所有文集作品关联到此账号。`
        : '认证会显示在用户公开资料中。';
    } else if (choice === 'unverify') {
      impact.textContent = '取消认证徽标，已关联的文集署名将保留。';
    } else if (choice === 'dismiss') {
      impact.textContent = '仅驳回这条举报，保留对象当前状态。';
    } else if (profile && choice) {
      impact.textContent = '用户会收到含处理原因的通知。';
    } else impact.textContent = '每次操作都需要填写理由，并写入操作日志。';
  }
  form.oninput = preview;
  preview();
  edit.onclick = () => {
    fieldset.hidden = false;
    review.hidden = true;
    error.textContent = '';
    action.focus();
  };
  let fingerprint = '',
    key = '';
  form.onsubmit = (event) => {
    event.preventDefault();
    const choice = action.value;
    const why = reason.value.trim();
    if (Array.from(why).length < 5) {
      error.textContent = '去掉首尾空格后，处理原因至少需要 5 个字。';
      reason.focus();
      return;
    }
    const a = eggs.valueAsNumber,
      b = exp.valueAsNumber;
    let rpcName = 'moderate';
    let args: Record<string, unknown> = {
      p_kind: kindOf(r),
      p_id: id,
      p_action: choice,
      p_reason: why,
      p_report: report ? r.id : null,
    };
    let effect = actionLabel(choice);
    if (choice === 'adjust') {
      if (!a && !b) {
        error.textContent = '至少调整一项资产。';
        return;
      }
      if ((r.egg_balance != null && r.egg_balance + a < 0) || (r.exp != null && r.exp + b < 0)) {
        error.textContent = '扣减后余额不能低于零。';
        return;
      }
      rpcName = 'admin_adjust_economy';
      args = { p_user: id, p_eggs: a, p_exp: b, p_reason: why };
      effect = `臭鸡蛋 ${signed(a)} · 墨迹 ${signed(b)}`;
    } else if (choice === 'verify' || choice === 'unverify') {
      const byline = choice === 'verify' ? author.value : '';
      if (choice === 'verify' && r.author_verified && !byline) {
        error.textContent = '账号已认证，请选择要关联的文集署名。';
        return;
      }
      rpcName = legacy ? 'set_author_verification' : 'admin_verify_profile';
      args = {
        ...(!legacy && { p_id: id }),
        p_username: r.username,
        p_verified: choice === 'verify',
        p_reason: why,
        p_author: byline,
      };
      if (byline) effect += '「' + byline + '」';
    }
    const next = JSON.stringify(args);
    if (next !== fingerprint) {
      fingerprint = next;
      key = crypto.randomUUID();
    }
    if (rpcName !== 'moderate') args.p_key = key;
    const title =
      profile && target
        ? byUser(target)
        : [label(kindOf(r)), target?.title ?? target?.content?.slice(0, 70)]
            .filter(Boolean)
            .join(' · ');
    review.querySelector('p')!.textContent = [title, id, effect, impact.textContent, why].join(
      '\n',
    );
    fieldset.hidden = true;
    review.hidden = false;
    error.textContent = '';
    edit.focus();
    commit.onclick = async () => {
      if (commit.disabled) return;
      commit.disabled = edit.disabled = close.disabled = true;
      select('#desk-info').inert = true;
      dialog.oncancel = (e) => e.preventDefault();
      error.textContent = '';
      commit.textContent = '正在执行…';
      try {
        if (legacy && rpcName === 'set_author_verification') {
          const { data, error: lookup } = await supabase
            .from('profiles')
            .select('id')
            .eq('username', r.username!)
            .single();
          checkError(lookup);
          if (data?.id !== id) throw new Error('用户名已变更，请刷新后重新核对。');
        }
        const result = await supabase.rpc(rpcName, args);
        checkError(result.error);
        done();
      } catch (e) {
        if (e instanceof AccessDenied) {
          denied(e.message);
          return;
        }
        error.textContent = (e as Error).message;
      } finally {
        select('#desk-info').inert = false;
        commit.disabled = edit.disabled = close.disabled = false;
        dialog.oncancel = null;
        commit.textContent = '确认执行';
      }
    };
  };
}
