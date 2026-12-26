type Child = Node | string | null | false;
type Props = Record<string, unknown>;

/** Creates an element. `on*` props become listeners, `class` and `aria-*` become attributes. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value as EventListener);
    else if (value === false || value === undefined) continue;
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  el.append(...children.filter((c): c is Node | string => c !== null && c !== false));
  return el;
}

/** Parses trusted, app-generated SVG markup. Never pass user text to this. */
export function svg(markup: string): SVGElement {
  const box = document.createElement('div');
  box.innerHTML = markup;
  return box.firstElementChild as SVGElement;
}

/** A row of mutually exclusive buttons. */
export function segmented<T extends string>(label: string, options: [T, string][], value: T, pick: (v: T) => void): HTMLElement & { set(v: T): void } {
  const buttons = options.map(([id, text]) => h('button', { type: 'button', onclick: () => pick(id) }, text));
  const el = h('div', { class: 'segmented', role: 'group', 'aria-label': label }, ...buttons);
  const set = (v: T): void => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i][0] === v)));
  set(value);
  return Object.assign(el, { set });
}

/** Bottom sheet built on <dialog>. Tapping the backdrop closes it. */
export function sheet(title: string, ...content: Child[]): HTMLDialogElement {
  const dialog = h('dialog', { class: 'sheet', 'aria-label': title, onclick: (e: Event) => { if (e.target === dialog) dialog.close(); } },
    h('div', { class: 'sheet-body' },
      h('header', {}, h('h2', {}, title), h('button', { type: 'button', class: 'quiet', onclick: () => dialog.close() }, 'Close')),
      ...content));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

const wakeUsers = new Set<string>();
let lock: WakeLockSentinel | null = null;

/** Keeps the screen on while any feature needs it, where the browser allows. */
export async function keepAwake(user: string, on: boolean): Promise<void> {
  if (on) wakeUsers.add(user);
  else wakeUsers.delete(user);
  await syncLock();
}

async function syncLock(): Promise<void> {
  try {
    if (wakeUsers.size && !document.hidden && (!lock || lock.released)) lock = await navigator.wakeLock?.request('screen');
    if (!wakeUsers.size && lock) {
      const old = lock;
      lock = null;
      await old.release();
    }
  } catch { /* unsupported, or Low Power Mode */ }
}
document.addEventListener('visibilitychange', () => void syncLock());
