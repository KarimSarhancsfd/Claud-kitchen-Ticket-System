// Global State Management Core
const state = {
  user: null,
  activeRoute: 'login',
  tickets: [],
  searchQuery: '',
  usersList: [],
  notifications: [],
  theme: localStorage.getItem('theme') || 'light',
  socket: null,
  activeModalTicketId: null
};


// Global Toast Alert Mechanism Implementation Core Functionality 
function showToast(message, type = 'success') {
  const container = document.getElementById('toast-box');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `p-4 rounded-lg shadow-xl text-white font-medium flex items-center space-x-2 transform translate-y-2 opacity-0 transition-all duration-300 pointer-events-auto min-w-[280px] ${
    type === 'success' ? 'bg-emerald-500' : type === 'danger' ? 'bg-rose-500' : 'bg-amber-500'
  }`;
  
  let icon = type === 'success' ? 'check_circle' : type === 'danger' ? 'error' : 'warning';
  el.innerHTML = `<span class="material-icons text-sm">${icon}</span> <span>${message}</span>`;
  container.appendChild(el);
  
  setTimeout(() => { el.classList.remove('translate-y-2', 'opacity-0'); }, 10);
  setTimeout(() => {
    el.classList.add('translate-y-2', 'opacity-0');
    setTimeout(() => { el.remove(); }, 300);
  }, 4000);
}

// Global Theme Management Toggles Layer Modules Setup
function initTheme() {
  if (state.theme === 'dark') {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
}
function toggleTheme() {
  state.theme = state.theme === 'light' ? 'dark' : 'light';
  localStorage.setItem('theme', state.theme);
  initTheme();
}

// Socket.io Client Integration Layer
function initSocket() {
  if (!state.user) return;
  
  state.socket = io();
  const token = sessionStorage.getItem('token');
  if (token) {
    state.socket.emit('authenticate', { token });
  }
  
  state.socket.on('notification', (note) => {
    state.notifications.unshift(note);
    const oldUnread = state.notifications.filter(n => !n.is_read).length - 1;
    const newUnread = state.notifications.filter(n => !n.is_read).length;
    
    if (newUnread > oldUnread) {
      showToast("New system intelligence received.", "info");
      const bell = document.querySelector('[onclick="openNotificationsModal()"]');
      if (bell) {
        bell.classList.add('animate-ring-animation');
        setTimeout(() => bell.classList.remove('animate-ring-animation'), 600);
      }
    }
    renderApp();
  });

  state.socket.on('ticket_update', (data) => {
    // Process the data type
    if (data.type === 'list') {
      state.tickets = data.tickets;
      if (state.activeRoute === 'tickets') renderTicketsTable();
    } else if (data.type === 'single') {
      const idx = state.tickets.findIndex(t => t.id === data.ticket.id);
      if (idx !== -1) state.tickets[idx] = data.ticket;
      if (state.activeRoute === 'tickets') renderTicketsTable();
    } else if (data.type === 'refresh') {
      // Re-fetch tickets safely if we are viewing them
      if (state.activeRoute === 'tickets' && typeof loadTickets === 'function') {
        loadTickets();
      }
    }

    // Always attempt to refresh dashboard data if we are on it
    if (state.activeRoute === 'dashboard') {
      const content = document.getElementById('main-route-content');
      if (content) {
        content.innerHTML = renderRouteView();
        bindRouteViewEvents();
      }
    }

    // Refresh active modal seamlessly if the ticket being viewed is updated
    if (state.activeModalTicketId) {
      if (data.type === 'refresh' || (data.type === 'single' && data.ticket.id === state.activeModalTicketId)) {
        openTicketDetailModal(state.activeModalTicketId);
      }
    }
  });
}

function disconnectSocket() {
  if (state.socket) {
    state.socket.disconnect();
    state.socket = null;
  }
}

async function apiRequest(url, options = {}) {
  try {
    const token = sessionStorage.getItem('token');
    const headers = { 'Content-Type': 'application/json', ...options.headers };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    const response = await fetch(url, {
      headers,
      ...options
    });
    if (response.status === 401) {
      state.user = null;
      navigate('login');
      return { error: 'Session expired' };
    }
    const data = await response.json();
    if (!response.ok) return { error: data.error || 'Server processing anomaly encountered' };
    
    if (options.method && ['POST', 'PUT', 'DELETE'].includes(options.method.toUpperCase())) {
      if (window.pollNotifications && !url.includes('/api/notifications')) {
        setTimeout(window.pollNotifications, 100);
      }
    }
    
    return data;
  } catch (err) {
    return { error: 'Network communication interface down.' };
  }
}

let isAuthAnimating = false;

// Single Page Application Client Base Hash Router
function navigate(route) {
  if (isAuthAnimating) return;
  
  if (!state.user && (route === 'login' || route === 'register') && document.getElementById('auth-shutter') && state.activeRoute !== route) {
    isAuthAnimating = true;
    window.location.hash = route;
    
    const shutter = document.getElementById('auth-shutter');
    shutter.classList.add('dropped');
    
    setTimeout(() => {
      state.activeRoute = route;
      const isLogin = route === 'login';
      const loginContainer = document.getElementById('auth-login-container');
      const registerContainer = document.getElementById('auth-register-container');
      
      const authMainBox = document.getElementById('auth-main-box');
      
      if (isLogin) {
        if (window.setThreeTheme) window.setThreeTheme('spectral');
        if (loginContainer) { loginContainer.classList.remove('hidden'); loginContainer.classList.add('flex'); }
        if (registerContainer) { registerContainer.classList.remove('flex'); registerContainer.classList.add('hidden'); }
        if (authMainBox) authMainBox.className = "bg-black/30 backdrop-blur-md rounded-3xl shadow-[0_0_40px_rgba(0,0,0,0.8)] w-full max-w-md transform transition-all duration-500 border border-white/20 relative overflow-hidden animate-scale-in";
      } else {
        if (window.setThreeTheme) window.setThreeTheme('aether');
        if (loginContainer) { loginContainer.classList.remove('flex'); loginContainer.classList.add('hidden'); }
        if (registerContainer) { registerContainer.classList.remove('hidden'); registerContainer.classList.add('flex'); }
        if (authMainBox) authMainBox.className = "bg-black/30 backdrop-blur-md rounded-3xl shadow-[0_0_40px_rgba(0,0,0,0.8)] w-full max-w-md transform transition-all duration-500 border border-white/20 relative overflow-hidden animate-scale-in";
      }
      
      shutter.classList.remove('dropped');
      
      setTimeout(() => {
        isAuthAnimating = false;
      }, 600);
    }, 600);
    return;
  }

  state.activeRoute = route;
  window.location.hash = route;
  renderApp();
}

window.addEventListener('hashchange', () => {
  if (isAuthAnimating) return;
  const hash = window.location.hash.replace('#', '') || 'login';
  if (hash !== state.activeRoute) {
    if (!state.user && (hash === 'login' || hash === 'register') && document.getElementById('auth-shutter')) {
      navigate(hash);
      return;
    }
    state.activeRoute = hash;
    renderApp();
  }
});

// App Engine Structural Component Assemblers Layout Matrix Mapping Execution Functions
async function initApp() {
  initTheme();
  const data = await apiRequest('/api/auth/me');
  if (data && !data.error && data.id) {
    state.user = data;
    const currentHash = window.location.hash.replace('#', '');
    state.activeRoute = currentHash && currentHash !== 'login' && currentHash !== 'register' ? currentHash : 'dashboard';
    initSocket();
  } else {
    const currentHash = window.location.hash.replace('#', '');
    state.activeRoute = currentHash === 'register' ? 'register' : 'login';
  }
  renderApp();
  
  // Legacy Poll Fallbacks (kept for reliability)
  setInterval(async () => {
    if (state.user && document.visibilityState === 'visible') {
      const notes = await apiRequest('/api/notifications');
      if (notes && !notes.error) {
        if (JSON.stringify(notes) !== JSON.stringify(state.notifications)) {
          state.notifications = notes;
          renderApp();
        }
      }
    }
  }, 30000);
}

function renderApp() {
  const root = document.getElementById('app-root');
  if (!root) return;

  if (!state.user) {
    if (window.toggleThreeBg) window.toggleThreeBg(true);
    if (state.activeRoute === 'register') {
      if (window.setThreeTheme) window.setThreeTheme('aether');
    } else {
      if (window.setThreeTheme) window.setThreeTheme('spectral');
    }
    root.innerHTML = getAuthTemplate();
    bindAuthEvents();
    return;
  }
  
  if (window.toggleThreeBg) window.toggleThreeBg(false);

  const existingContent = document.getElementById('main-route-content');
  if (existingContent && document.getElementById('main-sidebar')) {
    existingContent.innerHTML = renderRouteView();
    updateSidebarActiveState();
    bindRouteViewEvents();
    return;
  }

  let shineGlow = '';
  let badgeColor = '';
  if (state.user.role === 'customer') {
    shineGlow = 'drop-shadow-[0_0_10px_rgba(16,185,129,0.8)] text-emerald-500';
    badgeColor = 'bg-emerald-600 shadow-[0_0_10px_rgba(16,185,129,0.8)] border-[#2b1e16]';
  } else if (state.user.role === 'chef') {
    shineGlow = 'drop-shadow-[0_0_10px_rgba(245,158,11,0.8)] text-amber-500';
    badgeColor = 'bg-amber-600 shadow-[0_0_10px_rgba(245,158,11,0.8)] border-[#2b1e16]';
  } else if (state.user.role === 'delivery') {
    shineGlow = 'drop-shadow-[0_0_10px_rgba(59,130,246,0.8)] text-blue-500';
    badgeColor = 'bg-blue-600 shadow-[0_0_10px_rgba(59,130,246,0.8)] border-[#2b1e16]';
  } else {
    shineGlow = 'drop-shadow-[0_0_10px_rgba(160,24,24,0.8)] text-[#a01818]';
    badgeColor = 'bg-[#a01818] shadow-[0_0_10px_rgba(160,24,24,0.8)] border-[#3d2710]';
  }
  const unreadCount = state.notifications.filter(n => !n.is_read).length;

  root.innerHTML = `
    <div class="h-full flex overflow-hidden">
      <!-- Overlay for mobile drawer -->
      <div id="mobile-menu-overlay" class="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-40 hidden md:hidden transition-opacity duration-300 opacity-0" onclick="toggleMobileMenu()"></div>
      
      <!-- Unified Responsive Sidebar (Bottom Drawer on Mobile) - Metallic Filing Cabinet -->
      <aside id="main-sidebar" class="fixed inset-x-0 bottom-0 w-full max-h-[85vh] rounded-t-3xl bg-gradient-to-b from-slate-700 via-slate-600 to-slate-800 text-slate-100 z-50 transform translate-y-full md:relative md:inset-y-auto md:left-auto md:bottom-auto md:w-64 md:max-h-full md:rounded-none md:translate-y-0 transition-all duration-500 flex flex-col justify-between shadow-[inset_-8px_0_20px_rgba(0,0,0,0.6)] md:border-r-8 border-slate-900 overflow-y-auto font-['Courier_Prime'] ${state.sidebarCollapsed ? 'sidebar-collapsed' : ''}">
        <div class="p-5 flex items-center justify-between border-b-2 border-slate-900 shadow-[0_2px_5px_rgba(0,0,0,0.5)] z-10 sticky top-0 bg-slate-800/80 backdrop-blur-sm">
          <div class="flex items-center space-x-2 overflow-hidden whitespace-nowrap">
            <span class="material-icons text-slate-300 drop-shadow-md file-system-icon">folder_special</span>
            <span class="nav-text text-xl font-black tracking-widest text-white font-['Anton']">OPERATIONS</span>
          </div>
          <div class="flex items-center space-x-2">
            <button onclick="toggleSidebarMakisu()" class="hidden md:block text-slate-400 hover:text-white transition group" title="Toggle Evidence Chain">
              <span class="material-icons group-hover:scale-110">link</span>
            </button>
            <button onclick="toggleMobileMenu()" class="text-slate-400 hover:text-white md:hidden"><span class="material-icons">close</span></button>
          </div>
        </div>
        <div class="p-4 mt-2 flex-1 flex flex-col justify-center pb-8">
          <!-- Container for Makisu -->
          <nav id="sidebar-nav-list" class="space-y-0">
              <a onclick="navigate('dashboard'); toggleMobileMenu()" class="makisu-item relative flex items-center p-4 rounded-sm border-2 border-black/80 bg-[#eae4d3] text-[#2b1e16] hover:bg-[#d4c393] transition cursor-pointer shadow-[2px_2px_0px_rgba(0,0,0,0.8)] ${state.activeRoute === 'dashboard' ? 'bg-[#d4c393] border-[#64181c] text-[#64181c] font-black' : 'font-bold'}">
                <!-- Hole Punch -->
                <div class="tag-hole absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-slate-900 shadow-inner"></div>
                <!-- String -->
                <div class="tag-string absolute left-5 top-[-20px] w-0.5 h-[50px] bg-[#888] transform -rotate-12 z-10 opacity-70"></div>
                <span class="material-icons nav-icon ml-6 text-xl z-20">dashboard</span>
                <span class="nav-text ml-3 tracking-widest font-['Courier_Prime'] uppercase z-20">DASHBOARD</span>
                <span class="nav-short hidden text-xs font-bold tracking-widest font-['Courier_Prime'] uppercase z-20">D</span>
              </a>
              ${state.user.role === 'customer' ? `
                <a onclick="navigate('menu'); toggleMobileMenu()" class="makisu-item relative flex items-center p-4 rounded-sm border-2 border-black/80 bg-[#eae4d3] text-[#2b1e16] hover:bg-[#d4c393] transition cursor-pointer shadow-[2px_2px_0px_rgba(0,0,0,0.8)] ${state.activeRoute === 'menu' ? 'bg-[#d4c393] border-[#64181c] text-[#64181c] font-black' : 'font-bold'}">
                  <!-- Hole Punch -->
                  <div class="tag-hole absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-slate-900 shadow-inner"></div>
                  <!-- String -->
                  <div class="tag-string absolute left-5 top-[-20px] w-0.5 h-[50px] bg-[#888] transform rotate-6 z-10 opacity-70"></div>
                  <span class="material-icons nav-icon ml-6 text-xl z-20">restaurant_menu</span>
                  <span class="nav-text ml-3 tracking-widest font-['Courier_Prime'] uppercase z-20">MENU</span>
                  <span class="nav-short hidden text-xs font-bold tracking-widest font-['Courier_Prime'] uppercase z-20">M</span>
                </a>
              ` : ''}
               <a onclick="navigate('tickets'); toggleMobileMenu()" class="makisu-item relative flex items-center p-4 rounded-sm border-2 border-black/80 bg-[#eae4d3] text-[#2b1e16] hover:bg-[#d4c393] transition cursor-pointer shadow-[2px_2px_0px_rgba(0,0,0,0.8)] ${state.activeRoute === 'tickets' ? 'bg-[#d4c393] border-[#64181c] text-[#64181c] font-black' : 'font-bold'}">
                 <!-- Hole Punch -->
                 <div class="tag-hole absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-slate-900 shadow-inner"></div>
                 <!-- String -->
                 <div class="tag-string absolute left-5 top-[-20px] w-0.5 h-[50px] bg-[#888] transform rotate-12 z-10 opacity-70"></div>
                 <span class="material-icons nav-icon ml-6 text-xl z-20">receipt</span>
                 <span class="nav-text ml-3 tracking-widest font-['Courier_Prime'] uppercase z-20">ORDERS</span>
                 <span class="nav-short hidden text-xs font-bold tracking-widest font-['Courier_Prime'] uppercase z-20">O</span>
               </a>
               ${(state.user.role === 'chef' || state.user.role === 'admin' || state.user.role === 'manager') ? `
                 <a onclick="navigate('inventory'); toggleMobileMenu()" class="makisu-item relative flex items-center p-4 rounded-sm border-2 border-black/80 bg-[#eae4d3] text-[#2b1e16] hover:bg-[#d4c393] transition cursor-pointer shadow-[2px_2px_0px_rgba(0,0,0,0.8)] ${state.activeRoute === 'inventory' ? 'bg-[#d4c393] border-[#64181c] text-[#64181c] font-black' : 'font-bold'}">
                   <!-- Hole Punch -->
                   <div class="tag-hole absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-slate-900 shadow-inner"></div>
                   <!-- String -->
                   <div class="tag-string absolute left-5 top-[-20px] w-0.5 h-[50px] bg-[#888] transform rotate-6 z-10 opacity-70"></div>
                   <span class="material-icons nav-icon ml-6 text-xl z-20">inventory_2</span>
                   <span class="nav-text ml-3 tracking-widest font-['Courier_Prime'] uppercase z-20">STOCK</span>
                   <span class="nav-short hidden text-xs font-bold tracking-widest font-['Courier_Prime'] uppercase z-20">S</span>
                 </a>
               ` : ''}
               ${state.user.role === 'manager' ? `
                <a onclick="navigate('users'); toggleMobileMenu()" class="makisu-item relative flex items-center p-4 rounded-sm border-2 border-black/80 bg-[#eae4d3] text-[#2b1e16] hover:bg-[#d4c393] transition cursor-pointer shadow-[2px_2px_0px_rgba(0,0,0,0.8)] ${state.activeRoute === 'users' ? 'bg-[#d4c393] border-[#64181c] text-[#64181c] font-black' : 'font-bold'}">
                  <!-- Hole Punch -->
                  <div class="tag-hole absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-slate-900 shadow-inner"></div>
                  <!-- String -->
                  <div class="tag-string absolute left-5 top-[-20px] w-0.5 h-[50px] bg-[#888] transform -rotate-6 z-10 opacity-70"></div>
                  <span class="material-icons nav-icon ml-6 text-xl z-20">people</span>
                  <span class="nav-text ml-3 tracking-widest font-['Courier_Prime'] uppercase z-20">STAFF</span>
                  <span class="nav-short hidden text-xs font-bold tracking-widest font-['Courier_Prime'] uppercase z-20">S</span>
                </a>
              ` : ''}
            </nav>
        </div>
        <div class="p-4 border-t-2 border-slate-900 space-y-3 bg-slate-900/50 shadow-[inset_0_5px_10px_rgba(0,0,0,0.3)] mt-auto z-10 sticky bottom-0">
          <div class="flex items-center space-x-3 px-2">
            <div class="w-8 h-8 flex-shrink-0 rounded border-2 border-slate-500 bg-slate-800 shadow-[inset_0_0_5px_rgba(0,0,0,0.8)] flex items-center justify-center font-bold text-white uppercase">${state.user.username[0]}</div>
            <div class="overflow-hidden whitespace-nowrap nav-text">
              <p class="text-sm font-bold text-slate-200 truncate font-['Special_Elite']">${state.user.username}</p>
              <p class="text-xs text-slate-400 tracking-widest">[ID: ${state.user.role}]</p>
            </div>
          </div>
          <button onclick="handleLogout()" class="w-full flex items-center justify-center space-x-2 bg-slate-800 hover:bg-red-900/80 hover:text-white p-2.5 border border-slate-600 hover:border-red-500 rounded transition font-bold text-sm text-red-400 shadow-[0_2px_5px_rgba(0,0,0,0.5)] tracking-widest font-['Special_Elite']">
            <span class="material-icons text-sm">logout</span><span class="nav-text whitespace-nowrap">EXIT</span>
          </button>
        </div>
      </aside>

      <main class="flex-1 flex flex-col overflow-y-auto relative" style="background-color: var(--board-${state.user.role}); background-image: radial-gradient(circle at 20% 30%, rgba(0, 0, 0, 0.06) 0 2px, transparent 3px), radial-gradient(circle at 70% 60%, rgba(0, 0, 0, 0.05) 0 2px, transparent 3px), radial-gradient(circle at 45% 85%, rgba(0, 0, 0, 0.06) 0 2px, transparent 3px); background-size: 24px 24px, 31px 31px, 19px 19px; box-shadow: inset 0 0 120px rgba(60, 30, 10, 0.5);">
        
        <!-- Evidence Board Background Elements -->
        <div class="board-grain"></div>
        <div class="board-flicker"></div>
        <div class="classified" id="classified-stamp">CLASSIFIED</div>

        <!-- Stamped Folder Tab Header -->
        <header class="bg-[#f8f4e9] border-b-[6px] border-[#3d2710] px-6 py-4 flex items-center justify-between shadow-[0_10px_20px_rgba(0,0,0,0.4)] sticky top-0 z-10 font-['Special_Elite']">
          <div class="flex items-center space-x-4 relative z-10">
            <button onclick="toggleMobileMenu()" class="md:hidden p-2 bg-[#f4ecd8] text-[#3d2710] hover:bg-[#e0d6b8] border-2 border-[#3d2710] rounded transition shadow-sm mr-2 flex items-center justify-center group">
              <span class="material-icons group-hover:scale-110 transition-transform">menu_open</span>
            </button>
            <div class="border-2 border-[#a01818] p-1 px-3 transform -rotate-2 mr-2">
              <span class="text-[#a01818] text-xs font-bold tracking-widest font-['Courier_Prime']">FILE #${Math.floor(Math.random() * 9000) + 1000}</span>
            </div>
            <h2 class="text-3xl font-black text-[#1a1410] uppercase tracking-wider font-['Anton'] hidden sm:block animate-fade-in-up drop-shadow-sm">${state.activeRoute}</h2>
            <h2 class="text-2xl font-black text-[#1a1410] uppercase sm:hidden animate-fade-in-up font-['Anton']">${state.activeRoute}</h2>
          </div>
          <div class="flex items-center space-x-4 relative z-10">
            <button onclick="toggleTheme()" class="hover:scale-110 transition text-[#3d2710] dark:text-slate-200 p-1.5 rounded-full shadow-sm bg-[#f4ecd8] dark:bg-slate-800 border-2 border-[#3d2710] dark:border-slate-600 flex items-center justify-center" title="Night Shift">
              <span class="material-icons text-base drop-shadow-sm">dark_mode</span>
            </button>
            <div class="relative cursor-pointer transition text-[#3d2710] hover:scale-110 ${unreadCount > 0 ? 'animate-pulse' : ''}" onclick="openNotificationsModal()">
              <span class="material-icons text-3xl drop-shadow-sm ${unreadCount > 0 ? shineGlow : ''}">push_pin</span>
              ${unreadCount > 0 ? `<span class="absolute -top-1 -right-1 text-white text-[10px] w-5 h-5 rounded-full flex items-center justify-center font-bold font-['Courier_Prime'] border ${badgeColor}">${unreadCount}</span>` : ''}
            </div>
          </div>
          
          <!-- Manila Folder Tab visual cutout effect -->
          <div class="absolute bottom-[-6px] left-10 w-48 h-[6px] bg-[#f8f4e9] border-b-[6px] border-r-[6px] border-[#3d2710] transform translate-y-full skew-x-12 shadow-[5px_5px_10px_rgba(0,0,0,0.2)]"></div>
        </header>
        
        <div id="main-route-content" class="p-4 sm:p-6 flex-1 relative z-10">
          ${renderRouteView()}
        </div>
      </main>
  `;
  bindRouteViewEvents();
  
  // Randomly trigger the CLASSIFIED stamp animation
  if (window.classifiedInterval) clearInterval(window.classifiedInterval);
  window.classifiedInterval = setInterval(() => {
    if (document.hidden) return;
    const stamp = document.getElementById('classified-stamp');
    if (stamp && Math.random() < 0.25) {
      stamp.classList.remove('show');
      requestAnimationFrame(() => stamp.classList.add('show'));
    }
  }, 15000);

  // Initialize Makisu 3D Engine for Sidebar
  setTimeout(() => {
    const navList = document.getElementById('sidebar-nav-list');
    if (navList && window.Makisu) {
      window.sidebarMakisu = new window.Makisu(navList, {
        selector: '.makisu-item',
        overlap: 0.85,
        speed: 0.7,
        perspective: 1500,
        shading: 'rgba(0,0,0,0.15)'
      });
      
      if (state.sidebarOpen === undefined) state.sidebarOpen = true;
      if (state.sidebarOpen) {
        window.sidebarMakisu.open();
      }
    }
  }, 150);
}

window.toggleSidebarMakisu = function() {
  if (window.sidebarMakisu && !window.sidebarMakisu.isAnimating) {
    window.sidebarMakisu.isAnimating = true; // prevent double clicks
    
    // Step 1: Fold tags
    window.sidebarMakisu.close();
    
    // Step 2: Shrink/Expand sidebar after tags fold (wait for Makisu speed duration)
    setTimeout(() => {
      const sidebar = document.getElementById('main-sidebar');
      if (sidebar) {
        state.sidebarCollapsed = !state.sidebarCollapsed;
        if (state.sidebarCollapsed) {
          sidebar.classList.add('sidebar-collapsed');
        } else {
          sidebar.classList.remove('sidebar-collapsed');
        }
      }
      
      // Step 3: Unfold tags smoothly after width transition
      setTimeout(() => {
        window.sidebarMakisu.open();
        window.sidebarMakisu.isAnimating = false;
      }, 400); // Wait for CSS transition
    }, 600); // Faster fold callback
  }
};

function updateSidebarActiveState() {
  const items = document.querySelectorAll('#sidebar-nav-list .makisu-item');
  items.forEach(item => {
    item.classList.remove('bg-[#d4c393]', 'border-[#64181c]', 'text-[#64181c]', 'font-black');
    item.classList.add('font-bold');
    if (
      (state.activeRoute === 'dashboard' && item.innerText.includes('DASHBOARD')) ||
      (state.activeRoute === 'menu' && item.innerText.includes('MENU')) ||
      (state.activeRoute === 'tickets' && item.innerText.includes('ORDERS')) ||
      (state.activeRoute === 'users' && item.innerText.includes('STAFF'))
    ) {
      item.classList.remove('font-bold');
      item.classList.add('bg-[#d4c393]', 'border-[#64181c]', 'text-[#64181c]', 'font-black');
    }
  });
}

function toggleMobileMenu() {
  const overlay = document.getElementById('mobile-menu-overlay');
  const sidebar = document.getElementById('main-sidebar');
  if (!overlay || !sidebar) return;
  
  if (sidebar.classList.contains('translate-y-full')) {
    overlay.classList.remove('hidden');
    setTimeout(() => overlay.classList.remove('opacity-0'), 10);
    sidebar.classList.remove('translate-y-full');
  } else {
    overlay.classList.add('opacity-0');
    sidebar.classList.add('translate-y-full');
    setTimeout(() => overlay.classList.add('hidden'), 300);
  }
}

// Component Architecture View Layout Definition Mapping Structures
function getAuthTemplate() {
  const isLogin = state.activeRoute === 'login';
  return `
    <div class="min-h-screen flex items-center justify-center px-4 transition-colors duration-200 bg-transparent overflow-hidden">
      
      <!-- Top Secret Shutter Element -->
      <div id="auth-shutter" class="auth-shutter">
        <div class="classified show" style="color: rgba(140, 16, 16, 0.8); border-color: rgba(140, 16, 16, 0.8);">CLASSIFIED</div>
      </div>

      <div id="auth-main-box" class="bg-black/30 backdrop-blur-md rounded-3xl shadow-[0_0_40px_rgba(0,0,0,0.8)] w-full max-w-md transform transition-all duration-500 border border-white/20 relative overflow-hidden animate-scale-in">
        
        <!-- Login Form Container -->
        <div id="auth-login-container" class="p-8 flex-col justify-center ${isLogin ? 'flex' : 'hidden'} text-white">
          <div class="text-center mb-8">
            <h2 class="text-4xl font-black text-white uppercase tracking-wider font-['Anton'] drop-shadow-md">Operations Terminal</h2>
            <p class="text-white/70 mt-2 font-['Courier_Prime'] font-bold text-sm">AUTHORIZED STAFF ONLY</p>
          </div>
          <form id="login-form" class="space-y-6">
            <div>
              <div class="relative">
                <span class="material-icons absolute left-3 top-3.5 text-white/70 text-lg">person</span>
                <input type="text" id="login-username" required class="w-full pl-10 pr-4 py-3 rounded-xl bg-white/10 border border-white/20 outline-none font-bold text-white placeholder-white/50 font-['Courier_Prime'] shadow-inner focus:ring-2 focus:ring-white/50 transition" placeholder="Username Handle">
              </div>
            </div>
            <div>
              <div class="relative">
                <span class="material-icons absolute left-3 top-3.5 text-white/70 text-lg">lock</span>
                <input type="password" id="login-password" required class="w-full pl-10 pr-4 py-3 rounded-xl bg-white/10 border border-white/20 outline-none font-bold text-white placeholder-white/50 font-['Courier_Prime'] shadow-inner focus:ring-2 focus:ring-white/50 transition" placeholder="Security Token">
              </div>
            </div>
            <button type="submit" class="w-full py-3.5 px-4 bg-white/20 hover:bg-white/30 text-white font-black rounded-xl shadow-[0_5px_15px_rgba(0,0,0,0.3)] transform active:scale-[0.98] transition duration-150 font-['Anton'] tracking-widest text-xl border border-white/40 backdrop-blur-sm">
              LOGIN
            </button>
          </form>
          <div class="mt-8 text-center">
            <p class="text-sm font-bold text-white/70 font-['Courier_Prime']">Don't have an account? <a onclick="navigate('register')" class="font-black text-white hover:text-amber-400 hover:underline cursor-pointer tracking-widest block mt-2 transition-colors">CREATE NEW ACCOUNT</a></p>
          </div>
        </div>

        <!-- Register Form Container -->
        <div id="auth-register-container" class="p-8 flex-col justify-center ${!isLogin ? 'flex' : 'hidden'} text-white">
          <div class="text-center mb-6">
            <h2 class="text-4xl font-black text-white uppercase tracking-wider font-['Anton'] drop-shadow-md">Registration</h2>
          </div>
          <form id="register-form" class="space-y-4">
            <div>
              <div class="relative">
                <span class="material-icons absolute left-3 top-3.5 text-white/70 text-lg">person</span>
                <input type="text" id="reg-username" required class="w-full pl-10 pr-4 py-3 rounded-xl bg-white/10 border border-white/20 outline-none font-bold text-white placeholder-white/50 font-['Courier_Prime'] shadow-inner focus:ring-2 focus:ring-white/50 transition" placeholder="Desired Username">
              </div>
            </div>
            <div>
              <div class="relative">
                <span class="material-icons absolute left-3 top-3.5 text-white/70 text-lg">email</span>
                <input type="email" id="reg-email" required class="w-full pl-10 pr-4 py-3 rounded-xl bg-white/10 border border-white/20 outline-none font-bold text-white placeholder-white/50 font-['Courier_Prime'] shadow-inner focus:ring-2 focus:ring-white/50 transition" placeholder="Official Email">
              </div>
            </div>
            <div>
              <div class="relative">
                <span class="material-icons absolute left-3 top-3.5 text-white/70 text-lg">lock</span>
                <input type="password" id="reg-password" required class="w-full pl-10 pr-4 py-3 rounded-xl bg-white/10 border border-white/20 outline-none font-bold text-white placeholder-white/50 font-['Courier_Prime'] shadow-inner focus:ring-2 focus:ring-white/50 transition" placeholder="Security Token">
              </div>
            </div>
            <button type="submit" class="w-full py-3.5 px-4 bg-white/20 hover:bg-white/30 text-white font-black rounded-xl shadow-[0_5px_15px_rgba(0,0,0,0.3)] transform active:scale-[0.98] transition duration-150 font-['Anton'] tracking-widest text-xl border border-white/40 backdrop-blur-sm mt-2">
              REGISTER
            </button>
          </form>
          <div class="mt-6 text-center">
            <p class="text-sm font-bold text-white/70 font-['Courier_Prime']">Already have an account? <a onclick="navigate('login')" class="font-black text-white hover:text-amber-400 hover:underline cursor-pointer tracking-widest block mt-2 transition-colors">LOGIN NOW</a></p>
          </div>
        </div>

      </div>
    </div>
  `;
}

function bindAuthEvents() {
  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    loginForm.onsubmit = async (e) => {
      e.preventDefault();
      const username = document.getElementById('login-username').value;
      const password = document.getElementById('login-password').value;
      
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password })
      });
      
      if (data.error) {
        showToast(data.error, 'danger');
      } else {
        sessionStorage.setItem('token', data.token);
        state.user = data;
        showToast(`Welcome back, ${data.username}! Authorization payload synced.`);
        navigate('dashboard');
      }
    };
  }

  const registerForm = document.getElementById('register-form');
  if (registerForm) {
    registerForm.onsubmit = async (e) => {
      e.preventDefault();
      const username = document.getElementById('reg-username').value;
      const email = document.getElementById('reg-email').value;
      const password = document.getElementById('reg-password').value;
      
      const data = await apiRequest('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ username, email, password })
      });
      
      if (data.error) {
        showToast(data.error, 'danger');
      } else {
        state.user = data;
        showToast("Registration accepted. User registered successfully.");
        navigate('dashboard');
      }
    };
  }
}

async function exportDatabase() {
  window.location.href = '/api/admin/db/export';
}

function openImportDbModal() {
  openModal(`
    <div class="px-6 py-4 border-b-4 border-[#2b1e16] flex justify-between items-center bg-[#eae4d3]">
      <h3 class="text-2xl font-black font-['Special_Elite'] text-[#2b1e16] uppercase">Restore System State</h3>
      <button onclick="closeModal()" class="text-slate-400 hover:text-black"><span class="material-icons">close</span></button>
    </div>
    <div class="p-8 bg-[#f8f4e9]">
      <p class="text-sm font-bold font-['Courier_Prime'] text-[#2b1e16] mb-6">Upload a .db file to restore the entire system state. <br><span class="text-rose-600">WARNING: This will overwrite all current data.</span></p>
      <form id="import-db-form" class="space-y-6">
        <input type="file" id="db-file" accept=".db" required class="w-full p-3 border-2 border-black bg-white font-bold font-['Courier_Prime']">
        <button type="submit" class="w-full py-4 bg-[#64181c] text-white font-black font-['Anton'] tracking-widest uppercase shadow-[4px_4px_0_rgba(0,0,0,0.5)] transition hover:bg-black">OVERWRITE DATABASE</button>
      </form>
    </div>
  `);

  setTimeout(() => {
    document.getElementById('import-db-form').onsubmit = async (e) => {
      e.preventDefault();
      const fileInput = document.getElementById('db-file');
      const formData = new FormData();
      formData.append('database', fileInput.files[0]);

      const data = await apiRequest('/api/admin/db/import', {
        method: 'POST',
        body: formData
      });

      if (data.error) {
        showToast(data.error, 'danger');
      } else {
        showToast(data.message, 'success');
        closeModal();
        setTimeout(() => location.reload(), 2000);
      }
    };
  }, 10);
}

async function handleLogout() {
  await apiRequest('/api/auth/logout', { method: 'POST' });
  sessionStorage.removeItem('token');
  state.user = null;
  state.tickets = [];
  state.usersList = [];
  state.notifications = [];
  showToast("Session successfully terminated.");
  navigate('login');
}

// Dynamic UI Views Template Render Sub-Engines Routing Switch Block Mapping Matrix
function renderRouteView() {
  switch (state.activeRoute) {
    case 'dashboard':
      return getDashboardViewTemplate();
    case 'menu':
      return getMenuViewTemplate();
    case 'tickets':
      return getTicketsViewTemplate();
    case 'inventory':
      return getInventoryViewTemplate();
    case 'users':
      return state.user.role === 'manager' || state.user.role === 'admin' ? getUsersViewTemplate() : '<h1>Access Violation Alert</h1>';
    default:
      return '<h1>Selected Layout View Target Component Node Frame Index Resolution Error Not Found</h1>';
  }
}

function getMenuViewTemplate() {
  setTimeout(async () => {
    const box = document.getElementById('menu-container');
    if (!box) return;
    const menuData = await apiRequest('/api/menu');
    if (menuData.error) {
      box.innerHTML = `<div class="text-red-500">${menuData.error}</div>`;
      return;
    }
    window.currentMenu = menuData;
    window.currentCart = window.currentCart || [];
    renderMenuAndCart();
  }, 0);
  
  return `
    <div class="flex flex-col md:flex-row gap-6 h-full">
      <div class="flex-1 bg-[#eae4d3] border-[3px] border-[#2b1e16] shadow-[8px_8px_0_rgba(0,0,0,0.8)] rounded-lg p-6 overflow-y-auto" id="menu-container">
        <div class="flex items-center justify-center h-32"><div class="skeleton w-full h-full rounded"></div></div>
      </div>
      <div class="w-full md:w-96 bg-[#f8f4e9] border-[3px] border-[#64181c] shadow-[8px_8px_0_rgba(100,24,28,0.8)] rounded-lg p-6 flex flex-col h-full shrink-0 relative overflow-hidden">
        <div class="absolute top-0 left-0 w-full h-8 bg-[url('https://www.transparenttextures.com/patterns/receipt.png')] opacity-20 pointer-events-none"></div>
        <h3 class="text-3xl font-black border-b-4 border-dashed border-[#64181c] pb-4 mb-4 text-[#64181c] font-['Anton'] tracking-wider uppercase text-center">ORDER SLIP</h3>
        <div id="cart-container" class="flex-1 overflow-y-auto mb-4 pr-2 font-['Courier_Prime'] text-sm font-bold text-[#2b1e16]">
           <p class="text-[#7a6d45] text-center mt-10">NO ITEMS ADDED</p>
        </div>
            <div class="border-t-4 border-dashed border-[#64181c] pt-4 relative z-10">
               <div class="mb-4 grid grid-cols-2 gap-2">
                 <div class="flex flex-col">
                   <label class="text-[10px] font-black uppercase text-[#64181c] mb-1">Delivery Date</label>
                   <input type="date" id="order-date" class="p-1 text-xs border-2 border-[#64181c] bg-white font-bold outline-none">
                 </div>
                 <div class="flex flex-col">
                   <label class="text-[10px] font-black uppercase text-[#64181c] mb-1">Delivery Time</label>
                   <input type="time" id="order-time" class="p-1 text-xs border-2 border-[#64181c] bg-white font-bold outline-none">
                 </div>
               </div>
               <div class="flex justify-between font-black text-2xl mb-6 text-[#2b1e16] font-['Special_Elite']"><span>TOTAL</span> <span id="cart-total">$0.00</span></div>
               <button onclick="checkoutCart()" class="w-full bg-[#64181c] text-white font-black py-4 rounded hover:bg-red-800 transition shadow-[4px_4px_0_rgba(0,0,0,0.5)] active:translate-y-1 active:shadow-none font-['Anton'] text-xl tracking-widest disabled:opacity-50 disabled:cursor-not-allowed" id="checkout-btn" disabled>TRANSMIT ORDER TO KITCHEN</button>
            </div>
      </div>
    </div>
  `;
}

window.renderMenuAndCart = function() {
  const menuBox = document.getElementById('menu-container');
  const cartBox = document.getElementById('cart-container');
  const cartTotal = document.getElementById('cart-total');
  const checkoutBtn = document.getElementById('checkout-btn');
  
  if (!menuBox || !window.currentMenu) return;
  
  let menuHtml = '<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">';
  window.currentMenu.forEach(m => {
    menuHtml += `
      <div class="border-[3px] border-[#3d2710] rounded p-5 flex flex-col justify-between hover:scale-[1.02] transition-transform bg-white shadow-[4px_4px_0_rgba(0,0,0,0.3)] relative">
        <div class="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-amber-500 border-2 border-black flex items-center justify-center font-bold text-xs shadow-sm transform rotate-12" title="Category">${m.category[0]}</div>
        <div>
          <h4 class="font-black text-xl text-[#2b1e16] font-['Anton'] tracking-wider">${m.name}</h4>
          <p class="text-sm text-[#7a6d45] font-bold font-['Courier_Prime'] mt-2 h-10 overflow-hidden leading-snug border-l-4 border-amber-300 pl-2">${m.description}</p>
          <p class="font-black text-2xl text-[#64181c] font-['Special_Elite'] mt-4">$${m.price.toFixed(2)}</p>
        </div>
        <button onclick="addToCart(${m.id})" class="mt-4 bg-[#2b1e16] text-[#eae4d3] font-black py-2.5 rounded hover:bg-black transition border-2 border-transparent hover:border-amber-400 font-['Anton'] tracking-widest uppercase shadow-[2px_2px_0_rgba(0,0,0,0.5)] active:translate-y-[2px] active:shadow-none">ADD TO SLIP</button>
      </div>
    `;
  });
  menuHtml += '</div>';
  menuBox.innerHTML = menuHtml;
  
  let total = 0;
  if (window.currentCart.length === 0) {
    cartBox.innerHTML = '<p class="text-[#7a6d45] text-center mt-10">NO ITEMS ADDED</p>';
    checkoutBtn.disabled = true;
  } else {
    let cartHtml = '<div class="space-y-4">';
    window.currentCart.forEach((item, index) => {
      const itemTotal = item.price * item.quantity;
      total += itemTotal;
      cartHtml += `
        <div class="flex justify-between items-start border-b border-[#2b1e16]/20 pb-2">
          <div class="flex-1 pr-2">
            <p class="uppercase"><span class="text-[#64181c]">[${item.quantity}x]</span> ${item.name}</p>
            <p class="text-[#7a6d45] text-xs">@ $${item.price.toFixed(2)}</p>
          </div>
          <div class="flex flex-col items-end">
            <span class="text-lg">$${itemTotal.toFixed(2)}</span>
            <button onclick="removeFromCart(${index})" class="text-rose-600 hover:text-red-800 flex items-center mt-1"><span class="material-icons text-sm border border-rose-600 rounded">close</span></button>
          </div>
        </div>
      `;
    });
    cartHtml += '</div>';
    cartBox.innerHTML = cartHtml;
    checkoutBtn.disabled = false;
  }
  cartTotal.innerText = '$' + total.toFixed(2);
};

window.addToCart = function(id) {
  const item = window.currentMenu.find(m => m.id === id);
  if (!item) return;
  const existing = window.currentCart.find(c => c.menu_item_id === id);
  if (existing) {
    existing.quantity += 1;
  } else {
    window.currentCart.push({ menu_item_id: id, name: item.name, price: item.price, quantity: 1 });
  }
  window.renderMenuAndCart();
};

window.removeFromCart = function(index) {
  window.currentCart.splice(index, 1);
  window.renderMenuAndCart();
};

window.checkoutCart = async function() {
  if (!window.currentCart || window.currentCart.length === 0) return;
  
  const total = window.currentCart.reduce((sum, i) => sum + (i.price * i.quantity), 0);
  const title = window.currentCart.map(i => i.quantity + 'x ' + i.name).join(', ');
  const description = "Order transmitted from customer terminal.";
  const scheduled_date = document.getElementById('order-date')?.value || null;
  const scheduled_time = document.getElementById('order-time')?.value || null;
  
  const data = await apiRequest('/api/tickets', {
    method: 'POST',
      body: JSON.stringify({
        title,
        description,
        priority: 'medium',
        cart: window.currentCart,
        subtotal: total,
        total: total,
        scheduled_date,
        scheduled_time
      })
  });
  
  if (data.error) {
    showToast(data.error, 'danger');
  } else {
    window.currentCart = [];
    showToast('ORDER SLIP SUBMITTED TO KITCHEN.', 'success');
    navigate('tickets');
  }
};

function getDashboardViewTemplate() {
  setTimeout(async () => {
    const box = document.getElementById('analytics-card-grid');
    if (!box) return;

    try {
      if (state.user.role === 'customer') {
        const data = await apiRequest('/api/dashboard/customer');
        if (data.error) {
          box.innerHTML = `<div class="col-span-full p-6 text-center text-rose-500 bg-black/80 font-['Courier_Prime'] border border-rose-800 font-bold">System Error: ${data.error}</div>`;
          return;
        }
        
        box.innerHTML = `
          <div class="relative bg-[#fcf8cc] p-6 shadow-md transform rotate-1 hover:rotate-0 transition-transform cursor-pointer border border-[#d6cfa1]">
            <div class="absolute -top-3 left-1/2 -translate-x-1/2 w-8 h-4 bg-white/50 backdrop-blur-sm border border-black/10 shadow-sm" style="transform: rotate(-2deg);"></div>
            <p class="text-sm text-[#7a6d45] font-bold font-['Anton'] tracking-wider">PENDING ORDERS</p>
            <h3 class="text-4xl font-bold mt-2 text-[#2b1e16] font-['Special_Elite']">${data.openTickets}</h3>
          </div>
          <div class="relative bg-[#fcf8cc] p-6 shadow-md transform -rotate-2 hover:rotate-0 transition-transform cursor-pointer border border-[#d6cfa1]">
            <div class="absolute -top-3 left-1/2 -translate-x-1/2 w-8 h-4 bg-white/50 backdrop-blur-sm border border-black/10 shadow-sm" style="transform: rotate(3deg);"></div>
            <p class="text-sm text-[#7a6d45] font-bold font-['Anton'] tracking-wider">PREPARING</p>
            <h3 class="text-4xl font-bold mt-2 text-amber-700 font-['Special_Elite']">${data.pendingTickets}</h3>
          </div>
          <div class="relative bg-[#fcf8cc] p-6 shadow-md transform rotate-2 hover:rotate-0 transition-transform cursor-pointer border border-[#d6cfa1]">
            <div class="absolute -top-3 left-1/2 -translate-x-1/2 w-8 h-4 bg-white/50 backdrop-blur-sm border border-black/10 shadow-sm" style="transform: rotate(-1deg);"></div>
            <p class="text-sm text-[#7a6d45] font-bold font-['Anton'] tracking-wider">DELIVERED</p>
            <h3 class="text-4xl font-bold mt-2 text-emerald-800 font-['Special_Elite']">${data.resolvedTickets}</h3>
          </div>
        `;
        
        const activityBox = document.getElementById('recent-activity-list');
        if (activityBox) {
          state.recentCustomerIntel = data.recentActivities || [];
          if (state.customerIntelPage === undefined) state.customerIntelPage = 0;
          
          window.renderCustomerIntelPage = function() {
            const box = document.getElementById('recent-activity-list');
            if (!box || !state.recentCustomerIntel) return;
            
            const itemsPerPage = 4;
            const totalPages = Math.ceil(state.recentCustomerIntel.length / itemsPerPage) || 1;
            if (state.customerIntelPage >= totalPages) state.customerIntelPage = Math.max(0, totalPages - 1);
            
            const start = state.customerIntelPage * itemsPerPage;
            const currentItems = state.recentCustomerIntel.slice(start, start + itemsPerPage);
            
            // Paper flip/slide animation out
            box.style.transform = 'rotateX(90deg) translateY(-10px)';
            box.style.opacity = '0';
            box.style.transition = 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)';
            
            setTimeout(() => {
              let html = currentItems.length ? currentItems.map(a => `
                <div class="flex items-start space-x-3 text-sm pb-3 border-b border-black/10 last:border-0">
                  <span class="text-[#64181c] font-bold font-['Special_Elite']">-</span>
                  <div>
                    <p class="text-[#2b1e16] font-['Courier_Prime'] font-bold uppercase"><span class="font-black bg-black/10 px-1 mr-1">${a.title}</span> ${a.description}</p>
                    <p class="text-xs text-[#7a6d45] font-bold mt-1">${new Date(a.created_at).toLocaleString()}</p>
                  </div>
                </div>
              `).join('') : '<p class="text-[#7a6d45] font-[\'Special_Elite\'] text-lg font-bold">No recent intel intercepted.</p>';
              
              if (totalPages > 1) {
                html += `
                  <div class="flex justify-between items-center mt-4 pt-3 border-t-2 border-black/20">
                    <button onclick="changeCustomerIntelPage(-1)" class="px-3 py-1 bg-[#2b1e16] text-[#eae4d3] hover:bg-black font-black font-['Anton'] tracking-widest text-xs uppercase shadow-[2px_2px_0_rgba(0,0,0,0.5)] active:translate-y-[2px] active:shadow-none transition border-2 border-black disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none disabled:active:translate-y-0" ${state.customerIntelPage === 0 ? 'disabled' : ''}>PREV PAGE</button>
                    <span class="text-xs font-black font-['Anton'] tracking-widest text-[#2b1e16]">PAGE ${state.customerIntelPage + 1} OF ${totalPages}</span>
                    <button onclick="changeCustomerIntelPage(1)" class="px-3 py-1 bg-[#2b1e16] text-[#eae4d3] hover:bg-black font-black font-['Anton'] tracking-widest text-xs uppercase shadow-[2px_2px_0_rgba(0,0,0,0.5)] active:translate-y-[2px] active:shadow-none transition border-2 border-black disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none disabled:active:translate-y-0" ${state.customerIntelPage >= totalPages - 1 ? 'disabled' : ''}>NEXT PAGE</button>
                  </div>
                `;
              }
              
              box.innerHTML = html;
              
              // Animation in
              box.style.transform = 'rotateX(0deg) translateY(0)';
              box.style.opacity = '1';
            }, 300);
          };

          window.changeCustomerIntelPage = function(dir) {
            state.customerIntelPage += dir;
            window.renderCustomerIntelPage();
          };

          // Initial render without animation
          activityBox.style.transform = 'rotateX(0deg) translateY(0)';
          activityBox.style.opacity = '1';
          activityBox.style.transition = 'none';
          setTimeout(() => {
            activityBox.style.transition = 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)';
            window.renderCustomerIntelPage();
          }, 0);
        }

      } else if (state.user.role === 'agent' || state.user.role === 'chef') {
        const data = await apiRequest('/api/dashboard/agent');
        if (data.error) {
          box.innerHTML = `<div class="col-span-full p-6 text-center text-rose-500 bg-black/80 font-['Courier_Prime'] border border-rose-800 font-bold">System Error: ${data.error}</div>`;
          return;
        }
        
        let pendingApprovalBanner = '';
        if (data.pendingApprovals > 0) {
          pendingApprovalBanner = `
            <div class="col-span-full mb-4 bg-amber-400 text-black p-3 border-4 border-amber-600 font-black tracking-widest flex items-center justify-between font-['Anton'] uppercase shadow-[0_4px_0_rgba(217,119,6,1)] animate-pulse cursor-pointer" onclick="navigate('tickets')">
              <div class="flex items-center">
                <span class="material-icons mr-2 text-2xl">warning</span>
                <span>// ${data.pendingApprovals} ORDERS PENDING APPROVAL //</span>
              </div>
              <span class="material-icons">arrow_forward</span>
            </div>
          `;
        }

        box.innerHTML = `
          ${pendingApprovalBanner}
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 col-span-full mb-6">
            <div class="relative bg-[#eae4d3] p-6 shadow-[inset_0_0_10px_rgba(0,0,0,0.1)] border-2 border-[#2b1e16] transform -rotate-1 hover:rotate-0 transition-transform cursor-pointer" onclick="navigate('tickets')">
              <div class="push-pin opacity-100" style="background: radial-gradient(circle at 30% 30%, #333, #000);"></div>
              <p class="text-xs text-[#7a6d45] font-black font-['Anton'] tracking-widest uppercase">MY ORDERS</p>
              <h3 class="text-5xl font-black mt-2 text-[#2b1e16] font-['Special_Elite']">${data.assignedTickets}</h3>
            </div>
            <div class="relative bg-[#eae4d3] p-6 shadow-[inset_0_0_10px_rgba(0,0,0,0.1)] border-2 border-[#64181c] transform rotate-1 hover:rotate-0 transition-transform cursor-pointer" onclick="navigate('tickets')">
              <div class="push-pin opacity-100" style="background: radial-gradient(circle at 30% 30%, #ff4d4d, #990000);"></div>
              <p class="text-xs text-rose-800 font-black font-['Anton'] tracking-widest uppercase">URGENT ORDERS</p>
              <h3 class="text-5xl font-black mt-2 text-[#64181c] font-['Special_Elite']">${data.highPriorityTickets}</h3>
            </div>
            <div class="relative bg-[#eae4d3] p-6 shadow-[inset_0_0_10px_rgba(0,0,0,0.1)] border-2 border-indigo-900 transform -rotate-1 hover:rotate-0 transition-transform cursor-pointer" onclick="navigate('tickets')">
              <div class="push-pin opacity-100" style="background: radial-gradient(circle at 30% 30%, #6366f1, #312e81);"></div>
              <p class="text-xs text-indigo-800 font-black font-['Anton'] tracking-widest uppercase">NEW ORDERS</p>
              <h3 class="text-5xl font-black mt-2 text-indigo-900 font-['Special_Elite']">${data.unassignedTickets}</h3>
            </div>
            <div class="relative bg-[#eae4d3] p-6 shadow-[inset_0_0_10px_rgba(0,0,0,0.1)] border-2 border-amber-900 transform rotate-1 hover:rotate-0 transition-transform cursor-pointer" onclick="navigate('tickets')">
              <div class="push-pin opacity-100" style="background: radial-gradient(circle at 30% 30%, #f59e0b, #78350f);"></div>
              <p class="text-xs text-amber-800 font-black font-['Anton'] tracking-widest uppercase">WAITING FOR DELIVERY</p>
              <h3 class="text-5xl font-black mt-2 text-amber-900 font-['Special_Elite']">${data.customerAwaiting}</h3>
            </div>
          </div>
          <div class="col-span-full">
            <h4 class="text-xl font-black font-['Anton'] tracking-widest text-[#2b1e16] uppercase mb-4 border-b-4 border-[#2b1e16] pb-2 inline-block">RECENT KITCHEN ACTIVITY</h4>
            <div class="bg-[#fcf8cc] border-4 border-[#d6cfa1] p-6 shadow-[5px_5px_0_rgba(0,0,0,0.2)]">
              ${(data.recentCustomerIntel || []).length ? (data.recentCustomerIntel || []).map(a => `
                <div class="flex items-start space-x-4 pb-4 mb-4 border-b-2 border-[#d6cfa1] last:border-0 last:pb-0 last:mb-0 relative">
                  <div class="absolute left-[-32px] top-1 w-3 h-3 rounded-full bg-[#64181c] shadow-[0_0_5px_rgba(100,24,28,0.5)]"></div>
                  <div class="flex-1">
                    <p class="text-[#2b1e16] font-['Courier_Prime'] font-bold text-sm uppercase"><span class="bg-[#64181c] text-white px-2 py-0.5 mr-2 shadow-sm font-['Anton'] tracking-widest">ORDER #${a.ticket_id}</span> ${a.title}</p>
                    <p class="text-[#4a3b32] font-['Courier_Prime'] mt-1 text-sm bg-white/50 p-2 border border-black/10">"${a.description}"</p>
                    <p class="text-[10px] text-[#7a6d45] font-black tracking-widest font-['Anton'] mt-2 uppercase">${new Date(a.created_at).toLocaleString()}</p>
                  </div>
                  <button onclick="openTicketDetailModal(${a.ticket_id})" class="flex-shrink-0 bg-[#2b1e16] text-[#eae4d3] hover:bg-black px-3 py-1.5 font-black font-['Anton'] tracking-widest text-xs uppercase shadow-[2px_2px_0_rgba(0,0,0,0.5)] active:translate-y-[2px] active:shadow-none transition border-2 border-[#eae4d3]">VIEW ORDER</button>
                </div>
              `).join('') : `
                <div class="flex flex-col items-center justify-center py-8 opacity-70">
                  <span class="material-icons text-5xl text-[#7a6d45] mb-2">find_in_page</span>
                  <p class="text-[#7a6d45] font-['Special_Elite'] text-lg font-bold">No recent activity recorded on assigned targets.</p>
                </div>
              `}
            </div>
          </div>
        `;
      } else if (state.user.role === 'delivery') {
        const data = await apiRequest('/api/dashboard/delivery');
        if (data.error) {
          box.innerHTML = `<div class="col-span-full p-6 text-center text-rose-500 bg-black/80 font-['Courier_Prime'] border border-rose-800 font-bold">System Error: ${data.error}</div>`;
          return;
        }

        box.innerHTML = `
          <div class="grid grid-cols-1 md:grid-cols-5 gap-4 col-span-full mb-6">
            <div class="relative bg-[#eae4d3] p-6 shadow-lg border-2 border-gray-500 transform rotate-1 hover:rotate-0 transition-transform cursor-pointer" onclick="navigate('tickets')">
              <div class="push-pin opacity-100" style="background: radial-gradient(circle at 30% 30%, #9ca3af, #374151);"></div>
              <p class="text-xs text-gray-800 font-bold font-['Anton'] tracking-wider">INCOMING</p>
              <h3 class="text-3xl font-bold mt-2 text-gray-900 font-['Special_Elite']">${data.incomingOrders}</h3>
            </div>
            <div class="relative bg-[#eae4d3] p-6 shadow-lg border-2 border-sky-500 transform -rotate-1 hover:rotate-0 transition-transform cursor-pointer" onclick="navigate('tickets')">
              <div class="push-pin opacity-100" style="background: radial-gradient(circle at 30% 30%, #38bdf8, #0369a1);"></div>
              <p class="text-xs text-sky-800 font-bold font-['Anton'] tracking-wider">PREPARING</p>
              <h3 class="text-3xl font-bold mt-2 text-sky-900 font-['Special_Elite']">${data.preparingOrders}</h3>
            </div>
            <div class="relative bg-[#eae4d3] p-6 shadow-lg border-2 border-blue-900 transform rotate-1 hover:rotate-0 transition-transform cursor-pointer" onclick="navigate('tickets')">
              <div class="push-pin opacity-100" style="background: radial-gradient(circle at 30% 30%, #3b82f6, #1e3a5f);"></div>
              <p class="text-xs text-blue-800 font-bold font-['Anton'] tracking-wider">READY (PICKUP)</p>
              <h3 class="text-3xl font-bold mt-2 text-blue-900 font-['Special_Elite']">${data.pendingPickups}</h3>
            </div>
            <div class="relative bg-[#eae4d3] p-6 shadow-lg border-2 border-amber-900 transform -rotate-1 hover:rotate-0 transition-transform cursor-pointer" onclick="navigate('tickets')">
              <div class="push-pin opacity-100" style="background: radial-gradient(circle at 30% 30%, #f59e0b, #78350f);"></div>
              <p class="text-xs text-amber-800 font-bold font-['Anton'] tracking-wider">IN TRANSIT</p>
              <h3 class="text-3xl font-bold mt-2 text-amber-900 font-['Special_Elite']">${data.activeDeliveries}</h3>
            </div>
            <div class="relative bg-[#eae4d3] p-6 shadow-lg border-2 border-emerald-900 transform rotate-2 hover:rotate-0 transition-transform cursor-pointer" onclick="navigate('tickets')">
              <div class="push-pin opacity-100" style="background: radial-gradient(circle at 30% 30%, #4ade80, #166534);"></div>
              <p class="text-xs text-emerald-800 font-bold font-['Anton'] tracking-wider">COMPLETED</p>
              <h3 class="text-3xl font-bold mt-2 text-emerald-900 font-['Special_Elite']">${data.completedToday}</h3>
            </div>
          </div>
          <div class="col-span-full">
            <h4 class="text-xl font-black font-['Anton'] tracking-widest text-[#2b1e16] uppercase mb-4 border-b-4 border-[#2b1e16] pb-2 inline-block">RECENT DELIVERIES</h4>
            <div class="bg-[#fcf8cc] border-4 border-[#d6cfa1] p-6 shadow-[5px_5px_0_rgba(0,0,0,0.2)]">
              ${(data.recentDeliveries || []).length ? (data.recentDeliveries || []).slice(0, 10).map(a => `
                <div class="flex items-start space-x-4 pb-4 mb-4 border-b-2 border-[#d6cfa1] last:border-0 last:pb-0 last:mb-0 relative">
                  <div class="absolute left-[-32px] top-1 w-3 h-3 rounded-full bg-blue-500 shadow-[0_0_5px_rgba(59,130,246,0.5)]"></div>
                  <div class="flex-1">
                    <p class="text-[#2b1e16] font-['Courier_Prime'] font-bold text-sm uppercase"><span class="bg-blue-600 text-white px-2 py-0.5 mr-2 shadow-sm font-['Anton'] tracking-widest">ORDER #${a.ticket_id}</span> ${a.title}</p>
                    <p class="text-[#4a3b32] font-['Courier_Prime'] mt-1 text-sm bg-white/50 p-2 border border-black/10">Customer: ${a.customer_name} | Status: ${a.status}</p>
                    <p class="text-[10px] text-[#7a6d45] font-black tracking-widest font-['Anton'] mt-2 uppercase">${new Date(a.created_at).toLocaleString()}</p>
                  </div>
                  <button onclick="openTicketDetailModal(${a.ticket_id})" class="flex-shrink-0 bg-blue-600 text-white hover:bg-blue-800 px-3 py-1.5 font-black font-['Anton'] tracking-widest text-xs uppercase shadow-[2px_2px_0_rgba(0,0,0,0.5)] active:translate-y-[2px] active:shadow-none transition border-2 border-white">VIEW ORDER</button>
                </div>
              `).join('') : `
                <div class="flex flex-col items-center justify-center py-8 opacity-70">
                  <span class="material-icons text-5xl text-[#7a6d45] mb-2">local_shipping</span>
                  <p class="text-[#7a6d45] font-['Special_Elite'] text-lg font-bold">No delivery activity recorded.</p>
                </div>
              `}
            </div>
          </div>
        `;
      } else {
        // Admin
        const data = await apiRequest('/api/dashboard/admin');
        if (data.error) {
          box.innerHTML = `<div class="col-span-full p-6 text-center text-rose-500 bg-black/80 font-['Courier_Prime'] border border-rose-800 font-bold">System Error: ${data.error}</div>`;
          return;
        }
        
        let adminPendingBanner = '';
        if (data.pendingApprovals && data.pendingApprovals.length > 0) {
          adminPendingBanner = `
            <div class="col-span-full mb-4 bg-amber-400 text-black p-3 border-4 border-amber-600 font-black tracking-widest flex items-center justify-between font-['Anton'] uppercase shadow-[0_4px_0_rgba(217,119,6,1)] animate-pulse cursor-pointer">
              <div class="flex items-center">
                <span class="material-icons mr-2 text-2xl">warning</span>
                <span>// ${data.pendingApprovals.length} COMMAND AUTHORIZATION(S) REQUIRE YOUR SIGNATURE //</span>
              </div>
            </div>
          `;
        }

        box.innerHTML = `
          ${adminPendingBanner}
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4 col-span-full mb-6">
            <div class="relative bg-[#eae4d3] p-6 shadow-lg border-2 border-slate-800 transform rotate-1 hover:rotate-0 transition-transform cursor-pointer">
              <div class="push-pin opacity-100" style="background: radial-gradient(circle at 30% 30%, #888, #444);"></div>
              <p class="text-sm text-[#7a6d45] font-bold font-['Anton'] tracking-wider">KITCHEN CAPACITY</p>
              <h3 class="text-4xl font-bold mt-2 text-slate-900 font-['Special_Elite']">${data.globalTickets}</h3>
            </div>
            <div class="relative bg-[#eae4d3] p-6 shadow-lg border-2 border-blue-900 transform -rotate-1 hover:rotate-0 transition-transform cursor-pointer" onclick="exportDatabase()">
              <div class="push-pin opacity-100" style="background: radial-gradient(circle at 30% 30%, #3b82f6, #1e3a5f);"></div>
              <p class="text-sm text-blue-800 font-bold font-['Anton'] tracking-wider">BACKUP SYSTEM</p>
              <h3 class="text-2xl font-bold mt-2 text-blue-900 font-['Special_Elite'] uppercase">EXPORT DB</h3>
            </div>
            <div class="relative bg-[#eae4d3] p-6 shadow-lg border-2 border-emerald-900 transform rotate-2 hover:rotate-0 transition-transform cursor-pointer" onclick="openImportDbModal()">
              <div class="push-pin opacity-100" style="background: radial-gradient(circle at 30% 30%, #4ade80, #166534);"></div>
              <p class="text-sm text-emerald-800 font-bold font-['Anton'] tracking-wider">RESTORE SYSTEM</p>
              <h3 class="text-2xl font-bold mt-2 text-emerald-900 font-['Special_Elite'] uppercase">IMPORT DB</h3>
            </div>
            <div class="relative bg-[#eae4d3] p-6 shadow-lg border-2 border-rose-900 transform rotate-2 hover:rotate-0 transition-transform cursor-pointer">
              <div class="push-pin opacity-100" style="background: radial-gradient(circle at 30% 30%, #f43f5e, #9f1239);"></div>
              <p class="text-sm text-rose-800 font-bold font-['Anton'] tracking-wider">ESCALATED THREATS</p>
              <h3 class="text-4xl font-bold mt-2 text-rose-900 font-['Special_Elite']">${data.escalatedTickets}</h3>
            </div>
          </div>
          <div class="col-span-full">
            <h4 class="text-xl font-black font-['Anton'] tracking-widest text-[#2b1e16] uppercase mb-4 border-b-4 border-[#2b1e16] pb-2 inline-block">AUTHORIZATION QUEUE</h4>
            <div class="bg-[#fcf8cc] border-4 border-[#d6cfa1] p-6 shadow-[5px_5px_0_rgba(0,0,0,0.2)]">
              ${(data.pendingApprovals || []).length ? (data.pendingApprovals || []).map(a => `
                <div class="flex items-start space-x-4 pb-4 mb-4 border-b-2 border-[#d6cfa1] last:border-0 last:pb-0 last:mb-0 relative">
                  <div class="absolute left-[-32px] top-1 w-3 h-3 rounded-full bg-amber-500 shadow-[0_0_5px_rgba(245,158,11,0.5)]"></div>
                  <div class="flex-1">
                    <p class="text-[#2b1e16] font-['Courier_Prime'] font-bold text-sm uppercase"><span class="bg-amber-500 text-white px-2 py-0.5 mr-2 shadow-sm font-['Anton'] tracking-widest">ORDER #${a.ticket_id}</span> ${a.ticket_title}</p>
                    <p class="text-[#4a3b32] font-['Courier_Prime'] mt-1 text-sm bg-white/50 p-2 border border-black/10">"Command Authorization required."</p>
                  </div>
                  <button onclick="openTicketDetailModal(${a.ticket_id})" class="flex-shrink-0 bg-[#64181c] text-white hover:bg-black px-3 py-1.5 font-black font-['Anton'] tracking-widest text-xs uppercase shadow-[2px_2px_0_rgba(0,0,0,0.5)] active:translate-y-[2px] active:shadow-none transition border-2 border-white">EVALUATE DOSSIER</button>
                </div>
              `).join('') : `
                <div class="flex flex-col items-center justify-center py-8 opacity-70">
                  <span class="material-icons text-5xl text-[#7a6d45] mb-2">verified</span>
                  <p class="text-[#7a6d45] font-['Special_Elite'] text-lg font-bold">No active command authorizations required.</p>
                </div>
              `}
            </div>
          </div>
          <div class="col-span-full mt-6">
            <h4 class="text-xl font-black font-['Anton'] tracking-widest text-[#2b1e16] uppercase mb-4 border-b-4 border-[#2b1e16] pb-2 inline-block">SYSTEM INTEL FEED</h4>
            <div class="bg-[#fcf8cc] border-4 border-[#d6cfa1] p-6 shadow-[5px_5px_0_rgba(0,0,0,0.2)]">
              ${(data.recentActivities || []).length ? (data.recentActivities || []).slice(0, 10).map(a => `
                <div class="flex items-start space-x-4 pb-4 mb-4 border-b-2 border-[#d6cfa1] last:border-0 last:pb-0 last:mb-0 relative">
                  <div class="absolute left-[-32px] top-1 w-3 h-3 rounded-full bg-slate-800 shadow-[0_0_5px_rgba(30,41,59,0.5)]"></div>
                  <div class="flex-1">
                    <p class="text-[#2b1e16] font-['Courier_Prime'] font-bold text-sm uppercase"><span class="bg-slate-800 text-white px-2 py-0.5 mr-2 shadow-sm font-['Anton'] tracking-widest">ORDER #${a.ticket_id}</span> ${a.title}</p>
                    <p class="text-[#4a3b32] font-['Courier_Prime'] mt-1 text-sm bg-white/50 p-2 border border-black/10">"${a.description}"</p>
                    <p class="text-[10px] text-[#7a6d45] font-black tracking-widest font-['Anton'] mt-2 uppercase">${new Date(a.created_at).toLocaleString()}</p>
                  </div>
                  <button onclick="openTicketDetailModal(${a.ticket_id})" class="flex-shrink-0 bg-[#2b1e16] text-[#eae4d3] hover:bg-black px-3 py-1.5 font-black font-['Anton'] tracking-widest text-xs uppercase shadow-[2px_2px_0_rgba(0,0,0,0.5)] active:translate-y-[2px] active:shadow-none transition border-2 border-[#eae4d3]">VIEW ORDER</button>
                </div>
              `).join('') : `
                <div class="flex flex-col items-center justify-center py-8 opacity-70">
                  <span class="material-icons text-5xl text-[#7a6d45] mb-2">find_in_page</span>
                  <p class="text-[#7a6d45] font-['Special_Elite'] text-lg font-bold">No recent system intel intercepted.</p>
                </div>
              `}
            </div>
          </div>
        `;
      }
    } catch (e) {
      console.error(e);
    }
  }, 100);

  const roleColors = {
    'customer': 'from-sky-500 to-indigo-500',
    'agent': 'from-emerald-600 to-teal-700',
    'delivery': 'from-blue-500 to-blue-800',
    'admin': 'from-slate-800 to-slate-900 dark:from-black dark:to-slate-800'
  };

  const headerColor = roleColors[state.user.role] || 'from-indigo-600 to-purple-600';

  return `
    <div class="space-y-8 h-full overflow-y-auto pb-20 px-4">
      <div class="p-8 bg-transparent border-b-4 border-black/80 flex items-center justify-between relative overflow-hidden">
        <div class="absolute inset-0 bg-[#eae4d3] opacity-90 backdrop-blur border-t-8 border-rose-800 -z-10 shadow-[0_10px_20px_rgba(0,0,0,0.5)] transform -skew-x-2 scale-105"></div>
        <div>
          <p class="text-[#64181c] font-black uppercase tracking-widest font-['Anton'] text-lg">TOP SECRET // CLASSIFIED</p>
          <h1 class="text-5xl font-black mt-2 font-['Special_Elite'] text-[#2b1e16] uppercase">AGENT ${state.user.username}</h1>
          <p class="text-[#2b1e16] mt-2 font-bold font-['Courier_Prime']">CLEARANCE LEVEL: ${state.user.role.toUpperCase()}</p>
        </div>
      </div>
      
      <div id="analytics-card-grid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 mt-4">
        <!-- Skeleton Loaders themed as blank paper -->
        <div class="h-32 bg-[#eae4d3]/50 border-2 border-dashed border-black/30 rounded"></div>
        <div class="h-32 bg-[#eae4d3]/50 border-2 border-dashed border-black/30 rounded"></div>
        <div class="h-32 bg-[#eae4d3]/50 border-2 border-dashed border-black/30 rounded"></div>
      </div>

      ${state.user.role === 'customer' ? `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-8 mt-8">
          <div class="relative bg-[#eae4d3] p-8 shadow-xl border-2 border-black transform rotate-1">
            <div class="absolute -top-4 left-1/2 -translate-x-1/2 w-16 h-8 bg-white/50 backdrop-blur-sm border border-black/10 shadow-sm" style="transform: rotate(-1deg);"></div>
            <h3 class="text-2xl font-black mb-6 text-[#2b1e16] font-['Anton'] tracking-widest border-b-2 border-black/20 pb-2">ACTION REQUIRED</h3>
            <button onclick="navigate('tickets'); setTimeout(openCreateTicketModal, 100);" class="w-full bg-[#64181c] hover:bg-black text-white px-6 py-4 font-bold font-['Special_Elite'] text-xl transition shadow-xl border-4 border-[#64181c] hover:border-black transform hover:-translate-y-1">
              FILE NEW REPORT
            </button>
          </div>
          
          <div class="relative bg-[#fcf8cc] p-8 shadow-xl border border-[#d6cfa1] transform -rotate-1">
            <div class="push-pin opacity-100" style="background: radial-gradient(circle at 30% 30%, #444, #111); top: 10px; left: 10px;"></div>
            <h3 class="text-2xl font-black mb-6 text-[#2b1e16] font-['Anton'] tracking-widest border-b-2 border-black/20 pb-2 pl-6">INTEL FEED</h3>
            <div id="recent-activity-list" class="space-y-4">
              <div class="h-4 bg-black/10 w-3/4 rounded"></div>
              <div class="h-4 bg-black/10 w-1/2 rounded"></div>
            </div>
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

function getTicketsViewTemplate() {
  setTimeout(loadTickets, 100);

  if (state.user.role === 'delivery') {
    return `
      <div class="space-y-6 h-full flex flex-col px-4">
        <h2 class="text-4xl font-black text-slate-800 dark:text-white font-['Special_Elite'] drop-shadow-md">DELIVERY BOARD</h2>
        <div class="flex-1 flex gap-6 overflow-x-auto pb-6">
          <div class="flex-1 min-w-[280px] bg-[#eae4d3] rounded-lg shadow-inner border-[3px] border-[#2b1e16] flex flex-col">
            <h3 class="bg-gray-300 text-gray-900 font-black p-4 text-center rounded-t-sm font-['Anton'] tracking-widest text-2xl border-b-[3px] border-[#2b1e16] uppercase shadow-sm">INCOMING</h3>
            <div id="kanban-incoming" class="flex-1 p-4 space-y-4 overflow-y-auto min-h-[200px]" ondragover="allowDrop(event)" ondrop="dropTicket(event, 'incoming')"></div>
          </div>
          <div class="flex-1 min-w-[280px] bg-[#eae4d3] rounded-lg shadow-inner border-[3px] border-[#2b1e16] flex flex-col">
            <h3 class="bg-sky-300 text-sky-900 font-black p-4 text-center rounded-t-sm font-['Anton'] tracking-widest text-2xl border-b-[3px] border-[#2b1e16] uppercase shadow-sm">PREPARING</h3>
            <div id="kanban-preparing" class="flex-1 p-4 space-y-4 overflow-y-auto min-h-[200px]" ondragover="allowDrop(event)" ondrop="dropTicket(event, 'preparing')"></div>
          </div>
          <div class="flex-1 min-w-[280px] bg-[#eae4d3] rounded-lg shadow-inner border-[3px] border-[#2b1e16] flex flex-col">
            <h3 class="bg-blue-300 text-blue-900 font-black p-4 text-center rounded-t-sm font-['Anton'] tracking-widest text-2xl border-b-[3px] border-[#2b1e16] uppercase shadow-sm">READY</h3>
            <div id="kanban-pickup" class="flex-1 p-4 space-y-4 overflow-y-auto min-h-[200px]" ondragover="allowDrop(event)" ondrop="dropTicket(event, 'ready')"></div>
          </div>
          <div class="flex-1 min-w-[280px] bg-[#eae4d3] rounded-lg shadow-inner border-[3px] border-[#2b1e16] flex flex-col">
            <h3 class="bg-amber-300 text-amber-900 font-black p-4 text-center rounded-t-sm font-['Anton'] tracking-widest text-2xl border-b-[3px] border-[#2b1e16] uppercase shadow-sm">IN TRANSIT</h3>
            <div id="kanban-transit" class="flex-1 p-4 space-y-4 overflow-y-auto min-h-[200px]" ondragover="allowDrop(event)" ondrop="dropTicket(event, 'out_for_delivery')"></div>
          </div>
          <div class="flex-1 min-w-[280px] bg-[#eae4d3] rounded-lg shadow-inner border-[3px] border-[#2b1e16] flex flex-col">
            <h3 class="bg-emerald-300 text-emerald-900 font-black p-4 text-center rounded-t-sm font-['Anton'] tracking-widest text-2xl border-b-[3px] border-[#2b1e16] uppercase shadow-sm">DELIVERED</h3>
            <div id="kanban-delivered" class="flex-1 p-4 space-y-4 overflow-y-auto min-h-[200px]"></div>
          </div>
        </div>
      </div>
    `;
  }

  if (state.user.role === 'chef') {
    return `
      <div class="space-y-6 h-full flex flex-col px-4">
        <h2 class="text-4xl font-black text-slate-800 dark:text-white font-['Special_Elite'] drop-shadow-md">KITCHEN KANBAN BOARD</h2>
        <div class="flex-1 flex gap-6 overflow-x-auto pb-6">
          <div class="flex-1 min-w-[300px] bg-[#eae4d3] rounded-lg shadow-inner border-[3px] border-[#2b1e16] flex flex-col">
            <h3 class="bg-amber-300 text-amber-900 font-black p-4 text-center rounded-t-sm font-['Anton'] tracking-widest text-2xl border-b-[3px] border-[#2b1e16] uppercase shadow-sm">PENDING</h3>
            <div id="kanban-pending" class="flex-1 p-4 space-y-4 overflow-y-auto min-h-[200px]" ondragover="allowDrop(event)" ondrop="dropTicket(event, 'pending')"></div>
          </div>
          <div class="flex-1 min-w-[300px] bg-[#eae4d3] rounded-lg shadow-inner border-[3px] border-[#2b1e16] flex flex-col">
            <h3 class="bg-sky-300 text-sky-900 font-black p-4 text-center rounded-t-sm font-['Anton'] tracking-widest text-2xl border-b-[3px] border-[#2b1e16] uppercase shadow-sm">PREPARING</h3>
            <div id="kanban-preparing" class="flex-1 p-4 space-y-4 overflow-y-auto min-h-[200px]" ondragover="allowDrop(event)" ondrop="dropTicket(event, 'preparing')"></div>
          </div>
          <div class="flex-1 min-w-[300px] bg-[#eae4d3] rounded-lg shadow-inner border-[3px] border-[#2b1e16] flex flex-col">
            <h3 class="bg-emerald-300 text-emerald-900 font-black p-4 text-center rounded-t-sm font-['Anton'] tracking-widest text-2xl border-b-[3px] border-[#2b1e16] uppercase shadow-sm">COMPLETED</h3>
            <div id="kanban-completed" class="flex-1 p-4 space-y-4 overflow-y-auto min-h-[200px]" ondragover="allowDrop(event)" ondrop="dropTicket(event, 'ready')"></div>
          </div>
        </div>
      </div>
    `;
  }

  return `
    <div class="space-y-6 h-full flex flex-col">
      <div class="flex justify-between items-center px-4 flex-wrap gap-4">
        <div class="flex flex-col md:flex-row md:items-center gap-4">
          <h2 class="text-4xl font-black text-slate-800 dark:text-white font-['Special_Elite'] drop-shadow-md">TICKET REGISTRY BOARD</h2>
          <div class="flex space-x-2">
            <button onclick="state.ticketFilter = 'active'; renderApp();" class="px-4 py-1 text-sm font-bold font-['Courier_Prime'] uppercase transition-colors ${state.ticketFilter !== 'closed' ? 'bg-[#3d2710] text-[#eae4d3] shadow-[2px_2px_0_rgba(0,0,0,0.5)]' : 'bg-transparent text-slate-600 hover:text-black border-2 border-transparent hover:border-black'}">Active Files</button>
            <button onclick="state.ticketFilter = 'closed'; renderApp();" class="px-4 py-1 text-sm font-bold font-['Courier_Prime'] uppercase transition-colors ${state.ticketFilter === 'closed' ? 'bg-[#3d2710] text-[#eae4d3] shadow-[2px_2px_0_rgba(0,0,0,0.5)]' : 'bg-transparent text-slate-600 hover:text-black border-2 border-transparent hover:border-black'}">Cold Cases (Closed)</button>
          </div>
        </div>
        <div class="flex items-center space-x-4 flex-1 md:flex-initial">
          <div class="relative w-full md:w-64">
            <span class="material-icons absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">search</span>
            <input type="text" id="archive-search" placeholder="Search issues..." class="w-full pl-10 pr-4 py-2 border-2 border-slate-700 bg-[#eae4d3] dark:bg-slate-800 text-[#2b1e16] dark:text-white rounded-md font-['Courier_Prime'] focus:outline-none focus:border-blue-500 shadow-inner" onkeyup="clearTimeout(window.searchTimeout); window.searchTimeout = setTimeout(() => { state.searchQuery = this.value; renderTicketsTable(); }, 250);" value="${state.searchQuery || ''}" />
          </div>
          ${state.user.role === 'customer' ? `
            <button onclick="openCreateTicketModal()" class="bg-red-800 hover:bg-red-900 text-white px-6 py-2 rounded-lg font-bold font-['Anton'] tracking-widest transition shadow-xl flex items-center space-x-2 border-2 border-black transform hover:scale-105 whitespace-nowrap">
              <span class="material-icons text-sm">add</span> <span>NEW CASE</span>
            </button>
          ` : ''}
        </div>
      </div>

      <div class="flex-1 overflow-y-auto overflow-x-hidden p-6 pb-20">
        <div id="tickets-table-body" class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-8">
          <div class="p-8 text-center text-slate-500 font-['Courier_Prime'] col-span-full">Gathering evidence...</div>
        </div>
      </div>
    </div>
  `;
}

function getInventoryViewTemplate() {
  setTimeout(loadInventory, 100);
  return `
    <div class="space-y-6 h-full flex flex-col">
      <div class="flex justify-between items-center px-4">
        <h2 class="text-4xl font-black text-slate-800 dark:text-white font-['Special_Elite'] drop-shadow-md">STOCK REGISTRY</h2>
        <div class="flex items-center space-x-4">
          <div class="relative">
            <span class="material-icons absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">warning</span>
            <input type="text" id="inventory-search" placeholder="Filter stock..." class="pl-10 pr-4 py-2 border-2 border-slate-700 bg-[#eae4d3] dark:bg-slate-800 text-[#2b1e16] dark:text-white rounded-md font-['Courier_Prime'] focus:outline-none" onkeyup="window.renderInventoryTable(this.value)">
          </div>
        </div>
      </div>
      <div class="flex-1 overflow-y-auto p-6 pb-20">
        <div id="inventory-table-body" class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          <div class="p-8 text-center text-slate-500 font-['Courier_Prime'] col-span-full">Scanning warehouse...</div>
        </div>
      </div>
    </div>
  `;
}

async function loadInventory() {
  const data = await apiRequest('/api/inventory');
  if (data && !data.error) {
    state.inventoryList = data;
    renderInventoryTable();
  } else {
    showToast("Failed to load stock levels.", "danger");
  }
}

window.renderInventoryTable = function(query = '') {
  const tbody = document.getElementById('inventory-table-body');
  if (!tbody || !state.inventoryList) return;

  const filtered = state.inventoryList.filter(i => i.item_name.toLowerCase().includes(query.toLowerCase()));

  tbody.innerHTML = filtered.map(i => {
    const isLow = i.quantity <= i.threshold;
    return `
      <div class="bg-white border-[3px] border-[#2b1e16] p-4 shadow-[4px_4px_0_rgba(0,0,0,0.5)] relative overflow-hidden">
        ${isLow ? '<div class="absolute top-0 right-0 bg-rose-600 text-white text-[10px] font-black px-2 py-1 uppercase tracking-tighter">LOW STOCK</div>' : ''}
        <h4 class="font-black text-lg text-[#2b1e16] font-['Anton'] uppercase mb-2">${i.item_name}</h4>
        <div class="flex justify-between items-center mt-4">
          <div class="flex flex-col">
            <span class="text-[10px] font-black text-slate-400 uppercase">Available</span>
            <span class="text-2xl font-black font-['Special_Elite'] ${isLow ? 'text-rose-600' : 'text-[#2b1e16]'}">${i.quantity} <span class="text-sm">${i.unit}</span></span>
          </div>
          <div class="flex items-center space-x-2">
            <button onclick="updateStock(${i.id}, -1)" class="w-8 h-8 bg-slate-200 hover:bg-rose-200 border-2 border-black flex items-center justify-center font-bold">-</button>
            <button onclick="updateStock(${i.id}, 1)" class="w-8 h-8 bg-slate-200 hover:bg-emerald-200 border-2 border-black flex items-center justify-center font-bold">+</button>
          </div>
        </div>
        <div class="mt-3 pt-2 border-t border-black/10 flex justify-between items-center">
          <span class="text-[10px] font-bold text-slate-400 uppercase">Thresh: ${i.threshold} ${i.unit}</span>
          <span class="text-[10px] font-bold text-slate-400 uppercase">${new Date(i.updated_at).toLocaleDateString()}</span>
        </div>
      </div>
    `;
  }).join('');
};

async function updateStock(id, delta) {
  const item = state.inventoryList.find(i => i.id === id);
  if (!item) return;
  const newQty = Math.max(0, item.quantity + delta);
  const data = await apiRequest(`/api/inventory/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ quantity: newQty })
  });
  if (!data.error) {
    item.quantity = newQty;
    renderInventoryTable();
    showToast(`Stock updated for ${item.item_name}.`);
  } else {
    showToast(data.error, 'danger');
  }
}

function getUsersViewTemplate() {
  setTimeout(loadUsers, 100);

  return `
    <div class="space-y-6 h-full flex flex-col">
      <div class="flex justify-between items-center px-4">
        <h2 class="text-4xl font-black text-slate-800 dark:text-white font-['Special_Elite'] drop-shadow-md">STAFF DOSSIERS</h2>
        <button onclick="openCreateUserModal()" class="bg-slate-800 hover:bg-black text-white px-6 py-2 rounded-lg font-bold font-['Anton'] tracking-widest transition shadow-xl flex items-center space-x-2 border-2 border-slate-500 transform hover:scale-105">
          <span class="material-icons text-sm">person_add</span> <span>PROVISION AGENT</span>
        </button>
      </div>

      <div class="flex-1 overflow-y-auto overflow-x-hidden p-6 pb-20">
        <div id="users-table-body" class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-8">
          <div class="p-8 text-center text-slate-500 font-['Courier_Prime'] col-span-full">Retrieving personnel files...</div>
        </div>
      </div>
    </div>
  `;
}

// Data Loaders and Renderers
async function loadTickets() {
  const filter = state.ticketFilter || 'active';
  const data = await apiRequest(`/api/tickets?filter=${filter}`);
  if (data && !data.error) {
    state.tickets = data;
    renderTicketsTable();
  } else {
    showToast("Failed to pull ticket matrix data payload.", "danger");
  }
}

function renderTicketsTable() {
  if (state.user.role === 'chef') {
    renderKanbanBoard();
    return;
  }

  if (state.user.role === 'delivery') {
    renderDeliveryKanban();
    return;
  }

  const tbody = document.getElementById('tickets-table-body');
  if (!tbody) return;

  let filteredTickets = state.tickets;
  if (state.searchQuery) {
    const q = state.searchQuery.toLowerCase();
    filteredTickets = state.tickets.filter(t => 
      t.title.toLowerCase().includes(q) || 
      t.description.toLowerCase().includes(q) || 
      t.status.toLowerCase().includes(q)
    ).sort((a, b) => {
      const aTitle = a.title.toLowerCase().includes(q) ? 1 : 0;
      const bTitle = b.title.toLowerCase().includes(q) ? 1 : 0;
      return bTitle - aTitle;
    });
  }

  if (filteredTickets.length === 0) {
    tbody.innerHTML = `
      <div class="col-span-full flex justify-center p-8 mt-10">
        <div class="polaroid flex flex-col relative transform rotate-2 max-w-sm w-full mx-auto shadow-[10px_10px_20px_rgba(0,0,0,0.5)]">
          <div class="push-pin opacity-100" style="background: radial-gradient(circle at 30% 30%, #444, #111);"></div>
          <div class="polaroid-img relative bg-[#eae4d3] items-center justify-center p-8 flex-col flex shadow-[inset_0_0_20px_rgba(0,0,0,0.2)] border-2 border-dashed border-black/20">
            <span class="material-icons text-6xl text-black/20 mb-4">folder_off</span>
            <div class="border-4 border-black/30 text-black/30 font-black text-2xl text-center uppercase tracking-widest px-4 py-2 transform -rotate-6" style="font-family: 'Anton', sans-serif;">NO EVIDENCE<br>FOUND</div>
          </div>
          <div class="polaroid-text text-[#2b1e16]/60">Case Files: Null</div>
        </div>
      </div>
    `;
    return;
  }

  tbody.innerHTML = filteredTickets.map(t => {
    // Hand-drawn SVG styling for priority
    const priorityIcon = t.priority === 'high' ? 
      `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" class="text-rose-700"><path d="M12 19V6M5 12l7-7 7 7"/></svg>` : 
      t.priority === 'low' ? 
      `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-emerald-700"><path d="M12 5v13M5 12l7 7 7-7"/></svg>` : 
      `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" class="text-amber-700"><path d="M5 12h14"/></svg>`;

    return `
      <div class="polaroid flex flex-col relative" onclick="openTicketDetailModal(${t.id})">
        <!-- Physical Push Pin Animation -->
        ${t.status === 'resolved' || t.status === 'closed' ? '<div class="push-pin stab-animation"></div>' : '<div class="push-pin opacity-100"></div>'}
        
        <div class="polaroid-img relative bg-[#eae4d3] items-center justify-center p-4 shadow-[inset_0_0_20px_rgba(0,0,0,0.2)]">
          <div class="absolute inset-0 bg-transparent border-2 border-black/10 pointer-events-none"></div>
          
          <h3 class="text-xl font-bold font-['Courier_Prime'] text-[#2b1e16] text-center z-10 break-words w-full line-clamp-3 leading-snug mt-2">${t.title}</h3>
          
          <div class="mt-auto pt-6 w-full flex justify-between items-end z-10 border-t border-black/20 mt-4">
            <div class="flex flex-col space-y-1 items-center">
              <span class="text-[10px] font-black uppercase text-[#64181c] font-['Anton'] tracking-widest">PRIORITY</span>
              ${priorityIcon}
            </div>
            
            <div class="flex flex-col items-center space-y-1">
              <span class="text-[10px] font-black uppercase text-[#64181c] font-['Anton'] tracking-widest">STATUS</span>
              <span class="font-bold text-sm uppercase font-['Special_Elite'] ${t.status === 'resolved' ? 'text-emerald-800' : 'text-[#2b1e16]'}">${t.status.replace('_', ' ')}</span>
            </div>
          </div>
          
          ${t.status === 'resolved' || t.status === 'closed' ? `
            <div class="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
              <div class="border-4 border-rose-700 text-rose-700 font-black text-3xl uppercase tracking-widest px-4 py-2 transform rotate-[-20deg] opacity-80" style="font-family: 'Anton', sans-serif; box-shadow: inset 0 0 0 2px rgba(190,18,60,0.5), 0 0 0 2px rgba(190,18,60,0.5);">CASE CLOSED</div>
            </div>
          ` : ''}
        </div>
        <div class="polaroid-text">Case #${t.id}</div>
      </div>
    `;
  }).join('');
}

window.renderKanbanBoard = function() {
  const pendingCol = document.getElementById('kanban-pending');
  const preparingCol = document.getElementById('kanban-preparing');
  const completedCol = document.getElementById('kanban-completed');
  if (!pendingCol || !preparingCol || !completedCol) return;

  pendingCol.innerHTML = '';
  preparingCol.innerHTML = '';
  completedCol.innerHTML = '';

  const calculateElapsed = (timestamp) => {
    const diff = Math.floor((new Date() - new Date(timestamp)) / 1000);
    const mins = Math.floor(diff / 60);
    const secs = diff % 60;
    return `${mins}m ${secs}s`;
  };

  state.tickets.forEach(t => {
    const isPreparing = t.status === 'preparing' || t.status === 'in_progress' || t.status === 'assigned';
    const timerHtml = isPreparing ? `
      <div class="absolute top-2 right-2 bg-black/80 text-amber-400 text-[10px] font-black px-2 py-0.5 rounded border border-amber-500 font-['Courier_Prime'] animate-pulse">
        PREP: <span id="timer-${t.id}">${calculateElapsed(t.updated_at)}</span>
      </div>
    ` : '';

    const cardHtml = `
      <div id="ticket-${t.id}" class="bg-white p-4 rounded shadow-[4px_4px_0_rgba(0,0,0,0.3)] border-2 border-[#2b1e16] cursor-move hover:scale-[1.02] transition-transform relative" draggable="true" ondragstart="dragTicket(event, ${t.id})" onclick="openTicketDetailModal(${t.id})">
        ${timerHtml}
        <div class="flex justify-between items-start mb-3 border-b-2 border-black/10 pb-2">
          <span class="text-sm font-black font-['Anton'] tracking-widest text-[#64181c] bg-red-100 px-2 py-0.5 rounded shadow-inner uppercase">ORDER #${t.id}</span>
          <span class="text-xs font-bold text-slate-500 font-['Courier_Prime']">${new Date(t.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
        </div>
        <h4 class="font-black text-lg mb-2 leading-snug font-['Special_Elite'] text-[#2b1e16] uppercase">${t.title}</h4>
        <p class="text-xs text-[#7a6d45] font-bold font-['Courier_Prime'] line-clamp-2">${t.description}</p>
        <div class="mt-4 pt-3 border-t-2 border-dashed border-black/20 flex justify-between items-center">
           <span class="text-[10px] font-black uppercase text-amber-700 bg-amber-100 px-2 rounded-full py-0.5 tracking-widest">DRAG TO UPDATE</span>
           ${t.priority === 'high' ? '<span class="material-icons text-rose-600 text-lg animate-pulse" title="High Priority">warning</span>' : ''}
        </div>
      </div>
    `;

    if (t.status === 'pending' || t.status === 'open' || t.status === 'new') {
      pendingCol.innerHTML += cardHtml;
    } else if (isPreparing) {
      preparingCol.innerHTML += cardHtml;
    } else if (t.status === 'ready' || t.status === 'completed' || t.status === 'resolved' || t.status === 'closed') {
      completedCol.innerHTML += cardHtml;
    }
  });

  // Start timers for preparing orders
  setInterval(() => {
    state.tickets.filter(t => t.status === 'preparing' || t.status === 'in_progress' || t.status === 'assigned').forEach(t => {
      const timerEl = document.getElementById(`timer-${t.id}`);
      if (timerEl) timerEl.innerText = `PREP: ${calculateElapsed(t.updated_at)}`;
    });
  }, 1000);
};

window.renderDeliveryKanban = function() {
  const incomingCol = document.getElementById('kanban-incoming');
  const preparingCol = document.getElementById('kanban-preparing');
  const pickupCol = document.getElementById('kanban-pickup');
  const transitCol = document.getElementById('kanban-transit');
  const deliveredCol = document.getElementById('kanban-delivered');
  if (!pickupCol || !transitCol || !deliveredCol) return;

  if (incomingCol) incomingCol.innerHTML = '';
  if (preparingCol) preparingCol.innerHTML = '';
  pickupCol.innerHTML = '';
  transitCol.innerHTML = '';
  deliveredCol.innerHTML = '';

  state.tickets.forEach(t => {
    // Determine drag capability
    const canDrag = (t.status === 'ready' || t.status === 'out_for_delivery');
    
    const cardHtml = `
      <div id="ticket-${t.id}" class="bg-white p-4 rounded shadow-[4px_4px_0_rgba(0,0,0,0.3)] border-2 border-[#2b1e16] ${canDrag ? 'cursor-move hover:scale-[1.02]' : 'cursor-pointer opacity-80'} transition-transform" ${canDrag ? `draggable="true" ondragstart="dragTicket(event, ${t.id})"` : ''} onclick="openTicketDetailModal(${t.id})">
        <div class="flex justify-between items-start mb-3 border-b-2 border-black/10 pb-2">
          <span class="text-sm font-black font-['Anton'] tracking-widest text-blue-700 bg-blue-100 px-2 py-0.5 rounded shadow-inner uppercase">ORDER #${t.id}</span>
          <span class="text-xs font-bold text-slate-500 font-['Courier_Prime']">${new Date(t.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
        </div>
        <h4 class="font-black text-lg mb-2 leading-snug font-['Special_Elite'] text-[#2b1e16] uppercase">${t.title}</h4>
        <p class="text-xs text-[#7a6d45] font-bold font-['Courier_Prime'] line-clamp-2">${t.description}</p>
        <div class="mt-4 pt-3 border-t-2 border-dashed border-black/20 flex justify-between items-center">
           ${canDrag ? '<span class="text-[10px] font-black uppercase text-blue-700 bg-blue-100 px-2 rounded-full py-0.5 tracking-widest">DRAG TO UPDATE</span>' : '<span class="text-[10px] font-black uppercase text-gray-500 bg-gray-200 px-2 rounded-full py-0.5 tracking-widest">WAITING</span>'}
           ${t.priority === 'high' ? '<span class="material-icons text-rose-600 text-lg animate-pulse" title="High Priority">warning</span>' : ''}
        </div>
      </div>
    `;

    if (t.status === 'pending' || t.status === 'accepted') {
      if (incomingCol) incomingCol.innerHTML += cardHtml;
    } else if (t.status === 'preparing') {
      if (preparingCol) preparingCol.innerHTML += cardHtml;
    } else if (t.status === 'ready') {
      pickupCol.innerHTML += cardHtml;
    } else if (t.status === 'out_for_delivery') {
      transitCol.innerHTML += cardHtml;
    } else if (t.status === 'delivered') {
      deliveredCol.innerHTML += cardHtml;
    }
  });
};

window.allowDrop = function(ev) {
  ev.preventDefault();
};

window.dragTicket = function(ev, id) {
  ev.dataTransfer.setData("ticketId", id);
};

window.dropTicket = async function(ev, targetStatus) {
  ev.preventDefault();
  const id = ev.dataTransfer.getData("ticketId");
  if (!id) return;

  const ticket = state.tickets.find(t => t.id == id);
  if (!ticket) return;

    if (ticket.status !== targetStatus) {
      const data = await apiRequest('/api/tickets/' + id + '/status', {
        method: 'PUT',
        body: JSON.stringify({ status: targetStatus })
      });
    if (data.error) {
      showToast(data.error, 'danger');
    } else {
      ticket.status = targetStatus;
      renderKanbanBoard();
      showToast('Order status updated to ' + targetStatus.toUpperCase(), 'success');
    }
  }
};

async function loadUsers() {
  const data = await apiRequest('/api/users');
  if (data && !data.error) {
    state.usersList = data;
    renderUsersTable();
  } else {
    showToast("Failed to pull users directory payload.", "danger");
  }
}

function renderUsersTable() {
  const tbody = document.getElementById('users-table-body');
  if (!tbody) return;

  if (state.usersList.length === 0) {
    tbody.innerHTML = `
      <div class="col-span-full flex justify-center p-8 mt-10">
        <div class="polaroid flex flex-col relative transform -rotate-2 max-w-sm w-full mx-auto shadow-[10px_10px_20px_rgba(0,0,0,0.5)]">
          <div class="push-pin opacity-100" style="background: radial-gradient(circle at 30% 30%, #444, #111);"></div>
          <div class="polaroid-img relative bg-[#eae4d3] items-center justify-center p-8 flex flex-col shadow-[inset_0_0_20px_rgba(0,0,0,0.2)] border-2 border-dashed border-black/20">
            <span class="material-icons text-6xl text-black/20 mb-4">person_off</span>
            <div class="border-4 border-black/30 text-black/30 font-black text-2xl text-center uppercase tracking-widest px-4 py-2 transform rotate-6" style="font-family: 'Anton', sans-serif;">DOSSIERS<br>REDACTED</div>
          </div>
          <div class="polaroid-text text-[#2b1e16]/60">Personnel: Null</div>
        </div>
      </div>
    `;
    return;
  }

  tbody.innerHTML = state.usersList.map(u => {
    // Determine visual style based on role
    const roleIcon = u.role === 'admin' ? 
      `<span class="material-icons text-[#64181c] text-3xl">admin_panel_settings</span>` : 
      u.role === 'agent' ? 
      `<span class="material-icons text-[#b58a4e] text-3xl">support_agent</span>` : 
      `<span class="material-icons text-[#2b1e16] text-3xl">face</span>`;

    return `
      <div class="polaroid flex flex-col relative" onclick="/* Optionally open a modal */">
        <!-- Physical Push Pin Animation -->
        ${!u.is_active ? '<div class="push-pin stab-animation" style="background: radial-gradient(circle at 30% 30%, #444, #111);"></div>' : '<div class="push-pin opacity-100" style="background: radial-gradient(circle at 30% 30%, #777, #333);"></div>'}
        
        <div class="polaroid-img relative bg-[#eae4d3] items-center justify-center p-4 shadow-[inset_0_0_20px_rgba(0,0,0,0.2)]">
          <div class="absolute inset-0 bg-transparent border-2 border-black/10 pointer-events-none"></div>
          
          <div class="flex flex-col items-center justify-center space-y-2 mt-2 z-10 w-full">
            <div class="w-16 h-16 rounded border-2 border-black/80 flex items-center justify-center bg-black/5 shadow-inner">
              ${roleIcon}
            </div>
            <h3 class="text-xl font-bold font-['Courier_Prime'] text-[#2b1e16] text-center w-full truncate">${u.username}</h3>
          </div>
          
          <div class="mt-auto pt-4 w-full flex justify-between items-end z-10 border-t border-black/20 mt-4">
            <div class="flex flex-col space-y-1 items-center">
              <span class="text-[10px] font-black uppercase text-[#64181c] font-['Anton'] tracking-widest">RANK</span>
              <span class="font-bold text-xs uppercase font-['Special_Elite'] text-[#2b1e16]">${u.role}</span>
            </div>
            
            <div class="flex flex-col items-center space-y-1">
              <span class="text-[10px] font-black uppercase text-[#64181c] font-['Anton'] tracking-widest">STATUS</span>
              <span class="font-bold text-xs uppercase font-['Special_Elite'] ${u.is_active ? 'text-emerald-800' : 'text-rose-800'}">${u.is_active ? 'ACTIVE' : 'MIA'}</span>
            </div>
          </div>
          
          ${!u.is_active ? `
            <div class="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
              <div class="border-4 border-black text-black font-black text-2xl uppercase tracking-widest px-4 py-2 transform rotate-[15deg] opacity-80" style="font-family: 'Anton', sans-serif; box-shadow: inset 0 0 0 2px rgba(0,0,0,0.5), 0 0 0 2px rgba(0,0,0,0.5); background: rgba(255,255,255,0.2); backdrop-filter: blur(2px);">TERMINATED</div>
            </div>
          ` : ''}
        </div>
        
        <div class="polaroid-text flex flex-col space-y-2 mt-2 px-2 items-center">
          <span>Target #${u.id}</span>
          <button onclick="event.stopPropagation(); toggleUserStatus(${u.id}, ${u.is_active})" class="w-full text-sm font-black font-['Anton'] tracking-wider border-2 border-black py-1 px-2 rounded-sm shadow-[2px_2px_0px_rgba(0,0,0,1)] transition transform hover:translate-y-[1px] hover:shadow-[1px_1px_0px_rgba(0,0,0,1)] active:translate-y-[2px] active:shadow-none ${u.is_active ? 'bg-red-200 text-red-900 hover:bg-red-300' : 'bg-green-200 text-green-900 hover:bg-green-300'}">
            ${u.is_active ? 'DEACTIVATE' : 'REINSTATE'}
          </button>
        </div>
      </div>
    `;
  }).join('');
}

// Modals and Interactions Layer
function openModal(htmlContent) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 transition-opacity duration-300">
      <div class="bg-white dark:bg-slate-800 w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-scale-in">
        ${htmlContent}
      </div>
    </div>
  `;
}

function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
  state.activeModalTicketId = null;
}

function openCreateTicketModal() {
  openModal(`
    <div class="px-6 py-4 border-b-4 border-[#2b1e16] flex justify-between items-center bg-[#eae4d3] relative">
      <div class="absolute inset-0 opacity-10" style="background-image: repeating-linear-gradient(45deg, #000 25%, transparent 25%, transparent 75%, #000 75%, #000), repeating-linear-gradient(45deg, #000 25%, #eae4d3 25%, #eae4d3 75%, #000 75%, #000); background-position: 0 0, 10px 10px; background-size: 20px 20px;"></div>
      <div class="z-10 flex items-center space-x-3">
        <h3 class="text-2xl font-black font-['Special_Elite'] text-[#2b1e16] tracking-wider uppercase">File New Intelligence Report</h3>
      </div>
      <button onclick="closeModal()" class="text-slate-400 hover:text-black bg-white border-2 border-black shadow-[2px_2px_0_rgba(0,0,0,1)] z-10 transition"><span class="material-icons text-sm block p-1">close</span></button>
    </div>
    <div class="p-6 overflow-y-auto bg-[#f8f4e9] border-t md:border-t-0">
      <form id="create-ticket-form" class="space-y-6">
        <div class="bg-white/50 p-4 border-2 border-dashed border-black/20">
          <label class="block text-xs font-black text-black/50 uppercase tracking-widest mb-2 font-['Anton']">Intel Subject Line</label>
          <input type="text" id="t-title" required placeholder="Brief description of the event..." class="w-full px-3 py-3 border-2 border-slate-700 bg-white text-[#2b1e16] rounded-none font-['Courier_Prime'] font-bold focus:outline-none focus:border-[#64181c] focus:ring-1 focus:ring-[#64181c] shadow-inner uppercase">
        </div>
        <div class="bg-white/50 p-4 border-2 border-dashed border-black/20">
          <label class="block text-xs font-black text-black/50 uppercase tracking-widest mb-2 font-['Anton']">Threat Level (Priority)</label>
          <select id="t-priority" class="w-full px-3 py-3 border-2 border-slate-700 bg-white text-[#2b1e16] rounded-none font-['Courier_Prime'] font-bold focus:outline-none focus:border-[#64181c] focus:ring-1 focus:ring-[#64181c] shadow-inner uppercase">
            <option value="low" class="font-bold">Low (Standard Protocol)</option>
            <option value="medium" selected class="font-bold">Medium (Elevated Risk)</option>
            <option value="high" class="font-bold text-rose-700">High (Critical Threat)</option>
          </select>
        </div>
        <div class="bg-white/50 p-4 border-2 border-dashed border-black/20">
          <label class="block text-xs font-black text-black/50 uppercase tracking-widest mb-2 font-['Anton']">Detailed Incident Report</label>
          <div class="relative">
            <div class="absolute inset-0 opacity-10 pointer-events-none" style="background-image: repeating-linear-gradient(transparent, transparent 23px, #000 24px); background-size: 100% 24px;"></div>
            <textarea id="t-desc" required rows="6" placeholder="Document all relevant facts, locations, and personnel involved..." class="w-full px-3 py-3 border-2 border-slate-700 bg-white/80 text-[#2b1e16] rounded-none font-['Courier_Prime'] font-bold focus:outline-none focus:border-[#64181c] focus:ring-1 focus:ring-[#64181c] shadow-inner leading-[24px] resize-none relative z-10"></textarea>
          </div>
        </div>
        <div class="pt-4 flex justify-end space-x-4 border-t-2 border-black/10">
          <button type="button" onclick="closeModal()" class="px-6 py-2 bg-slate-200 text-slate-800 border-2 border-slate-400 font-black font-['Anton'] uppercase tracking-widest hover:bg-slate-300 transition shadow-[2px_2px_0_rgba(0,0,0,0.3)] active:translate-y-[2px] active:shadow-none">Abort</button>
          <button type="submit" class="px-6 py-2 bg-[#64181c] text-white border-2 border-black font-black font-['Anton'] uppercase tracking-widest hover:bg-black transition shadow-[3px_3px_0_rgba(0,0,0,1)] active:translate-y-[3px] active:shadow-none flex items-center">
            <span class="material-icons text-sm mr-2">send</span> TRANSMIT REPORT
          </button>
        </div>
      </form>
    </div>
  `);

  setTimeout(() => {
    document.getElementById('create-ticket-form').onsubmit = async (e) => {
      e.preventDefault();
      const title = document.getElementById('t-title').value;
      const priority = document.getElementById('t-priority').value;
      const description = document.getElementById('t-desc').value;

      const data = await apiRequest('/api/tickets', {
        method: 'POST',
        body: JSON.stringify({ title, priority, description })
      });

      if (!data.error) {
        showToast("Ticket submitted successfully to the registry.");
        closeModal();
        loadTickets();
      } else {
        showToast(data.error, 'danger');
      }
    };
  }, 10);
}

async function openTicketDetailModal(id) {
  state.activeModalTicketId = id;
  openModal(`
    <div class="px-6 py-4 flex justify-between items-center bg-slate-50 border-b border-slate-200">
      <div class="h-6 skeleton w-1/3 rounded"></div>
      <button onclick="closeModal()" class="text-slate-400"><span class="material-icons">close</span></button>
    </div>
    <div class="p-8"><div class="h-40 skeleton rounded-xl"></div></div>
  `);

  const data = await apiRequest(`/api/tickets/${id}`);
  if (data.error) {
    showToast(data.error, 'danger');
    closeModal();
    return;
  }

  const { ticket, activities } = data; // Note: using activities instead of history for richer timeline
  
  const approvalsData = await apiRequest(`/api/tickets/${id}/approvals`);
  const approvals = (approvalsData && !approvalsData.error) ? approvalsData : [];
  const pendingApproval = approvals.find(a => a.status === 'pending');
  const approvedApproval = approvals.find(a => a.status === 'approved');

  const timelineHtml = (activities || []).map(a => `
    <div class="relative pl-6 pb-5 border-l-2 border-slate-200 dark:border-slate-700 last:border-0 last:pb-0">
      <div class="absolute left-[-9px] top-1 w-4 h-4 rounded-full bg-slate-200 dark:bg-slate-700 border-2 border-white dark:border-slate-800"></div>
      <p class="text-sm font-medium text-slate-800 dark:text-slate-200"><span class="font-bold">${a.actor_name}</span> (${a.actor_role})</p>
      <p class="text-xs text-indigo-600 dark:text-indigo-400 font-bold mt-0.5">${a.activity_type}</p>
      <p class="text-sm text-slate-600 dark:text-slate-400 mt-1">${a.description}</p>
      <p class="text-xs text-slate-400 mt-1">${new Date(a.created_at).toLocaleString()}</p>
    </div>
  `).join('');

  if (state.user.role === 'customer') {
    const isPending = ticket.status === 'pending' || ticket.status === 'open' || ticket.status === 'new' || ticket.status === 'accepted';
    const isPreparing = ticket.status === 'preparing' || ticket.status === 'in_progress' || ticket.status === 'assigned';
    const isDelivering = ticket.status === 'ready' || ticket.status === 'out_for_delivery';
    const isDelivered = ticket.status === 'delivered' || ticket.status === 'completed' || ticket.status === 'resolved' || ticket.status === 'closed';

    function stepClass(step) {
      if (step === 1) return isPending || isPreparing || isDelivering || isDelivered ? 'active' : '';
      if (step === 2) return isPreparing || isDelivering || isDelivered ? 'active' : '';
      if (step === 3) return isDelivering || isDelivered ? 'active' : '';
      if (step === 4) return isDelivered ? 'active' : '';
      return '';
    }

    function stepBg(step) {
      const a = stepClass(step);
      if (!a) return 'bg-white border-slate-400 text-slate-400';
      if (step === 1) return 'bg-[#2b1e16] border-emerald-500 text-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.5)]';
      if (step === 2) return `bg-[#2b1e16] border-amber-500 text-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.5)] ${isPreparing ? 'animate-pulse' : ''}`;
      if (step === 3) return `bg-[#2b1e16] border-blue-500 text-blue-400 shadow-[0_0_20px_rgba(59,130,246,0.5)] ${isDelivering ? 'animate-pulse' : ''}`;
      if (step === 4) return 'bg-[#2b1e16] border-emerald-500 text-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.5)]';
      return 'bg-white border-slate-400 text-slate-400';
    }

    function stepText(step) {
      const a = stepClass(step);
      return a ? 'text-[#2b1e16]' : 'text-slate-500';
    }

    let progressWidth = '0%';
    if (isDelivered) progressWidth = '100%';
    else if (isDelivering) progressWidth = '66%';
    else if (isPreparing) progressWidth = '33%';

    openModal(`
      <div class="px-6 py-4 border-b-4 border-[#64181c] flex justify-between items-center bg-[#f8f4e9]">
        <h3 class="text-3xl font-black font-['Anton'] text-[#64181c] tracking-wider uppercase">ORDER TRACKER #${ticket.id}</h3>
        <button onclick="closeModal()" class="text-[#2b1e16] hover:text-red-700 transition"><span class="material-icons block p-1">close</span></button>
      </div>
      <div class="p-8 bg-[#eae4d3] min-h-[400px] flex flex-col items-center justify-start overflow-y-auto">
        
        <div class="w-full max-w-4xl flex justify-between items-center relative mb-16 mt-8">
          <!-- Connecting Line -->
          <div class="absolute top-1/2 left-0 w-full h-3 bg-black/20 -translate-y-1/2 z-0 rounded-full border border-black/10"></div>
          <div class="absolute top-1/2 left-0 h-3 bg-emerald-500 -translate-y-1/2 z-0 transition-all duration-1000 border border-emerald-700 rounded-full shadow-[0_0_10px_rgba(16,185,129,0.8)]" style="width: ${progressWidth}"></div>

          <!-- Step 1 -->
          <div class="relative z-10 flex flex-col items-center">
            <div class="w-16 h-16 rounded-full border-[4px] flex items-center justify-center ${stepBg(1)}">
              <span class="material-icons text-3xl">receipt_long</span>
            </div>
            <p class="absolute -bottom-8 w-28 text-center font-black font-['Anton'] tracking-widest text-sm ${stepText(1)}">ORDER PLACED</p>
          </div>

          <!-- Step 2 -->
          <div class="relative z-10 flex flex-col items-center">
            <div class="w-16 h-16 rounded-full border-[4px] flex items-center justify-center ${stepBg(2)}">
              <span class="material-icons text-3xl">soup_kitchen</span>
            </div>
            <p class="absolute -bottom-8 w-28 text-center font-black font-['Anton'] tracking-widest text-sm ${stepText(2)}">PREPARING</p>
          </div>

          <!-- Step 3 -->
          <div class="relative z-10 flex flex-col items-center">
            <div class="w-16 h-16 rounded-full border-[4px] flex items-center justify-center ${stepBg(3)}">
              <span class="material-icons text-3xl">local_shipping</span>
            </div>
            <p class="absolute -bottom-8 w-28 text-center font-black font-['Anton'] tracking-widest text-sm ${stepText(3)}">OUT FOR DELIVERY</p>
          </div>

          <!-- Step 4 -->
          <div class="relative z-10 flex flex-col items-center">
            <div class="w-16 h-16 rounded-full border-[4px] flex items-center justify-center ${stepBg(4)}">
              <span class="material-icons text-3xl">done_all</span>
            </div>
            <p class="absolute -bottom-8 w-28 text-center font-black font-['Anton'] tracking-widest text-sm ${stepText(4)}">DELIVERED</p>
          </div>
        </div>
        
        <div class="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-6">
          <div class="w-full bg-white border-[3px] border-[#2b1e16] p-8 shadow-[8px_8px_0_rgba(0,0,0,0.8)] rounded-lg relative h-fit">
            <div class="absolute top-0 right-0 p-4 opacity-10 pointer-events-none">
              <span class="material-icons text-9xl">restaurant</span>
            </div>
            <h4 class="font-black text-3xl mb-6 text-[#64181c] font-['Anton'] uppercase border-b-4 border-dashed border-[#64181c] pb-2 inline-block">ORDER CONTENTS</h4>
            <p class="text-[#2b1e16] font-bold font-['Courier_Prime'] text-xl whitespace-pre-wrap leading-relaxed">${ticket.description}</p>
            
            <div class="mt-8 pt-6 border-t-2 border-black/10 flex justify-between items-center text-[#7a6d45] font-bold font-['Courier_Prime']">
              <span>Placed: ${new Date(ticket.created_at).toLocaleString()}</span>
            </div>
          </div>
          
          <div class="w-full flex flex-col gap-6">
            <div class="bg-[#fcf8cc] border-[3px] border-[#d6cfa1] p-6 shadow-[5px_5px_0_rgba(0,0,0,0.2)] rounded-lg">
              <h4 class="font-black text-2xl mb-4 text-[#2b1e16] font-['Anton'] uppercase border-b-2 border-dashed border-[#2b1e16] pb-2 flex items-center"><span class="material-icons mr-2">moped</span> DELIVERY INFO</h4>
              <div class="space-y-3 font-['Courier_Prime'] text-[#4a3b32] font-bold">
                <p><span class="text-xs uppercase tracking-widest text-[#7a6d45] block font-['Anton']">Assigned To:</span> ${ticket.delivery_name ? `<span class="bg-blue-200 text-blue-900 px-2 py-0.5 border border-blue-400 inline-block mt-1">${ticket.delivery_name} (ID: ${ticket.delivery_id})</span>` : '<span class="text-slate-500 italic">Finding a driver...</span>'}</p>
                <p><span class="text-xs uppercase tracking-widest text-[#7a6d45] block font-['Anton']">Current Status:</span> <span class="uppercase tracking-wider text-black">${ticket.status.replace('_', ' ')}</span></p>
              </div>
            </div>
            
            <div class="bg-white border-[3px] border-slate-300 p-6 shadow-[5px_5px_0_rgba(0,0,0,0.1)] rounded-lg flex-1 overflow-y-auto max-h-[300px]">
               <h4 class="font-black text-xl mb-4 text-slate-800 font-['Anton'] uppercase border-b-2 border-dashed border-slate-300 pb-2">TIMELINE</h4>
               <div class="space-y-4">
                 ${timelineHtml}
               </div>
            </div>
          </div>
        </div>

      </div>
    `);
  } else {
    const allowedStatuses = {
      'admin': ['new','open','assigned','in_progress','waiting_for_customer','pending_review','resolved','closed','reopened','escalated'],
      'agent': {
        'new': ['assigned', 'in_progress'],
        'open': ['assigned', 'in_progress'],
        'assigned': ['in_progress', 'waiting_for_customer', 'resolved', 'escalated'],
        'in_progress': ['waiting_for_customer', 'pending_review', 'resolved', 'escalated'],
        'waiting_for_customer': ['in_progress', 'resolved', 'escalated'],
        'pending_review': ['in_progress', 'resolved', 'escalated'],
        'reopened': ['in_progress', 'resolved', 'escalated'],
        'escalated': ['in_progress', 'resolved', 'closed'],
        'resolved': ['closed', 'reopened'],
        'closed': ['reopened']
      }[ticket.status] || []
    };

    const statusOptions = (state.user.role === 'admin' ? allowedStatuses['admin'] : allowedStatuses['agent']).map(s => 
      `<option value="${s}" ${ticket.status === s ? 'selected' : ''}>${s.replace('_', ' ').toUpperCase()}</option>`
    ).join('');

    let commandApprovalPanel = '';
    
    if (state.user.role === 'admin' && pendingApproval) {
      commandApprovalPanel = `
        <div class="mt-4 p-5 bg-[#fcf8cc] border-4 border-amber-500 shadow-[inset_0_0_10px_rgba(0,0,0,0.1)] relative">
          <div class="absolute -top-3 -right-3 bg-amber-500 text-white text-[10px] font-black px-2 py-1 transform rotate-6 font-['Anton'] tracking-widest shadow-md">ACTION REQUIRED</div>
          <h4 class="text-sm font-black uppercase text-[#64181c] mb-2 font-['Anton'] tracking-widest flex items-center"><span class="material-icons mr-2">verified_user</span> COMMAND SIGNATURE PENDING</h4>
          <p class="text-xs font-bold font-['Courier_Prime'] text-slate-800 mb-4">Agent ${pendingApproval.requester_name} has requested command authorization for this dossier. Evaluate evidence before proceeding.</p>
          <div class="flex space-x-3">
            <button onclick="signApproval(${pendingApproval.id}, 'approved', ${ticket.id})" class="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white border-2 border-emerald-900 px-4 py-3 font-black font-['Anton'] tracking-widest uppercase transition shadow-[0_4px_0_rgb(6,78,59)] active:shadow-none active:translate-y-1">AUTHORIZE</button>
            <button onclick="signApproval(${pendingApproval.id}, 'rejected', ${ticket.id})" class="flex-1 bg-rose-700 hover:bg-rose-800 text-white border-2 border-rose-900 px-4 py-3 font-black font-['Anton'] tracking-widest uppercase transition shadow-[0_4px_0_rgb(136,19,55)] active:shadow-none active:translate-y-1">DENY</button>
          </div>
        </div>
      `;
    } else if (!pendingApproval && !approvedApproval) {
      commandApprovalPanel = `
        <div class="mt-4 pt-4 border-t border-slate-300 dark:border-slate-700">
          <button onclick="requestApproval(${ticket.id})" class="w-full bg-[#2b1e16] hover:bg-black text-[#d4c393] border-2 border-[#d4c393] px-4 py-3 font-black font-['Anton'] tracking-widest uppercase transition shadow-[2px_2px_0_rgba(0,0,0,0.5)] active:translate-y-[2px] active:shadow-none flex items-center justify-center">
            <span class="material-icons text-sm mr-2">military_tech</span> REQUEST COMMAND AUTHORIZATION
          </button>
        </div>
      `;
    }

    let actionPanel = `
      <div class="mt-6 p-5 bg-slate-100 dark:bg-slate-800/80 rounded-xl border-2 border-slate-300 dark:border-slate-600 shadow-[inset_0_2px_5px_rgba(0,0,0,0.1)]">
        <h4 class="text-sm font-black uppercase text-slate-600 dark:text-slate-400 mb-4 flex items-center font-['Anton'] tracking-widest"><span class="material-icons text-sm mr-2">engineering</span> Operator Controls</h4>
        <div class="flex flex-col gap-4">
          <div class="w-full">
            <label class="block text-xs font-bold font-['Courier_Prime'] text-slate-600 dark:text-slate-400 mb-1">State Transition</label>
            <div class="flex space-x-2">
              <select id="update-status-sel" class="flex-1 px-3 py-2 text-sm border-2 border-slate-400 dark:border-slate-500 rounded bg-white dark:bg-slate-700 text-slate-900 dark:text-white font-bold outline-none focus:border-indigo-500 font-['Courier_Prime'] uppercase">
                <option disabled ${!statusOptions ? 'selected' : ''}>CURRENT: ${ticket.status}</option>
                ${statusOptions}
              </select>
              <button onclick="updateTicketStatus(${ticket.id})" class="bg-indigo-700 hover:bg-indigo-800 text-white px-4 py-2 font-black font-['Anton'] uppercase transition shadow-[2px_2px_0_rgba(0,0,0,0.3)] active:translate-y-[2px] active:shadow-none" ${!statusOptions ? 'disabled' : ''}>APPLY</button>
            </div>
          </div>
          <div class="w-full mt-2 pt-4 border-t border-slate-300 dark:border-slate-700">
            <label class="block text-xs font-bold font-['Courier_Prime'] text-slate-600 dark:text-slate-400 mb-1">Route to Kitchen Agent ID</label>
            <div class="flex space-x-2">
              <input type="number" id="update-agent-id" placeholder="Agent User ID" value="${ticket.agent_id || ''}" class="flex-1 px-3 py-2 text-sm border-2 border-slate-400 dark:border-slate-500 rounded bg-white dark:bg-slate-700 text-slate-900 dark:text-white font-bold outline-none focus:border-indigo-500 font-['Courier_Prime']">
              <button onclick="assignTicketAgent(${ticket.id})" class="bg-slate-800 hover:bg-black text-white px-4 py-2 font-black font-['Anton'] uppercase transition shadow-[2px_2px_0_rgba(0,0,0,0.3)] active:translate-y-[2px] active:shadow-none">ASSIGN AGENT</button>
            </div>
            ${ticket.agent_name ? `<p class="text-xs text-slate-600 dark:text-slate-400 font-bold mt-1 font-['Courier_Prime']">Current: ${ticket.agent_name}</p>` : ''}
          </div>
        </div>
        ${(state.user.role === 'admin' || state.user.role === 'manager') ? `
        <div class="mt-4 pt-4 border-t border-slate-300 dark:border-slate-700">
          <label class="block text-xs font-bold font-['Courier_Prime'] text-slate-600 dark:text-slate-400 mb-1">Assign Delivery Person ID</label>
          <div class="flex space-x-2">
            <input type="number" id="delivery-person-id" placeholder="Delivery User ID" value="${ticket.delivery_id || ''}" class="flex-1 px-3 py-2 text-sm border-2 border-slate-400 dark:border-slate-500 rounded bg-white dark:bg-slate-700 text-slate-900 dark:text-white font-bold outline-none focus:border-blue-500 font-['Courier_Prime']">
            <button onclick="assignDeliveryPerson(${ticket.id})" class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 font-black font-['Anton'] uppercase transition shadow-[2px_2px_0_rgba(0,0,0,0.3)] active:translate-y-[2px] active:shadow-none">ASSIGN DELIVERY</button>
          </div>
          ${ticket.delivery_name ? `<p class="text-xs text-blue-600 font-bold mt-1 font-['Courier_Prime']">Current: ${ticket.delivery_name}</p>` : ''}
        </div>` : ''}
        ${ticket.status !== 'escalated' ? `
        <div class="mt-4 pt-4 border-t border-slate-300 dark:border-slate-700">
          <button onclick="ticketAction(${ticket.id}, 'escalate')" class="w-full bg-rose-100 hover:bg-rose-200 text-rose-800 border-2 border-rose-300 px-4 py-2 font-black font-['Anton'] uppercase tracking-widest transition flex items-center justify-center shadow-[2px_2px_0_rgba(225,29,72,0.3)] active:translate-y-[2px] active:shadow-none">
            <span class="material-icons text-sm mr-2">local_fire_department</span> ESCALATE THREAT LEVEL
          </button>
        </div>` : ''}
        ${commandApprovalPanel}
      </div>
    `;

    openModal(`
      ${pendingApproval ? `
        <div class="bg-amber-400 text-black p-2 text-center font-black uppercase tracking-widest text-sm flex items-center justify-center animate-pulse border-b-4 border-amber-600" style="font-family: 'Anton';">
          <span class="material-icons text-sm mr-2">warning</span> // PENDING COMMAND SIGNATURE // <span class="material-icons text-sm ml-2">warning</span>
        </div>
      ` : ''}
      <div class="px-6 py-4 border-b-4 border-[#2b1e16] flex justify-between items-center bg-[#eae4d3] relative">
        <div class="absolute inset-0 opacity-10" style="background-image: repeating-linear-gradient(45deg, #000 25%, transparent 25%, transparent 75%, #000 75%, #000), repeating-linear-gradient(45deg, #000 25%, #eae4d3 25%, #eae4d3 75%, #000 75%, #000); background-position: 0 0, 10px 10px; background-size: 20px 20px;"></div>
        <div class="z-10 flex items-center space-x-3">
          <div class="border-4 border-[#a01818] p-1 transform -rotate-3 bg-white">
              <span class="text-[#a01818] font-black uppercase tracking-widest font-['Anton'] block leading-none">CASE</span>
              <span class="text-[#a01818] font-black uppercase tracking-widest font-['Anton'] block leading-none">#${ticket.id}</span>
          </div>
          <h3 class="text-2xl font-black font-['Special_Elite'] text-[#2b1e16] ml-2 tracking-wider">${ticket.title}</h3>
          <div class="border-2 border-black/80 px-2 py-0.5 bg-black/5 font-black uppercase tracking-widest text-xs font-['Courier_Prime']">
              ${ticket.status.replace('_', ' ')}
          </div>
        </div>
        <button onclick="closeModal()" class="text-slate-400 hover:text-black bg-white border-2 border-black shadow-[2px_2px_0_rgba(0,0,0,1)] z-10 transition"><span class="material-icons text-sm block p-1">close</span></button>
      </div>
      <div class="flex-1 overflow-y-auto flex flex-col md:flex-row bg-[#f8f4e9]">
        <div class="p-6 md:w-3/5 lg:w-2/3 border-b md:border-b-0 md:border-r-4 border-black/30 relative overflow-y-auto">
          
          ${approvedApproval ? `
            <!-- Visual "AUTHORIZED" Stamp Overlay -->
            <div class="absolute top-10 right-10 z-0 pointer-events-none transform rotate-[15deg] opacity-70 animate-scale-in">
              <div class="border-8 border-emerald-700 text-emerald-700 px-6 py-2 rounded-sm shadow-[0_0_15px_rgba(4,120,87,0.3)]">
                <span class="font-black text-5xl tracking-widest uppercase block text-center" style="font-family: 'Anton'; text-shadow: 2px 2px 0px rgba(0,0,0,0.1);">AUTHORIZED</span>
                <span class="font-bold text-xs font-['Courier_Prime'] block text-center mt-1 border-t-2 border-emerald-700 pt-1">CMD ID: ${approvedApproval.approver_name} // DATE: ${new Date(approvedApproval.resolved_at).toLocaleDateString()}</span>
              </div>
            </div>
          ` : ''}

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 mb-8 relative z-10">
              <div class="bg-white/50 p-3 border-2 border-dashed border-black/20">
                  <p class="text-xs font-black text-black/50 uppercase tracking-widest mb-1 font-['Anton']">Priority Code</p>
                  <div class="flex items-center space-x-2 text-[#2b1e16]">
                    <span class="material-icons text-sm">${ticket.priority === 'high' ? 'priority_high' : 'low_priority'}</span>
                    <span class="text-base font-bold font-['Courier_Prime'] uppercase tracking-wider">${ticket.priority}</span>
                  </div>
              </div>
              <div class="bg-white/50 p-3 border-2 border-dashed border-black/20">
                  <p class="text-xs font-black text-black/50 uppercase tracking-widest mb-1 font-['Anton']">Date Filed</p>
                  <span class="text-base font-bold font-['Courier_Prime'] text-[#2b1e16]">${new Date(ticket.created_at).toLocaleDateString()}</span>
              </div>
              <div class="bg-white/50 p-3 border-2 border-dashed border-black/20">
                  <p class="text-xs font-black text-black/50 uppercase tracking-widest mb-1 font-['Anton']">Filing Civilian</p>
                  <span class="text-base font-bold font-['Courier_Prime'] text-[#2b1e16] flex items-center space-x-1"><span class="material-icons text-sm text-black/40">person</span> <span>${ticket.customer_name}</span></span>
              </div>
              <div class="bg-white/50 p-3 border-2 border-dashed border-black/20">
                  <p class="text-xs font-black text-black/50 uppercase tracking-widest mb-1 font-['Anton']">Assigned Operative</p>
                  <span class="text-base font-bold font-['Courier_Prime'] text-[#2b1e16] flex items-center space-x-1"><span class="material-icons text-sm text-black/40">support_agent</span> <span>${ticket.agent_name || '<i class="text-black/40 font-normal">Unassigned</i>'}</span></span>
              </div>
              <div class="bg-white/50 p-3 border-2 border-dashed border-black/20">
                  <p class="text-xs font-black text-black/50 uppercase tracking-widest mb-1 font-['Anton']">Delivery Person</p>
                  <span class="text-base font-bold font-['Courier_Prime'] text-[#2b1e16] flex items-center space-x-1"><span class="material-icons text-sm text-black/40">local_shipping</span> <span>${ticket.delivery_name || '<i class="text-black/40 font-normal">Not Assigned</i>'}</span></span>
              </div>
          </div>
          <div class="relative z-10">
              <p class="text-xs font-black text-black/50 uppercase tracking-widest mb-2 font-['Anton']">Dossier Contents</p>
              <div class="p-6 bg-white shadow-[inset_0_0_10px_rgba(0,0,0,0.1)] border border-black/10 text-sm font-bold font-['Courier_Prime'] text-[#2b1e16] whitespace-pre-wrap leading-relaxed min-h-[150px] relative">
                <!-- Typewriter styling lines -->
                <div class="absolute inset-0 opacity-10 pointer-events-none" style="background-image: repeating-linear-gradient(transparent, transparent 23px, #000 24px); background-size: 100% 24px;"></div>
                ${ticket.description}
              </div>
          </div>
          <div class="relative z-20">
            ${actionPanel}
          </div>
        </div>
        <div class="p-6 md:w-2/5 lg:w-1/3 bg-slate-50/50 dark:bg-slate-900/20 overflow-y-auto">
          <p class="text-xs font-bold text-slate-500 uppercase tracking-wider mb-6 flex items-center space-x-1 border-b border-slate-200 dark:border-slate-700 pb-2">
              <span class="material-icons text-sm">timeline</span><span>Activity Audit Trail</span>
          </p>
          <div class="space-y-0">
              ${timelineHtml || '<p class="text-sm text-slate-500 italic">No activity recorded.</p>'}
          </div>
        </div>
      </div>
    `);
  }
}

window.openRatingModal = function(id) {
  openModal(`
    <div class="px-6 py-4 border-b-4 border-[#64181c] flex justify-between items-center bg-[#eae4d3]">
      <h3 class="text-2xl font-black font-['Anton'] tracking-widest text-[#64181c]">RATE YOUR EXPERIENCE</h3>
      <button onclick="closeModal()" class="text-[#2b1e16] hover:text-red-700 transition"><span class="material-icons block p-1">close</span></button>
    </div>
    <div class="p-8 bg-[#f8f4e9] border-[3px] border-[#2b1e16] shadow-[inset_0_0_20px_rgba(0,0,0,0.1)] flex flex-col items-center relative overflow-hidden">
      <div class="absolute inset-0 opacity-10 pointer-events-none" style="background-image: repeating-linear-gradient(45deg, #000 25%, transparent 25%, transparent 75%, #000 75%, #000), repeating-linear-gradient(45deg, #000 25%, #eae4d3 25%, #eae4d3 75%, #000 75%, #000); background-position: 0 0, 10px 10px; background-size: 20px 20px;"></div>
      
      <div class="bg-white p-6 border-2 border-dashed border-[#64181c] relative z-10 w-full max-w-sm flex flex-col items-center">
        <span class="material-icons text-6xl text-amber-500 mb-4">stars</span>
        <h4 class="text-3xl font-black font-['Special_Elite'] text-[#2b1e16] mb-2 text-center uppercase tracking-wider">How was it?</h4>
        <p class="text-[#7a6d45] font-bold font-['Courier_Prime'] mb-8 text-center text-sm">RATE ORDER #${id}</p>
        
        <div class="flex space-x-2 mb-4">
          ${[1,2,3,4,5].map(i => `
            <button onclick="submitRating(${id}, ${i})" class="group cursor-pointer hover:scale-125 transition-transform">
              <span class="material-icons text-5xl text-slate-300 drop-shadow-md group-hover:text-amber-400">star</span>
            </button>
          `).join('')}
        </div>
        <p class="text-[10px] text-slate-400 font-bold font-['Courier_Prime'] uppercase tracking-widest text-center mt-6 w-full pt-4 border-t-2 border-black/10">MEAT CHICKY CLOUD KITCHEN</p>
      </div>
    </div>
  `);
};

window.submitRating = function(id, rating) {
  showToast('YOUR FEEDBACK HAS BEEN TRANSMITTED.', 'success');
  closeModal();
  openTicketDetailModal(id);
};

async function assignDeliveryPerson(id) {
  const delivery_id = document.getElementById('delivery-person-id').value;
  if (!delivery_id) return;
  const data = await apiRequest(`/api/tickets/${id}/assign-delivery`, {
    method: 'PUT',
    body: JSON.stringify({ delivery_id })
  });
  if (!data.error) {
    showToast("Delivery person assigned successfully.");
    openTicketDetailModal(id);
    loadTickets();
  } else {
    showToast(data.error, 'danger');
  }
}

async function assignTicketAgent(id) {
  const agent_id = document.getElementById('update-agent-id').value;
  if (!agent_id) return;
  const data = await apiRequest(`/api/tickets/${id}/assign`, {
    method: 'PUT',
    body: JSON.stringify({ agent_id })
  });
  if (!data.error) {
    showToast("Agent routing updated dynamically.");
    openTicketDetailModal(id);
    loadTickets();
  } else {
    showToast(data.error, 'danger');
  }
}

async function requestApproval(id) {
  const data = await apiRequest(`/api/tickets/${id}/approvals`, {
    method: 'POST',
    body: JSON.stringify({ comments: 'Standard Command Authorization required to proceed.' })
  });
  if (!data.error) {
    showToast("Command Authorization request dispatched.");
    openTicketDetailModal(id);
  } else {
    showToast(data.error, 'danger');
  }
}

async function signApproval(approvalId, decision, ticketId) {
  const data = await apiRequest(`/api/approvals/${approvalId}/sign`, {
    method: 'POST',
    body: JSON.stringify({ decision, comments: decision === 'approved' ? 'Authorization Granted by Command' : 'Authorization Denied by Command' })
  });
  if (!data.error) {
    showToast("Authorization signature recorded successfully.");
    openTicketDetailModal(ticketId);
  } else {
    showToast(data.error, 'danger');
  }
}


function openCreateUserModal() {
  openModal(`
    <div class="px-6 py-4 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center">
      <h3 class="text-lg font-bold">Provision New User Identity</h3>
      <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600"><span class="material-icons">close</span></button>
    </div>
    <div class="p-6">
      <form id="create-user-form" class="space-y-4">
        <div>
          <label class="block text-sm font-medium mb-1">Username Handle</label>
          <input type="text" id="u-name" required class="w-full px-3 py-2 border rounded-lg bg-transparent text-slate-900 dark:text-white">
        </div>
        <div>
          <label class="block text-sm font-medium mb-1">Secure Password</label>
          <input type="password" id="u-pass" required class="w-full px-3 py-2 border rounded-lg bg-transparent text-slate-900 dark:text-white">
        </div>
        <div>
          <label class="block text-sm font-medium mb-1">Access Role Profile</label>
          <select id="u-role" class="w-full px-3 py-2 border rounded-lg bg-transparent text-slate-900 dark:text-white">
            <option value="customer" class="text-slate-900">Customer</option>
            <option value="agent" class="text-slate-900">Agent</option>
            <option value="admin" class="text-slate-900">Admin</option>
          </select>
        </div>
        <div class="pt-4 flex justify-end space-x-3">
          <button type="button" onclick="closeModal()" class="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
          <button type="submit" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow">Provision User</button>
        </div>
      </form>
    </div>
  `);

  setTimeout(() => {
    document.getElementById('create-user-form').onsubmit = async (e) => {
      e.preventDefault();
      const username = document.getElementById('u-name').value;
      const password = document.getElementById('u-pass').value;
      const role = document.getElementById('u-role').value;

      const data = await apiRequest('/api/users', {
        method: 'POST',
        body: JSON.stringify({ username, password, role })
      });

      if (!data.error) {
        showToast("Identity provisions generated and cached.");
        closeModal();
        loadUsers();
      } else {
        showToast(data.error, 'danger');
      }
    };
  }, 10);
}

async function toggleUserStatus(id, currentStatus) {
  const newStatus = currentStatus ? 0 : 1;
  const data = await apiRequest(`/api/users/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ is_active: newStatus })
  });
  if (!data.error) {
    showToast("User operational status toggled successfully.");
    loadUsers();
  } else {
    showToast(data.error, 'danger');
  }
}

async function markNotificationRead(id) {
  if (!id) {
    await apiRequest('/api/notifications/read', { method: 'PUT' });
  } else {
    await apiRequest('/api/notifications/read', { method: 'PUT', body: JSON.stringify({ id }) });
  }
  if (window.pollNotifications) window.pollNotifications();
}

async function openNotificationsModal() {
  const currentNotifications = [...state.notifications];
  const hasUnread = currentNotifications.some(n => !n.is_read);
  
  const notificationsHtml = currentNotifications.length > 0 
    ? currentNotifications.map(n => {
        const bgStyle = n.is_read ? 'bg-transparent border-transparent opacity-60' : 'bg-[#eae4d3] shadow-[inset_0_0_5px_rgba(0,0,0,0.1)] border border-[#3d2710] opacity-100';
        const pointerEvent = `onclick="markNotificationRead(${n.id}); ${n.ticket_id ? `closeModal(); openTicketDetailModal(${n.ticket_id});` : ''}" class="cursor-pointer hover:bg-black/5 transition-colors"`;
        return `
        <div class="relative pl-6 pb-4 border-l-2 border-black/20 last:border-0 last:pb-0" ${pointerEvent}>
          <div class="absolute left-[-9px] top-1 w-4 h-4 rounded-full ${n.is_read ? 'bg-slate-300 border-4 border-slate-500' : 'bg-rose-500 border-4 border-red-900 shadow-[0_0_8px_rgba(225,29,72,0.8)]'}"></div>
          <div class="p-3 ${bgStyle}">
            <p class="text-sm font-bold font-['Courier_Prime'] text-[#2b1e16]">
              ${n.message}
            </p>
            <div class="flex justify-between items-center mt-2">
              <p class="text-[10px] font-black tracking-widest ${n.is_read ? 'text-slate-500' : 'text-[#64181c]'} font-['Anton'] uppercase">${new Date(n.created_at).toLocaleString()}</p>
              ${n.ticket_id && !n.is_read ? '<span class="text-[9px] font-bold tracking-widest text-[#64181c] font-[\'Courier_Prime\'] flex items-center"><span class="material-icons text-[10px] mr-1">launch</span> VIEW</span>' : ''}
            </div>
          </div>
        </div>
      `;
    }).join('')
    : `
        <div class="flex flex-col items-center justify-center p-8 text-center opacity-70">
          <span class="material-icons text-6xl text-[#64181c] mb-4">gpp_good</span>
          <p class="text-xl font-black font-['Anton'] tracking-widest text-[#2b1e16] uppercase">ALL CLEAR</p>
          <p class="text-sm font-bold font-['Courier_Prime'] text-[#2b1e16] mt-2 border-t-2 border-black/20 pt-2">No pending intel or alerts.</p>
        </div>
      `;

  openModal(`
    <div class="px-6 py-4 border-b-4 border-[#2b1e16] flex justify-between items-center bg-[#eae4d3] relative">
      <div class="absolute inset-0 opacity-10" style="background-image: repeating-linear-gradient(45deg, #000 25%, transparent 25%, transparent 75%, #000 75%, #000), repeating-linear-gradient(45deg, #000 25%, #eae4d3 25%, #eae4d3 75%, #000 75%, #000); background-position: 0 0, 10px 10px; background-size: 20px 20px;"></div>
      <div class="z-10 flex items-center space-x-3">
        <div class="border-4 border-[#a01818] p-1 transform -rotate-2 bg-white">
            <span class="text-[#a01818] font-black uppercase tracking-widest font-['Anton'] block leading-none">INTEL</span>
        </div>
        <h3 class="text-2xl font-black font-['Special_Elite'] text-[#2b1e16] ml-2 tracking-wider">SYSTEM LOGS</h3>
      </div>
      <div class="flex items-center space-x-4 z-10">
        ${hasUnread ? `<button onclick="markNotificationRead(); closeModal();" class="text-xs font-bold bg-[#3d2710] text-[#eae4d3] px-3 py-1 font-['Courier_Prime'] shadow-[2px_2px_0_rgba(0,0,0,0.5)] active:translate-y-[2px] active:shadow-none transition uppercase">MARK ALL READ</button>` : ''}
        <button onclick="closeModal(); renderApp();" class="text-slate-400 hover:text-black bg-white border-2 border-black shadow-[2px_2px_0_rgba(0,0,0,1)] z-10 transition"><span class="material-icons text-sm block p-1">close</span></button>
      </div>
    </div>
    <div class="p-8 max-h-[60vh] overflow-y-auto bg-[#f8f4e9]">
      <div class="space-y-4">
        ${notificationsHtml}
      </div>
    </div>
  `);
}

function bindRouteViewEvents() {
  // Empty, using inline handlers for simplicity in Vanilla JS architecture
}

// Bootstrap Application Layer
document.addEventListener('DOMContentLoaded', initApp);
