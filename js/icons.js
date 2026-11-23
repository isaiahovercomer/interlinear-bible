// The app's one line-icon set: 24×24, stroke = currentColor, 1.75 wide, round caps/joins, no fill.
// index.html inlines the same paths for the tab bar and 首頁 (keep them in sync).
const NS = 'http://www.w3.org/2000/svg';
export const ICONS = {
  home: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h4.75v-5.5h3.5V20h4.75V9.5"/>',
  read: '<path d="M4 5.5C6.5 4 9.5 4 12 5.5v14C9.5 18 6.5 18 4 19.5zM20 5.5C17.5 4 14.5 4 12 5.5v14c2.5-1.5 5.5-1.5 8 0z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
  bookmark: '<path d="M6 3.5h12v17l-6-4.5-6 4.5z"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  syntax: '<circle cx="12" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="19" r="2"/><path d="M12 7v5M6 17v-2.5c0-1.4 1.1-2.5 2.5-2.5h7c1.4 0 2.5 1.1 2.5 2.5V17"/>',
  speak: '<path d="M4 10v4h3.2L12 18V6L7.2 10z"/><path d="M15.2 9.2a3.6 3.6 0 0 1 0 5.6"/><path d="M17.6 7a6.4 6.4 0 0 1 0 10"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="1.5"/>',
  // 畫重點工具列（js/highlight.js）
  pen: '<path d="M15.2 3.8l5 5-8.7 8.7-5-5z"/><path d="M6.5 12.5 4.2 17.6l2.2 2.2 5.1-2.3"/><path d="M3 21.5h9"/>',
  eraser: '<path d="M8.5 19.5 3.8 14.8a1.6 1.6 0 0 1 0-2.3l8.7-8.7a1.6 1.6 0 0 1 2.3 0l5.4 5.4a1.6 1.6 0 0 1 0 2.3L12 19.5z"/><path d="M8.2 8.2l7.6 7.6"/><path d="M12 19.5h8.5"/>',
  frame: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><path d="M8 10h8M8 14h5"/>',
  undo: '<path d="M9 6.5 4.5 11 9 15.5"/><path d="M4.5 11H15a4.5 4.5 0 0 1 0 9h-3"/>',
  redo: '<path d="M15 6.5l4.5 4.5-4.5 4.5"/><path d="M19.5 11H9a4.5 4.5 0 0 0 0 9h3"/>',
  save: '<path d="M12 4v10"/><path d="M7.5 9.5 12 14l4.5-4.5"/><path d="M4.5 15.5v3a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-3"/>',
  notebook: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3"/><path d="M10 3v6l2-1.5L14 9V3"/>',
  copy: '<path d="M9 8h9.5A1.5 1.5 0 0 1 20 9.5v10a1.5 1.5 0 0 1-1.5 1.5H9a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 9 8z"/><path d="M16.5 8V4.5A1.5 1.5 0 0 0 15 3H5.5A1.5 1.5 0 0 0 4 4.5V14a1.5 1.5 0 0 0 1.5 1.5h2"/>',
  trash: '<path d="M4.5 6.5h15"/><path d="M9.5 6.5v-2h5v2"/><path d="M6.5 6.5l1 13.5h9l1-13.5"/><path d="M10.5 10.5v6M13.5 10.5v6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
};

/** icon('close') → <svg class="ic" …> (decorative: aria-hidden; label the button instead). */
export function icon(name, cls = '') {
  const s = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({ class: `ic${cls ? ' ' + cls : ''}`, viewBox: '0 0 24 24', 'aria-hidden': 'true', fill: 'none',
    stroke: 'currentColor', 'stroke-width': '1.75', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })) s.setAttribute(k, v);
  s.innerHTML = Object.hasOwn(ICONS, name) ? ICONS[name] : ''; // static markup only
  return s;
}
