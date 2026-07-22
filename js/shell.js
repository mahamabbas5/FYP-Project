/* shell.js — returns the full page HTML wrapper */
function getShellHTML({ title = 'FitCheck', base = '../', bodyClass = '', pageId = '' } = {}) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="base" content="${base}">
  <title>${title} — FitCheck</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Inter:wght@300;400;500;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="${base}css/styles.css">
</head>
<body class="${bodyClass}" id="${pageId}">

  <div class="app-shell">
    <!-- Desktop Sidebar -->
    <aside class="sidebar" id="sidebar"></aside>

    <!-- Mobile Sidebar Overlay -->
    <div class="sidebar-overlay" id="sidebarOverlay">
      <div class="sidebar-backdrop" onclick="closeMobileSidebar()"></div>
      <aside class="sidebar-drawer" id="sidebarDrawer">
        <div style="padding:1.5rem 1.5rem 0;display:flex;justify-content:flex-end;">
          <button class="sidebar-close-btn" onclick="closeMobileSidebar()">${icon('x')}</button>
        </div>
      </aside>
    </div>

    <div class="main-area">
      <header class="app-header" id="appHeader"></header>
      <main class="page-content" id="pageContent"></main>
    </div>
  </div>

  <!-- Mobile Bottom Nav -->
  <nav class="mobile-nav"><div class="mobile-nav-inner" id="mobileNavInner"></div></nav>

  <script src="${base}js/app.js"></script>
  <script src="${base}js/page.js"></script>
</body>
</html>`;
}
