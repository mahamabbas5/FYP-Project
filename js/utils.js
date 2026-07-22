/* ─── Shared utilities used across pages ─── */

function formatPrice(n) {
  return 'PKR ' + Number(n).toLocaleString('en-PK');
}

function statusBadge(status) {
  const map = {
    'In atelier': 'badge-atelier',
    'Shipping':   'badge-shipping',
    'Delivered':  'badge-delivered',
  };
  return `<span class="badge ${map[status] || ''}">${status}</span>`;
}

function starRating(r) {
  return `<span style="display:inline-flex;align-items:center;gap:3px;">
    <svg viewBox="0 0 24 24" width="13" height="13" fill="var(--mocha)" stroke="var(--mocha)"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
    ${r}
  </span>`;
}

function heartBtn(liked, id) {
  return `<button class="design-heart ${liked ? 'liked' : ''}" onclick="toggleLike('${id}', this)" aria-label="Save">
    <svg viewBox="0 0 24 24" width="16" height="16" fill="${liked ? 'var(--mocha)' : 'none'}" stroke="currentColor"><path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/></svg>
  </button>`;
}

function toggleLike(id, btn) {
  btn.classList.toggle('liked');
  const svg = btn.querySelector('svg');
  const liked = btn.classList.contains('liked');
  svg.setAttribute('fill', liked ? 'var(--mocha)' : 'none');
}

function showToast(msg) {
  let t = document.getElementById('_toast');
  if (!t) {
    t = document.createElement('div');
    t.id = '_toast';
    t.style.cssText = 'position:fixed;bottom:5rem;left:50%;transform:translateX(-50%);background:var(--mocha);color:var(--ivory);padding:.6rem 1.4rem;border-radius:9999px;font-size:13px;z-index:9999;opacity:0;transition:opacity .25s;white-space:nowrap;';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.style.opacity = '1';
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.style.opacity = '0', 2200);
}
