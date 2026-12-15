// Keep browser back/forward, copied links and explicit filter changes in sync.
export function setListQuery(params: URLSearchParams, replace = false) {
  const url = location.pathname + (params.size ? '?' + params : '');
  if (url === location.pathname + location.search + location.hash) return;
  if (replace) history.replaceState(null, '', url);
  else history.pushState(null, '', url);
}

export function plainClick(event: MouseEvent) {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

export function retryNotice(message: string, retry: () => void) {
  const box = document.createElement('div');
  box.className = 'error-state';
  const copy = document.createElement('p');
  copy.textContent = message;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn btn--line btn--sm';
  button.textContent = '重新加载';
  button.addEventListener('click', retry, { once: true });
  box.append(copy, button);
  return box;
}
