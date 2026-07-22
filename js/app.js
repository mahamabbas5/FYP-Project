/* ─── FitCheck App Shell ─────────────────────────────────── */

const NAV_ITEMS = [
  { href: '../index.html',           label: 'Dashboard',       icon: 'layout-grid' },
  { href: '../pages/vendors.html',   label: 'Discover Vendors',icon: 'compass' },
  { href: '../pages/stylist.html',   label: 'AI Stylist',      icon: 'sparkles' },
  { href: '../pages/try-on.html',    label: 'Try-On',          icon: 'shirt' },
  { href: '../pages/saved.html',     label: 'Saved Designs',   icon: 'bookmark' },
  { href: '../pages/orders.html',    label: 'Orders',          icon: 'shopping-bag' },
  { href: '../pages/analytics.html', label: 'Analytics',       icon: 'line-chart' },
  { href: '../pages/profile.html',   label: 'Profile',         icon: 'user' },
  { href: '../pages/settings.html',  label: 'Settings',        icon: 'settings' },
];

const MOBILE_NAV = [
  { href: '../index.html',          label: 'Home',    icon: 'layout-grid' },
  { href: '../pages/vendors.html',  label: 'Vendors', icon: 'compass' },
  { href: '../pages/stylist.html',  label: 'Stylist', icon: 'sparkles' },
  { href: '../pages/saved.html',    label: 'Saved',   icon: 'bookmark' },
  { href: '../pages/profile.html',  label: 'Profile', icon: 'user' },
];

/* ─── SVG Icons ─────────────────────────────────────────────*/
const ICONS = {
  'layout-grid': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>`,
  'compass': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="10"/><polygon points="16.24,7.76 14.12,14.12 7.76,16.24 9.88,9.88"/></svg>`,
  'sparkles': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M12 3 L13.5 8.5 L19 10 L13.5 11.5 L12 17 L10.5 11.5 L5 10 L10.5 8.5 Z"/><path d="M5 3 L5.8 5.2 L8 6 L5.8 6.8 L5 9 L4.2 6.8 L2 6 L4.2 5.2 Z"/><path d="M19 13 L19.8 15.2 L22 16 L19.8 16.8 L19 19 L18.2 16.8 L16 16 L18.2 15.2 Z"/></svg>`,
  'shirt': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M20.38 3.46L16 2a4 4 0 01-8 0L3.62 3.46a2 2 0 00-1.34 2.23l.58 3.57a1 1 0 00.99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 002-2V10h2.15a1 1 0 00.99-.84l.58-3.57a2 2 0 00-1.34-2.23z"/></svg>`,
  'bookmark': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M19 21l-7-5-7 5V5a2 2 0 012-2h10a2 2 0 012 2z"/></svg>`,
  'shopping-bag': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 01-8 0"/></svg>`,
  'line-chart': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`,
  'user': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  'settings': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>`,
  'shield-check': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>`,
  'log-out': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`,
  'bell': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/></svg>`,
  'search': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
  'menu': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>`,
  'x': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  'arrow-up-right': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>`,
  'arrow-left': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>`,
  'heart': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>`,
  'trending-up': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>`,
  'eye': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`,
  'map-pin': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/></svg>`,
  'star': `<svg viewBox="0 0 24 24" stroke="currentColor"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
  'award': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11"/></svg>`,
  'send': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`,
  'upload': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="16 16 12 12 8 16"/><line x1="12" y1="12" x2="12" y2="21"/><path d="M20.39 18.39A5 5 0 0018 9h-1.26A8 8 0 103 16.3"/></svg>`,
  'users': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>`,
  'package': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><line x1="16.5" y1="9.4" x2="7.5" y2="4.21"/><path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 002 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>`,
  'mail': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>`,
};

function icon(name, cls='') {
  const svg = ICONS[name] || '';
  return svg.replace('<svg', `<svg class="${cls}"`);
}

/* ─── Data ──────────────────────────────────────────────────*/
let _data = null;
async function getData() {
  if (_data) return _data;
  const base = document.querySelector('meta[name="base"]')?.content || '../';
  const r = await fetch(base + 'data/data.json');
  _data = await r.json();
  return _data;
}

/* ─── Active path helper ────────────────────────────────────*/
function isActive(href) {
  const cur = location.pathname.split('/').pop();
  const target = href.split('/').pop();
  if (target === 'index.html' || target === '') return cur === 'index.html' || cur === '';
  return cur === target;
}

/* ─── Render sidebar inner ──────────────────────────────────*/
function buildSidebarInner(user, unread) {
  const base = document.querySelector('meta[name="base"]')?.content || '../';
  const nav = NAV_ITEMS.map(item => {
    const active = isActive(item.href);
    return `<a href="${item.href}" class="nav-link ${active ? 'active' : ''}">
      ${icon(item.icon)} <span>${item.label}</span>
    </a>`;
  }).join('');

  return `
    <div class="sidebar-brand">
      <a href="${base}index.html" class="sidebar-brand" style="display:flex;align-items:baseline;gap:6px;text-decoration:none;">
        <span class="sidebar-brand-name">FitCheck</span>
        <span class="sidebar-dot"></span>
      </a>
    </div>
    <nav class="sidebar-nav">${nav}</nav>
    <button class="sidebar-signout" onclick="signOut()">
      ${icon('log-out')} Sign out
    </button>
    <div class="sidebar-tagline">
      <p>From Design to Drip.<br>Checked.</p>
      <small>AI couture, perfected.</small>
    </div>`;
}

/* ─── Render header ─────────────────────────────────────────*/
function buildHeader(user, notifications) {
  const unread = notifications.filter(n => !n.read).length;
  const initials = user.initials;
  const base = document.querySelector('meta[name="base"]')?.content || '../';

  return `
    <div class="header-left">
      <button class="menu-btn" onclick="openMobileSidebar()" aria-label="Menu">
        ${icon('menu')}
      </button>
      <a href="${base}index.html" class="header-logo">
        <span style="font-family:var(--font-serif);font-size:1.1rem;color:var(--mocha)">FitCheck</span>
        <span style="width:5px;height:5px;border-radius:50%;background:var(--taupe);display:inline-block;margin-bottom:2px;margin-left:3px;"></span>
      </a>
      <div class="header-search">
        ${icon('search')}
        <input type="text" placeholder="Search vendors, designs, looks…" id="globalSearch" onkeydown="globalSearchHandler(event)">
      </div>
    </div>
    <div class="header-right">
      <div class="notif-wrap">
        <button class="notif-btn" onclick="toggleNotifs(event)" aria-label="Notifications">
          ${icon('bell')}
          ${unread > 0 ? `<span class="notif-badge">${unread}</span>` : ''}
        </button>
        <div class="notif-dropdown" id="notifDropdown">
          <div class="notif-header"><p>Notifications</p></div>
          ${notifications.length === 0
            ? `<p class="notif-empty">No notifications yet.</p>`
            : notifications.map(n => `
              <button class="notif-item ${!n.read ? 'unread' : ''}" onclick="markRead('${n.id}')">
                <p>${n.title}</p>
                ${n.body ? `<small>${n.body}</small>` : ''}
                <time>${new Date(n.created_at).toLocaleString()}</time>
              </button>`).join('')}
        </div>
      </div>
      <a href="${base}pages/profile.html" class="header-profile" style="display:flex;align-items:center;gap:0.75rem;text-decoration:none;">
        <div class="header-profile-text">
          <p>${user.name}</p>
          <small>Premium Member</small>
        </div>
        <div class="avatar">${initials}</div>
      </a>
    </div>`;
}

/* ─── Render mobile nav ─────────────────────────────────────*/
function buildMobileNav() {
  return MOBILE_NAV.map(item => {
    const active = isActive(item.href);
    return `<a href="${item.href}" class="mobile-nav-item ${active ? 'active' : ''}">
      ${icon(item.icon)} ${item.label}
    </a>`;
  }).join('');
}

/* ─── Init app shell ────────────────────────────────────────*/
async function initShell() {
  const data = await getData();
  const user = data.user;
  const notifications = data.notifications || [];

  // Sidebar desktop
  const sidebar = document.getElementById('sidebar');
  if (sidebar) sidebar.innerHTML = buildSidebarInner(user, notifications);

  // Header
  const header = document.getElementById('appHeader');
  if (header) header.innerHTML = buildHeader(user, notifications);

  // Mobile nav
  const mobileNav = document.getElementById('mobileNavInner');
  if (mobileNav) mobileNav.innerHTML = buildMobileNav();

  // Mobile sidebar drawer
  const drawer = document.getElementById('sidebarDrawer');
  if (drawer) drawer.innerHTML = buildSidebarInner(user, notifications);

  // Close notifs on outside click
  document.addEventListener('click', e => {
    const dd = document.getElementById('notifDropdown');
    if (dd && !dd.parentElement.contains(e.target)) dd.classList.remove('open');
  });
}

/* ─── Sidebar mobile toggle ─────────────────────────────────*/
function openMobileSidebar() {
  document.getElementById('sidebarOverlay')?.classList.add('open');
}
function closeMobileSidebar() {
  document.getElementById('sidebarOverlay')?.classList.remove('open');
}

/* ─── Notifications ─────────────────────────────────────────*/
function toggleNotifs(e) {
  e.stopPropagation();
  document.getElementById('notifDropdown')?.classList.toggle('open');
}
function markRead(id) {
  if (!_data) return;
  const n = _data.notifications.find(n => n.id === id);
  if (n) n.read = true;
  // Refresh header
  initShell();
  document.getElementById('notifDropdown')?.classList.add('open');
}

/* ─── Sign out ──────────────────────────────────────────────*/
function signOut() {
  const base = document.querySelector('meta[name="base"]')?.content || '../';
  location.href = base + 'pages/signin.html';
}

/* ─── Global search ─────────────────────────────────────────*/
function globalSearchHandler(e) {
  if (e.key === 'Enter') {
    const q = e.target.value.trim();
    if (q) {
      const base = document.querySelector('meta[name="base"]')?.content || '../';
      location.href = `${base}pages/vendors.html?q=${encodeURIComponent(q)}`;
    }
  }
}

/* ─── Auto-init ─────────────────────────────────────────────*/
document.addEventListener('DOMContentLoaded', initShell);

/* ─── Path auto-detection ────────────────────────────────── */
(function patchNavPaths() {
  const isRoot = !location.pathname.includes('/pages/');
  if (isRoot) {
    NAV_ITEMS.forEach(item => { item.href = item.href.replace('../', './'); });
    MOBILE_NAV.forEach(item => { item.href = item.href.replace('../', './'); });
  }
})();
