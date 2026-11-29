import { CHOICES, DEFAULTS, GROUPS, KEY, sanitize, type Choice, type Settings } from '../../lib/settings';

// The toolbar popup: every setting as a small segmented control. Writing to
// chrome.storage is all it does; open instagram.com tabs follow at once.

const list = document.getElementById('list')!;
const power = document.getElementById('power') as HTMLButtonElement;
const reset = document.getElementById('reset') as HTMLButtonElement;
let s: Settings = { ...DEFAULTS };

async function save(next: Settings) {
  s = next;
  render();
  await browser.storage.local.set({ [KEY]: s });
}

function render() {
  power.setAttribute('aria-checked', String(s.enabled));
  document.body.classList.toggle('off', !s.enabled);
  for (const b of list.querySelectorAll<HTMLButtonElement>('button[data-k]')) {
    b.setAttribute('aria-checked', String(s[b.dataset.k as Choice] === b.dataset.v));
  }
  const same = (Object.keys(CHOICES) as Choice[]).every((k) => s[k] === DEFAULTS[k]);
  reset.hidden = same;
}

function build() {
  for (const [group, rows] of GROUPS) {
    const sec = document.createElement('section');
    const h = document.createElement('h2');
    h.textContent = group;
    sec.append(h);
    for (const [k, label, hint] of rows) {
      const row = document.createElement('div');
      row.className = 'row';
      const text = document.createElement('div');
      text.className = 'text';
      const name = document.createElement('span');
      name.className = 'label';
      name.textContent = label;
      text.append(name);
      if (hint) {
        const small = document.createElement('span');
        small.className = 'hint';
        small.textContent = hint;
        text.append(small);
      }
      const seg = document.createElement('div');
      seg.className = 'seg';
      seg.setAttribute('role', 'radiogroup');
      seg.setAttribute('aria-label', label);
      for (const v of CHOICES[k]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('role', 'radio');
        b.dataset.k = k;
        b.dataset.v = v;
        b.textContent = v;
        b.addEventListener('click', () => void save({ ...s, [k]: v }));
        seg.append(b);
      }
      row.append(text, seg);
      sec.append(row);
    }
    list.append(sec);
  }
}

power.addEventListener('click', () => void save({ ...s, enabled: !s.enabled }));
reset.addEventListener('click', () => void save({ ...DEFAULTS, enabled: s.enabled }));
browser.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[KEY]) {
    s = sanitize(changes[KEY].newValue);
    render();
  }
});

build();
render();
browser.storage.local.get(KEY).then((got) => {
  s = sanitize(got[KEY]);
  render();
  // No transitions while the first state is drawn: the popup opens settled.
  requestAnimationFrame(() => document.body.classList.add('ready'));
});
