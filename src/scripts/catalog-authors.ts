import { supabase } from '../lib/supabase';
import { appendBadges } from '../lib/badges';
const { data } = await supabase.from('catalog_author_profiles').select('*');
for (const row of data ?? []) {
  document.querySelectorAll<HTMLElement>('[data-catalog-author]').forEach((node) => {
    if (node.dataset.catalogAuthor !== row.name || !row.username) return;
    node.querySelector('a')!.href = '/u/' + encodeURIComponent(row.username) + '/?stream=catalog';
    if (node.hasAttribute('data-author-badges')) {
      appendBadges(node, row);
    }
  });
}
