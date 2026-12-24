
    // -------------------------------------------------------------------------
    // 1. CONSTANTS, KEYS & DEFAULT STATE
    // -------------------------------------------------------------------------
    const STORAGE_KEY = 'stowbay_logistics_state_v3';
    const USER_KEY = 'stowbay_user_profile_v3';
    const FONT_KEY = 'stowbay_global_font_v3';

    const SHIP_STAGES = ['Order Confirmed', 'Picked', 'Loading', 'In Transit', 'Delivered'];

    const FONT_GROUPS = [
      { label: 'A', fonts: ['Aptos', 'Arial', 'Arial Black'] },
      { label: 'B', fonts: ['Bahnschrift', 'Baskerville', 'Book Antiqua'] },
      { label: 'C', fonts: ['Calibri', 'Cambria', 'Century Gothic'] },
      { label: 'D', fonts: ['Dubai'] },
      { label: 'E', fonts: ['Ebrima', 'Elephant', 'Engravers MT'] },
      { label: 'F', fonts: ['Forte', 'Franklin Gothic', 'Freestyle Script'] },
      { label: 'G', fonts: ['Garamond', 'Georgia', 'Gill Sans MT'] },
      { label: 'H', fonts: ['Haettenschweiler', 'Helvetica', 'High Tower Text'] },
      { label: 'I', fonts: ['Impact', 'Ink Free', 'Inter'] },
      { label: 'J', fonts: ['Javanese Text', 'Jokerman', 'Juice ITC'] },
      { label: 'K', fonts: ['Kristen ITC', 'Kunstler Script'] },
      { label: 'L', fonts: ['Lato', 'Lucida Console', 'Lucida Sans'] },
      { label: 'M', fonts: ['Merriweather', 'Microsoft Sans Serif', 'Montserrat'] },
      { label: 'N', fonts: ['Noto Sans', 'Noto Serif', 'Nunito'] },
      { label: 'O', fonts: ['OCR A Extended', 'Old English Text MT', 'Open Sans'] },
      { label: 'P', fonts: ['Palatino Linotype', 'Playfair Display', 'Poppins'] },
      { label: 'Q', fonts: ['Quicksand'] },
      { label: 'R', fonts: ['Roboto', 'Roboto Mono', 'Rockwell'] },
      { label: 'S', fonts: ['Segoe UI', 'Sitka', 'Stencil'] },
      { label: 'T', fonts: ['Tahoma', 'Times New Roman', 'Trebuchet MS'] },
      { label: 'V', fonts: ['Verdana', 'Viner Hand ITC', 'Vivaldi'] },
      { label: 'W', fonts: ['Wide Latin', 'Wingdings'] },
      { label: 'Y', fonts: ['Yu Gothic'] }
    ];

    const DEFAULT_STATE = {
      config: {
        companyName: 'Acacia Logistics',
        hubName: 'Main Hub',
        brandColor: '#1d4ed8',
        apiUrl: '',
        yardPhoto: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=1920&q=85'
      },
      inventory: [],
      shipments: [],
      docks: [1, 2, 3, 4].map(n => ({ id: 'Dock ' + n, truck: '—', status: 'Available', util: 0 })),
      fleet: []
    };

    let state = JSON.parse(JSON.stringify(DEFAULT_STATE));
    let selectedAssetId = null;
    let shipFilterStatus = 'All';
    let charts = {};

    // -------------------------------------------------------------------------
    // 2. STATE PERSISTENCE & UI HELPERS
    // -------------------------------------------------------------------------
    function loadState() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          state = {
            ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
            ...parsed,
            config: { ...DEFAULT_STATE.config, ...(parsed.config || {}) }
          };
        }
      } catch (e) {
        console.warn('Could not load saved state:', e);
      }
    }

    function saveState() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (e) {
        console.warn('Could not save state:', e);
      }
    }

    function showToast(msg) {
      const el = document.getElementById('toast');
      if (!el) return;
      el.textContent = msg;
      el.classList.remove('hidden');
      clearTimeout(el._timer);
      el._timer = setTimeout(() => el.classList.add('hidden'), 2600);
    }

    function downloadCSV(filename, rows) {
      const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`Exported ${filename}`);
    }

    // -------------------------------------------------------------------------
    // 3. A–Y GLOBAL FONT SELECTOR
    // -------------------------------------------------------------------------
    function populateFontSelectors() {
      const ids = ['topbar-font-selector', 'settings-font-selector'];
      ids.forEach(id => {
        const sel = document.getElementById(id);
        if (!sel) return;
        sel.innerHTML = FONT_GROUPS.map(g =>
          `<optgroup label="${g.label}">${g.fonts.map(f => `<option value="${f}">${f}</option>`).join('')}</optgroup>`
        ).join('');
      });
    }

    function applyGlobalFont(fontName, persist = true) {
      const safe = fontName || 'Inter';
      document.documentElement.style.setProperty('--app-font', `'${safe}', 'Inter', system-ui, sans-serif`);
      const topSel = document.getElementById('topbar-font-selector');
      const setSel = document.getElementById('settings-font-selector');
      if (topSel) topSel.value = safe;
      if (setSel) setSel.value = safe;
      if (persist) {
        try { localStorage.setItem(FONT_KEY, safe); } catch (e) {}
      }
    }

    // -------------------------------------------------------------------------
    // 4. AUTH MODAL HELPERS (INCLUDING updatePlanSummary)
    // -------------------------------------------------------------------------
    function setAuthMode(mode) {
      const isLogin = mode === 'login';
      document.getElementById('login-form').classList.toggle('hidden', !isLogin);
      document.getElementById('login-form').classList.toggle('flex', isLogin);
      document.getElementById('register-form').classList.toggle('hidden', isLogin);
      document.getElementById('register-form').classList.toggle('flex', !isLogin);
      document.getElementById('auth-form-title').textContent = isLogin ? 'Login' : 'Create account';

      const tabLogin = document.getElementById('tab-login');
      const tabReg = document.getElementById('tab-register');
      if (isLogin) {
        tabLogin.className = 'px-3.5 py-1.5 rounded-lg bg-white text-slate-900 shadow-sm transition cursor-pointer';
        tabReg.className = 'px-3.5 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 transition cursor-pointer';
      } else {
        tabReg.className = 'px-3.5 py-1.5 rounded-lg bg-white text-slate-900 shadow-sm transition cursor-pointer';
        tabLogin.className = 'px-3.5 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 transition cursor-pointer';
      }
    }

    function updatePlanSummary() {
      const planEl = document.getElementById('reg-plan');
      const billEl = document.getElementById('reg-billing');
      const pill = document.getElementById('plan-summary-pill');
      if (!planEl || !billEl || !pill) return;
      const plans = {
        starter: { name: 'Starter Suite', monthly: 2500 },
        growth: { name: 'Growth Suite', monthly: 5200 },
        enterprise: { name: 'Enterprise Suite', monthly: 12000 }
      };
      const chosen = plans[planEl.value] || plans.growth;
      const isYearly = billEl.value === 'yearly';
      const price = isYearly ? Math.round(chosen.monthly * 0.8) : chosen.monthly;
      const note = isYearly ? 'billed yearly, 20% off' : 'billed monthly';
      pill.innerHTML = `Selected: <strong class="text-slate-900">${chosen.name}</strong> · KSh ${price.toLocaleString()} / mo (${note})`;
    }

    function applyUserProfile(user) {
      if (!user) return;
      const nameEl = document.getElementById('profile-name');
      const roleEl = document.getElementById('profile-role');
      const avEl = document.getElementById('profile-avatar');
      if (nameEl) nameEl.textContent = user.name || 'Guest';
      if (roleEl) roleEl.textContent = user.role || 'Admin';
      if (avEl) {
        const initials = (user.name || 'G').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
        avEl.textContent = initials || 'G';
      }
      if (user.company) {
        state.config.companyName = user.company;
        applyBranding();
      }
    }

    function showDashboardForUser(user) {
      applyUserProfile(user);
      saveState();
      const modal = document.getElementById('auth-modal');
      if (modal) modal.classList.add('hidden');
    }

    // -------------------------------------------------------------------------
    // 5. BRANDING & NAVIGATION
    // -------------------------------------------------------------------------
    function applyBranding() {
      const c = state.config;
      document.documentElement.style.setProperty('--brand-color', c.brandColor || '#1d4ed8');
      document.getElementById('topbar-brand').textContent = c.companyName || 'Acacia Logistics';
      document.getElementById('auth-side-brand').textContent = c.companyName || 'Acacia Logistics';
      document.getElementById('auth-brand-name').textContent = c.companyName || 'Acacia Logistics';
      const hubSel = document.getElementById('hub-selector');
      if (hubSel && c.hubName) {
        if (![...hubSel.options].some(o => o.value === c.hubName)) hubSel.add(new Option(c.hubName, c.hubName));
        hubSel.value = c.hubName;
      }
      const setComp = document.getElementById('set-company');
      const setHub = document.getElementById('set-hub');
      const setCol = document.getElementById('set-color');
      const setHex = document.getElementById('set-color-hex');
      const setApi = document.getElementById('set-api');
      if (setComp) setComp.value = c.companyName || '';
      if (setHub) setHub.value = c.hubName || '';
      if (setCol) setCol.value = c.brandColor || '#1d4ed8';
      if (setHex) setHex.value = (c.brandColor || '#1d4ed8').toUpperCase();
      if (setApi) setApi.value = c.apiUrl || '';
    }

    function switchView(view) {
      document.querySelectorAll('.view-section').forEach(s => s.classList.add('hidden'));
      const target = document.getElementById('view-' + view);
      if (target) target.classList.remove('hidden');

      document.querySelectorAll('.nav-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.view === view);
      });

      if (view === 'inventory') renderInventory();
      if (view === 'shipments') renderShipments();
      if (view === 'fleet') renderFleet();
      if (view === 'analytics') renderAnalytics();
      if (view === 'yard' && window.__resizeThree) setTimeout(window.__resizeThree, 60);
      if (window.lucide) lucide.createIcons();
    }

    // -------------------------------------------------------------------------
    // 6. HUD, INSPECTOR & KPI RENDERERS
    // -------------------------------------------------------------------------
    function updateKPIs() {
      const totalStock = state.inventory.reduce((sum, i) => sum + (Number(i.qty) || 0), 0);
      const trucksOnSite = state.fleet.filter(f => f.type === 'truck').length;
      const pending = state.shipments.filter(s => s.statusIdx < 4).length;
      const stockEl = document.getElementById('kpi-stock');
      const truckEl = document.getElementById('kpi-trucks');
      const pendEl = document.getElementById('kpi-pending');
      if (stockEl) stockEl.textContent = totalStock.toLocaleString();
      if (truckEl) truckEl.textContent = trucksOnSite;
      if (pendEl) pendEl.textContent = pending;
    }

    function renderInspector() {
      const a = state.fleet.find(f => f.id === selectedAssetId) || state.fleet[0];
      const card = document.getElementById('inspector-card');
      card.classList.toggle('sm:flex', !!a);
      if (!a) return;
      document.getElementById('insp-name').textContent = a.name;
      document.getElementById('insp-operator').textContent = `${a.operator} · ${a.type === 'forklift' ? 'Operator' : 'Driver'}`;
      document.getElementById('insp-status-badge').textContent = a.status;
      document.getElementById('insp-battery').textContent = `${a.battery}%`;
      document.getElementById('insp-battery-bar').style.width = `${a.battery}%`;
      document.getElementById('insp-speed').textContent = a.speed;
      document.getElementById('insp-zone').textContent = a.zone;
      document.getElementById('insp-task').textContent = a.task;
      document.getElementById('insp-cargo').textContent = a.cargo;
      document.getElementById('insp-site').textContent = state.config.hubName || 'Main Hub';
    }

    function renderHudShipment() {
      const s = state.shipments[0];
      if (!s) {
        document.getElementById('hud-ship-id').textContent = '—';
        document.getElementById('hud-ship-route').textContent = 'No shipments yet';
        document.getElementById('hud-ship-steps').innerHTML = '';
        return;
      }
      document.getElementById('hud-ship-id').textContent = s.id;
      document.getElementById('hud-ship-route').textContent = `${state.config.hubName} → ${s.dest}`;
      const stepsEl = document.getElementById('hud-ship-steps');
      stepsEl.innerHTML = SHIP_STAGES.map((st, idx) => {
        const done = idx < s.statusIdx;
        const curr = idx === s.statusIdx;
        const cls = curr
          ? 'bg-blue-600 text-white font-bold shadow-sm'
          : done
            ? 'bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200'
            : 'bg-slate-100 text-slate-400';
        return `<div class="rounded-lg px-1 py-1.5 truncate ${cls}" title="${st}">${st.split(' ')[0]}</div>`;
      }).join('');
    }

    function renderHudDocks() {
      const el = document.getElementById('hud-docks-list');
      if (!el) return;
      el.innerHTML = state.docks.map(d => {
        const badgeCls = d.status === 'Available'
          ? 'bg-emerald-50 text-emerald-700'
          : 'bg-blue-50 text-blue-700';
        return `<div class="flex items-center justify-between bg-white/75 rounded-lg px-2 py-1 border border-slate-200/70">
          <span class="font-bold text-slate-800">${d.id}</span>
          <span class="text-slate-500">${d.truck}</span>
          <span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold ${badgeCls}">${d.status}</span>
        </div>`;
      }).join('');
    }

    // -------------------------------------------------------------------------
    // 7. INVENTORY, SHIPMENTS, FLEET & ANALYTICS MODULES
    // -------------------------------------------------------------------------
    function renderInventory() {
      const q = (document.getElementById('inv-search').value || '').toLowerCase();
      const cat = document.getElementById('inv-cat-filter').value;
      const body = document.getElementById('inv-table-body');
      const rows = state.inventory.filter(i =>
        (cat === 'All' || i.cat === cat) &&
        (i.sku.toLowerCase().includes(q) || i.name.toLowerCase().includes(q))
      );
      body.innerHTML = rows.map(item => {
        const low = item.qty < 100;
        const badge = low
          ? '<span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[10px] font-bold">Low Stock</span>'
          : '<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">In Stock</span>';
        return `<tr>
          <td class="px-4 py-3 font-mono font-bold text-slate-800">${item.sku}</td>
          <td class="px-4 py-3 font-semibold text-slate-900">${item.name}</td>
          <td class="px-4 py-3 text-slate-600">${item.cat}</td>
          <td class="px-4 py-3 text-slate-600">${item.zone}</td>
          <td class="px-4 py-3 font-bold text-slate-900">${item.qty}</td>
          <td class="px-4 py-3">${badge}</td>
          <td class="px-4 py-3 text-right">
            <button onclick="window.__adjSku('${item.sku}', -5)" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700 cursor-pointer">-5</button>
            <button onclick="window.__adjSku('${item.sku}', 5)" class="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 font-bold text-blue-700 ml-1 cursor-pointer">+5</button>
          </td>
        </tr>`;
      }).join('');
    }

    window.__adjSku = function(sku, delta) {
      const item = state.inventory.find(i => i.sku === sku);
      if (!item) return;
      item.qty = Math.max(0, item.qty + delta);
      saveState(); updateKPIs(); renderInventory();
    };

    function renderShipments() {
      const grid = document.getElementById('ship-cards-grid');
      const list = state.shipments.filter(s => shipFilterStatus === 'All' || SHIP_STAGES[s.statusIdx] === shipFilterStatus);
      grid.innerHTML = list.map(s => {
        const st = SHIP_STAGES[s.statusIdx];
        const canAdv = s.statusIdx < 4;
        return `<div class="glass-strong rounded-2xl p-4 flex flex-col gap-2.5 text-xs">
          <div class="flex items-center justify-between">
            <span class="font-extrabold text-slate-900">${s.id}</span>
            <span class="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold">${st}</span>
          </div>
          <div class="text-slate-600">Destination: <strong class="text-slate-900">${s.dest}</strong></div>
          <div class="flex justify-between text-slate-500 text-[11px]">
            <span>${s.carrier}</span>
            <span>${s.items} pallets · ETA ${s.eta}</span>
          </div>
          ${canAdv
            ? `<button onclick="window.__advShip('${s.id}')" class="mt-1 py-1.5 rounded-xl brand-bg text-white font-bold text-[11px] cursor-pointer">Advance →</button>`
            : `<div class="mt-1 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-center font-bold text-[11px]">Completed</div>`}
        </div>`;
      }).join('');
    }

    window.__advShip = function(id) {
      const s = state.shipments.find(x => x.id === id);
      if (!s || s.statusIdx >= 4) return;
      s.statusIdx += 1;
      saveState(); updateKPIs(); renderShipments(); renderHudShipment();
      showToast(`${s.id} moved to ${SHIP_STAGES[s.statusIdx]}`);
    };

    function renderFleet() {
      document.getElementById('docks-grid').innerHTML = state.docks.map(d => `
        <div class="glass-strong rounded-2xl p-4 text-xs flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <span class="font-extrabold text-slate-900">${d.id}</span>
            <span class="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold">${d.status}</span>
          </div>
          <div class="text-slate-500">Assigned: <strong class="text-slate-800">${d.truck}</strong></div>
          <div class="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
            <div class="h-full brand-bg rounded-full" style="width:${d.util}%"></div>
          </div>
          <div class="text-[10px] font-semibold text-slate-500">${d.util}% Daily Utilization</div>
        </div>
      `).join('');

      document.getElementById('fleet-grid').innerHTML = state.fleet.map(f => `
        <div class="glass-strong rounded-2xl p-4 text-xs flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <span class="font-extrabold text-slate-900">${f.name}</span>
            <span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">${f.status}</span>
          </div>
          <div class="text-slate-500">${f.operator} · ${f.zone}</div>
          <div class="text-[11px] font-semibold text-slate-700">${f.task}</div>
          <div class="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
            <div class="h-full bg-emerald-500 rounded-full" style="width:${f.battery}%"></div>
          </div>
          <button onclick="switchView('yard'); window.__focusThreeAsset('${f.id}')" class="mt-1 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] cursor-pointer">Focus in Yard</button>
        </div>
      `).join('');
    }

    function renderAnalytics() {
      if (typeof Chart === 'undefined') return;
      Object.values(charts).forEach(c => { try { c.destroy(); } catch (e) {} });
      charts = {};

      charts.throughput = new Chart(document.getElementById('chart-throughput'), {
        type: 'bar',
        data: {
          labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
          datasets: [{ label: 'Shipments', data: [0, 0, 0, 0, 0, 0, 0], backgroundColor: '#1d4ed8', borderRadius: 6 }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
      });

      const catTotals = {};
      state.inventory.forEach(i => { catTotals[i.cat] = (catTotals[i.cat] || 0) + i.qty; });
      charts.categories = new Chart(document.getElementById('chart-categories'), {
        type: 'doughnut',
        data: {
          labels: Object.keys(catTotals),
          datasets: [{ data: Object.values(catTotals), backgroundColor: ['#1d4ed8', '#10b981', '#f59e0b', '#6366f1'] }]
        },
        options: { responsive: true, maintainAspectRatio: false }
      });

      charts.docks = new Chart(document.getElementById('chart-docks'), {
        type: 'bar',
        data: {
          labels: state.docks.map(d => d.id),
          datasets: [{ label: 'Utilization %', data: state.docks.map(d => d.util), backgroundColor: '#10b981', borderRadius: 6 }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { max: 100 } } }
      });

      charts.ontime = new Chart(document.getElementById('chart-ontime'), {
        type: 'line',
        data: {
          labels: ['W1', 'W2', 'W3', 'W4', 'W5', 'W6'],
          datasets: [{ label: 'On-Time %', data: [], borderColor: '#1d4ed8', tension: 0.35, fill: false }]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { min: 85, max: 100 } } }
      });
    }

    // -------------------------------------------------------------------------
    // 11. REAL PHOTO LIVE YARD (INTERACTIVE HOTSPOTS, ZOOM & CUSTOM PHOTO)
    // -------------------------------------------------------------------------
    function initThreeScene() {
      const wrapper = document.getElementById('photo-zoom-wrapper');
      const img = document.getElementById('warehouse-real-photo');
      let zoomLevel = 1;

      function applyZoom() {
        if (wrapper) wrapper.style.transform = `scale(${zoomLevel})`;
      }

      // Restore custom photo URL if saved
      if (state.config.yardPhoto && img) {
        img.src = state.config.yardPhoto;
      }
      const urlInput = document.getElementById('set-yard-photo-url');
      if (urlInput && state.config.yardPhoto && !state.config.yardPhoto.startsWith('data:')) {
        urlInput.value = state.config.yardPhoto;
      }

      // Highlight active hotspot pin
      function syncHotspotSelection() {
        document.querySelectorAll('.hotspot-pin').forEach(btn => {
          btn.classList.toggle('active', btn.dataset.asset === selectedAssetId);
        });
      }

      document.querySelectorAll('.hotspot-pin').forEach(btn => {
        btn.addEventListener('click', () => {
          selectedAssetId = btn.dataset.asset;
          syncHotspotSelection();
          renderInspector();
          showToast(`Inspecting ${selectedAssetId}`);
        });
      });

      window.__focusThreeAsset = function(id) {
        selectedAssetId = id;
        syncHotspotSelection();
        zoomLevel = 1.25;
        applyZoom();
      };

      window.__resizeThree = function() {};

      document.getElementById('btn-reset-cam').addEventListener('click', () => {
        zoomLevel = 1;
        applyZoom();
      });
      document.getElementById('btn-zoom-in').addEventListener('click', () => {
        zoomLevel = Math.min(2.2, +(zoomLevel + 0.2).toFixed(2));
        applyZoom();
      });
      document.getElementById('btn-zoom-out').addEventListener('click', () => {
        zoomLevel = Math.max(1, +(zoomLevel - 0.2).toFixed(2));
        applyZoom();
      });
      document.getElementById('btn-toggle-rotate').addEventListener('click', () => {
        zoomLevel = zoomLevel === 1 ? 1.15 : 1;
        applyZoom();
        showToast('Toggled yard view zoom');
      });
      document.getElementById('btn-toggle-follow').addEventListener('click', () => {
        window.__focusThreeAsset(selectedAssetId);
        showToast(`Zoomed to ${selectedAssetId}`);
      });
      document.getElementById('btn-follow-asset').addEventListener('click', () => {
        window.__focusThreeAsset(selectedAssetId);
        showToast(`Focused on ${selectedAssetId}`);
      });
      document.getElementById('btn-send-charge').addEventListener('click', () => {
        const a = state.fleet.find(f => f.id === selectedAssetId);
        if (!a) return;
        if (a.type !== 'forklift') { showToast('Select a forklift to send to charging bay'); return; }
        a.status = 'Charging';
        a.task = 'Routing to Charge Pad';
        renderInspector();
        showToast(`${selectedAssetId} routed to Charging Bay`);
      });

      // Custom photo upload handler in Settings
      const fileInput = document.getElementById('set-yard-photo-file');
      if (fileInput) {
        fileInput.addEventListener('change', (e) => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = (ev) => {
            if (img) img.src = ev.target.result;
            state.config.yardPhoto = ev.target.result;
            saveState();
            showToast('Custom warehouse photo applied!');
          };
          reader.readAsDataURL(file);
        });
      }
    }

    // -------------------------------------------------------------------------
    // 12. EVENT LISTENERS & BOOTSTRAP
    // -------------------------------------------------------------------------
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    document.getElementById('toggle-sidebar-btn').addEventListener('click', () => {
      const sb = document.getElementById('left-sidebar');
      sb.classList.toggle('w-56');
      sb.classList.toggle('w-16');
      document.querySelectorAll('.sidebar-label').forEach(l => l.classList.toggle('hidden'));
      setTimeout(() => { if (window.__resizeThree) window.__resizeThree(); }, 220);
    });

    document.getElementById('topbar-font-selector').addEventListener('change', (e) => {
      applyGlobalFont(e.target.value);
      showToast(`Font changed to ${e.target.value}`);
    });
    document.getElementById('settings-font-selector').addEventListener('change', (e) => {
      applyGlobalFont(e.target.value);
      showToast(`Font changed to ${e.target.value}`);
    });

    document.getElementById('hub-selector').addEventListener('change', (e) => {
      state.config.hubName = e.target.value;
      saveState();
      applyBranding();
      renderHudShipment();
      showToast(`Switched to ${e.target.value}`);
    });

    // Auth Modal Controls
    document.getElementById('open-auth-btn').addEventListener('click', () => document.getElementById('auth-modal').classList.remove('hidden'));
    document.getElementById('close-auth-btn').addEventListener('click', () => document.getElementById('auth-modal').classList.add('hidden'));
    document.getElementById('tab-login').addEventListener('click', () => setAuthMode('login'));
    document.getElementById('tab-register').addEventListener('click', () => setAuthMode('register'));
    document.getElementById('switch-to-login').addEventListener('click', () => setAuthMode('login'));
    document.getElementById('switch-to-register').addEventListener('click', () => setAuthMode('register'));
    document.getElementById('reg-plan').addEventListener('change', updatePlanSummary);
    document.getElementById('reg-billing').addEventListener('change', updatePlanSummary);

    document.getElementById('register-form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (document.getElementById('reg-password').value !== document.getElementById('reg-confirm').value) {
        showToast('Passwords do not match');
        return;
      }
      const user = {
        name: document.getElementById('reg-fullname').value.trim(),
        email: document.getElementById('reg-email').value.trim(),
        company: document.getElementById('reg-company').value.trim(),
        role: document.getElementById('reg-role').value,
        plan: document.getElementById('reg-plan').value,
        billing: document.getElementById('reg-billing').value
      };
      if (document.getElementById('reg-remember').checked) {
        try { localStorage.setItem(USER_KEY, JSON.stringify(user)); } catch (err) {}
      }
      applyUserProfile(user);
      saveState();
      document.getElementById('auth-modal').classList.add('hidden');
      showToast(`Welcome, ${user.name}!`);
    });

    document.getElementById('login-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const email = document.getElementById('login-email').value.trim();
      const company = document.getElementById('login-company').value.trim() || state.config.companyName;
      const name = email.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
      const user = { name, email, role: 'Admin', company };
      if (document.getElementById('login-remember').checked) {
        try { localStorage.setItem(USER_KEY, JSON.stringify(user)); } catch (err) {}
      }
      showDashboardForUser(user);
      showToast(`Signed in as ${name}`);
    });

    // Inventory listeners
    document.getElementById('inv-search').addEventListener('input', renderInventory);
    document.getElementById('inv-cat-filter').addEventListener('change', renderInventory);
    document.getElementById('btn-open-add-sku').addEventListener('click', () => document.getElementById('modal-add-sku').classList.remove('hidden'));
    document.getElementById('close-sku-modal').addEventListener('click', () => document.getElementById('modal-add-sku').classList.add('hidden'));
    document.getElementById('form-add-sku').addEventListener('submit', (e) => {
      e.preventDefault();
      state.inventory.unshift({
        sku: document.getElementById('new-sku-code').value.trim(),
        name: document.getElementById('new-sku-name').value.trim(),
        cat: document.getElementById('new-sku-cat').value,
        zone: document.getElementById('new-sku-zone').value.trim(),
        qty: parseInt(document.getElementById('new-sku-qty').value, 10) || 0
      });
      saveState(); updateKPIs(); renderInventory();
      document.getElementById('modal-add-sku').classList.add('hidden');
      e.target.reset();
      showToast('SKU added');
    });
    document.getElementById('btn-export-inv').addEventListener('click', () => {
      downloadCSV('stowbay_inventory.csv', [['SKU', 'Item Name', 'Category', 'Zone', 'Qty'], ...state.inventory.map(i => [i.sku, i.name, i.cat, i.zone, i.qty])]);
    });

    // Shipment listeners
    document.querySelectorAll('.ship-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        shipFilterStatus = tab.dataset.status;
        document.querySelectorAll('.ship-tab').forEach(t => {
          t.className = t === tab
            ? 'ship-tab px-3 py-1.5 rounded-xl text-xs font-bold brand-bg text-white cursor-pointer'
            : 'ship-tab px-3 py-1.5 rounded-xl text-xs font-semibold bg-white border border-slate-200 text-slate-700 cursor-pointer';
        });
        renderShipments();
      });
    });
    document.getElementById('btn-open-add-ship').addEventListener('click', () => document.getElementById('modal-add-ship').classList.remove('hidden'));
    document.getElementById('close-ship-modal').addEventListener('click', () => document.getElementById('modal-add-ship').classList.add('hidden'));
    document.getElementById('form-add-ship').addEventListener('submit', (e) => {
      e.preventDefault();
      state.shipments.unshift({
        id: 'SHP-' + Math.floor(76500 + Math.random() * 400),
        dest: document.getElementById('new-ship-dest').value.trim(),
        carrier: document.getElementById('new-ship-carrier').value.trim(),
        items: parseInt(document.getElementById('new-ship-items').value, 10) || 10,
        statusIdx: 0,
        eta: '23:15'
      });
      saveState(); updateKPIs(); renderShipments(); renderHudShipment();
      document.getElementById('modal-add-ship').classList.add('hidden');
      e.target.reset();
      showToast('Shipment created');
    });

    // Analytics CSV Export
    document.getElementById('btn-export-report').addEventListener('click', () => {
      downloadCSV('stowbay_report.csv', [
        ['Shipment ID', 'Destination', 'Carrier', 'Items', 'Status'],
        ...state.shipments.map(s => [s.id, s.dest, s.carrier, s.items, SHIP_STAGES[s.statusIdx]])
      ]);
    });

    // Settings listeners
    document.getElementById('set-color').addEventListener('input', (e) => {
      document.getElementById('set-color-hex').value = e.target.value;
    });
    document.getElementById('set-color-hex').addEventListener('input', (e) => {
      if (/^#[0-9A-Fa-f]{6}$/.test(e.target.value)) document.getElementById('set-color').value = e.target.value;
    });
    document.getElementById('btn-save-settings').addEventListener('click', () => {
      state.config.companyName = document.getElementById('set-company').value.trim() || 'Acacia Logistics';
      state.config.hubName = document.getElementById('set-hub').value.trim() || 'Main Hub';
      state.config.brandColor = document.getElementById('set-color').value;
      state.config.apiUrl = document.getElementById('set-api').value.trim();
      const photoUrl = document.getElementById('set-yard-photo-url').value.trim();
      if (photoUrl) {
        state.config.yardPhoto = photoUrl;
        const img = document.getElementById('warehouse-real-photo');
        if (img) img.src = photoUrl;
      }
      saveState();
      applyBranding();
      renderHudShipment();
      showToast('Settings saved & applied');
    });
    document.getElementById('btn-reset-demo').addEventListener('click', () => {
      if (!confirm('Delete all saved inventory, shipments and settings?')) return;
      localStorage.removeItem(STORAGE_KEY);
      state = JSON.parse(JSON.stringify(DEFAULT_STATE));
      applyBranding(); updateKPIs(); renderHudShipment(); renderHudDocks(); renderInspector();
      showToast('All data cleared');
    });

    // Boot App
    window.addEventListener('load', () => {
      loadState();
      populateFontSelectors();
      applyGlobalFont(localStorage.getItem(FONT_KEY) || 'Inter', false);
      updatePlanSummary();

      try {
        const savedUser = JSON.parse(localStorage.getItem(USER_KEY));
        if (savedUser) {
          applyUserProfile(savedUser);
          document.getElementById('auth-modal').classList.add('hidden');
        }
      } catch (e) {}

      applyBranding();
      updateKPIs();
      renderHudShipment();
      renderHudDocks();
      renderInspector();
      lucide.createIcons();
      initThreeScene();
    });
  
;
document.querySelectorAll('.acx-logo').forEach(i=>{i.src='acaciabooks-logo.png';if(!i.closest('#auth-modal')){i.style.cursor='pointer';i.onclick=()=>location.href='index.html'}});
document.getElementById('close-auth-btn').addEventListener('click',()=>location.href='index.html');
;
/* Yard dashboard: four views */
(function () {
  const img = document.getElementById('warehouse-real-photo'), spots = document.getElementById('yard-hotspots');
  const bar = document.getElementById('yard-views');
  if (!img || !bar) return;
  const u = id => 'https://images.unsplash.com/photo-' + id + '?auto=format&fit=crop&w=1920&q=85';
  const views = { docks: u('1780367261654-45395777b560'), aerial: u('1726776230760-ae81dc9d4e55'), gate: u('1720811559371-7b0ebd219127') };
  let inside = img.src;
  bar.addEventListener('click', e => {
    const b = e.target.closest('[data-yard]');
    if (!b) return;
    const v = b.dataset.yard;
    if (!Object.values(views).includes(img.src)) inside = img.src;
    img.src = v === 'inside' ? inside : views[v];
    spots.style.display = v === 'inside' ? '' : 'none';
    bar.querySelectorAll('[data-yard]').forEach(x => x.style.cssText = x === b ? 'background:#2563eb;color:#fff' : '');
  });
  bar.querySelector('[data-yard="inside"]').click();
})();

;
/* Right sidebar (same items as Books) */
(function () {
  const pop = document.getElementById('rs-pop'), box = pop.querySelector('textarea');
  const titles = { note: 'Acacia Notebook', web: 'Webinars', team: 'Team Status' };
  const hints = { note: 'Write a note…', web: 'List your webinars: date, time, link', team: 'What is your team working on?' };
  let key = '';
  document.getElementById('rs').addEventListener('click', e => {
    const b = e.target.closest('[data-rs]');
    if (!b) return;
    const v = b.dataset.rs;
    if (v.startsWith('https')) return window.open(v, '_blank', 'noopener');
    if (v === 'org') return switchView('settings');
    if (v === 'support') return toggleSupportPopup();
    key = 'acx-logistics-' + v;
    pop.querySelector('b').textContent = titles[v];
    box.placeholder = hints[v];
    try { box.value = localStorage.getItem(key) || ''; } catch (x) { box.value = ''; }
    pop.hidden = false;
  });
  box.addEventListener('input', () => { try { localStorage.setItem(key, box.value); } catch (x) {} });
  document.getElementById('rs-x').onclick = () => { pop.hidden = true; };
})();

;
/* Same Supabase project and sign-in as Acacia Books */
(function () {
  const URL_ = 'https://xglsampckermarjpczdf.supabase.co/rest/v1/';
  const KEY = 'sb_publishable_x-dPR7pzhvJgag9soW0I8w_yfKTmi6A';
  const DATA = 'stowbay_logistics_state_v3', USER = 'stowbay_user_profile_v3', CLOUD = 'logistics_state', DIRTY = 'acx_logistics_dirty';
  const set = Storage.prototype.setItem;
  const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const tokens = () => read('acx_sessions') || [];
  const headers = extra => Object.assign({ apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', 'x-acx-session': tokens().join(',') }, extra);
  const modal = document.getElementById('auth-modal');
  const say = m => alert(m);
  let ready = false, timer;

  async function push() {
    const u = read(USER), value = localStorage.getItem(DATA);
    if (!ready || !u || !u.companyId || !value) return;
    try {
      const r = await fetch(URL_ + 'company_state?on_conflict=company_id,key', {
        method: 'POST', headers: headers({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify({ company_id: u.companyId, key: CLOUD, value, updated_at: new Date().toISOString() })
      });
      if (!r.ok) throw new Error(r.status);
      localStorage.removeItem(DIRTY);
    } catch (e) { say('Saved on this device only. Cloud sync failed (' + e.message + '). Sign in again if this continues.'); ready = false; modal.classList.remove('hidden'); }
  }

  async function pull() {
    const u = read(USER);
    if (!u || !u.companyId) { modal.classList.remove('hidden'); return; }
    try {
      const r = await fetch(URL_ + 'company_state?select=value&key=eq.' + CLOUD + '&company_id=eq.' + encodeURIComponent(u.companyId), { headers: headers() });
      if (!r.ok) throw new Error(r.status);
      const rows = await r.json();
      ready = true;
      const local = localStorage.getItem(DATA);
      if (localStorage.getItem(DIRTY) || !rows.length) return push();
      const cloud = typeof rows[0].value === 'string' ? rows[0].value : JSON.stringify(rows[0].value);
      if (cloud !== local) { set.call(localStorage, DATA, cloud); location.reload(); }
    } catch (e) { say('Could not load your cloud data (' + e.message + '). Please sign in again.'); modal.classList.remove('hidden'); }
  }

  Storage.prototype.setItem = function (k, v) {
    set.call(this, k, v);
    if (k === DATA && this === localStorage) { set.call(this, DIRTY, '1'); clearTimeout(timer); timer = setTimeout(push, 1000); }
  };

  async function signIn() {
    const val = id => document.getElementById(id).value.trim();
    const email = val('login-email').toLowerCase(), company = val('login-company').toLowerCase();
    let rows;
    try {
      const r = await fetch(URL_ + 'rpc/acx_login', { method: 'POST', headers: headers(), body: JSON.stringify({ p_email: email, p_password: val('login-password'), p_company: null }) });
      if (!r.ok) throw new Error(r.status);
      rows = await r.json();
    } catch (e) { return say('Could not reach the server (' + e.message + ').'); }
    if (!rows.length) return say('Wrong email or password. Use your Acacia Books login.');
    const nameOf = x => String((x.data || {}).companyName || (x.data || {}).company || '');
    const row = company ? rows.find(x => nameOf(x).trim().toLowerCase() === company) : rows.length === 1 && rows[0];
    if (!row) return say('Type your company name exactly as it is in Acacia Books.');
    const before = read(USER), d = row.data || {};
    if (before && before.companyId && before.companyId !== row.company_id) { localStorage.removeItem(DATA); localStorage.removeItem(DIRTY); }
    if (row.session) set.call(localStorage, 'acx_sessions', JSON.stringify(tokens().concat(row.session).slice(-8)));
    set.call(localStorage, USER, JSON.stringify({ name: d.name || d.fullName || email.split('@')[0], email, role: d.role || 'User', company: nameOf(row), companyId: row.company_id }));
    location.reload();
  }

  document.addEventListener('submit', e => {
    if (e.target.id !== 'login-form' && e.target.id !== 'register-form') return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.target.id === 'login-form') signIn();
    else say('Create your account in Acacia Books, then sign in here with the same email, password and company name.');
  }, true);

  pull();
})();

;
/* Floating "Install app" button */
(function () {
  if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone) return;
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  let prompt = null;
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;right:16px;bottom:56px;z-index:95;display:flex;background:#1b5e20;color:#fff;border-radius:99px;box-shadow:0 8px 24px #0004;font:700 14px Cambria,Georgia,serif';
  bar.innerHTML = '<button type="button" style="padding:12px 8px 12px 18px;color:inherit;background:none;border:0;font:inherit;cursor:pointer">Install app</button><button type="button" aria-label="Close" style="padding:12px 16px 12px 8px;color:inherit;background:none;border:0;cursor:pointer">✕</button>';
  const [go, close] = bar.querySelectorAll('button');
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; });
  window.addEventListener('appinstalled', () => bar.remove());
  go.onclick = async () => {
    if (prompt) { prompt.prompt(); await prompt.userChoice; prompt = null; return; }
    alert('To install: on iPhone tap Share, then "Add to Home Screen". In Chrome or Edge open the menu and choose "Install app".');
  };
  close.onclick = () => bar.remove();
  document.body.appendChild(bar);
})();

;
/* Deliveries, goods received and stock from Books (read only) */
(function () {
  const URL_ = 'https://xglsampckermarjpczdf.supabase.co/rest/v1/company_state';
  const KEY = 'sb_publishable_x-dPR7pzhvJgag9soW0I8w_yfKTmi6A';
  const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const parse = v => { for (let i = 0; i < 3 && typeof v === 'string'; i++) { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; };
  const esc = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const lines = x => (Array.isArray(x.items) ? x.items : []).map(i => typeof i === 'string' ? i : [i.name || i.item || i.product || i.description, i.qty ?? i.quantity ?? i.receivedQty].filter(v => v != null && v !== '').join(' × ')).join(', ');
  let data = { deliveries: [], grns: [], stock: [], warehouses: [] };
  const tabs = {
    deliveries: ['Deliveries', ['Number', 'Date', 'Customer', 'Items', 'Location', 'Truck', 'Driver'], x => [x.dn || x.number, x.date, x.customer, lines(x), x.location, x.truckNumber, x.driver]],
    grns: ['Goods Received', ['Number', 'Date', 'Supplier', 'Items', 'Status'], x => [x.number || x.grnNumber, x.date, x.supplier, lines(x), x.status]],
    stock: ['Stock', ['Item', 'SKU', 'Quantity', 'Warehouse'], x => [x.name || x.item, x.sku, x.qty ?? x.quantity, x.warehouse]]
  };
  const inv = document.querySelector('#view-inventory > div');
  const own = Array.from(inv.children).slice(1);
  const box = document.createElement('div');
  box.innerHTML = '<p class="bk-status text-xs text-slate-500 mb-3"></p><input id="bk-find" placeholder="Search item, SKU or warehouse" class="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs mb-3"><div class="bk-table" data-t="stock"></div>';
  inv.appendChild(box);
  const find = box.querySelector('input');
  const note = m => document.querySelectorAll('.bk-status').forEach(p => { p.textContent = m; });
  const pick = document.createElement('select');
  pick.id = 'wh-pick';
  pick.title = 'Warehouse';
  pick.className = 'px-2 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 cursor-pointer';
  document.getElementById('yard-views').prepend(pick);
  const PICK = 'acx-logistics-warehouse';
  let chosen = localStorage.getItem(PICK) || '';
  const kpi = document.getElementById('kpi-stock');
  const inChosen = x => !chosen || x.warehouse === chosen;
  function showStock() {
    if (!data.stock.length) return;
    const total = data.stock.filter(inChosen).reduce((n, x) => n + (Number(x.qty ?? x.quantity) || 0), 0).toLocaleString();
    if (kpi.textContent !== total) kpi.textContent = total;
  }
  new MutationObserver(showStock).observe(kpi, { childList: true, characterData: true, subtree: true });
  pick.addEventListener('change', () => { chosen = pick.value; localStorage.setItem(PICK, chosen); draw(); });
  function draw() {
    const names = [...new Set(data.warehouses.map(w => w.name || w.warehouseName).concat(data.stock.map(x => x.warehouse)).filter(Boolean))];
    if (chosen && names.length && !names.includes(chosen)) chosen = '';
    pick.innerHTML = '<option value="">All warehouses</option>' + names.map(n => `<option>${esc(n)}</option>`).join('');
    pick.value = chosen;
    showStock();
    document.querySelectorAll('.bk-table[data-t]').forEach(out => {
      const t = out.dataset.t, [, head, row] = tabs[t], q = t === 'stock' ? find.value.toLowerCase() : '';
      const rows = data[t].filter(x => t !== 'stock' || inChosen(x)).reverse().map(row).filter(r => !q || r.join(' ').toLowerCase().includes(q));
      out.innerHTML = '<table><tr>' + head.map(x => `<th>${x}</th>`).join('') + '</tr>' + (rows.length ? rows.map(r => '<tr>' + r.map(v => `<td>${esc(v)}</td>`).join('') + '</tr>').join('') : `<tr><td colspan="${head.length}">No records found in the Books cloud for this company.</td></tr>`) + '</table>';
    });
    // Books stock replaces the local SKU list; the local list stays if Books has none
    own.forEach(el => { el.style.display = data.stock.length ? 'none' : ''; });
    find.hidden = box.querySelector('.bk-table').hidden = !data.stock.length;
  }
  async function load() {
    const u = read('stowbay_user_profile_v3');
    if (!u || !u.companyId) return;
    try {
      const r = await fetch(URL_ + '?select=key,value&company_id=eq.' + encodeURIComponent(u.companyId) + '&or=(key.in.(deliveries,grns,warehouses,inventory),key.like.inventory_*)', { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'x-acx-session': (read('acx_sessions') || []).join(',') } });
      if (!r.ok) throw new Error(r.status);
      const next = { deliveries: [], grns: [], stock: [], warehouses: [] };
      (await r.json()).forEach(row => {
        if (row.key === 'inventory') parse(row.value).forEach(i => next.stock.push(i));
        else if (row.key.startsWith('inventory_')) parse(row.value).forEach(i => next.stock.push(Object.assign({}, i, { warehouse: row.key.slice(10) })));
        else next[row.key] = parse(row.value).filter(Boolean);
      });
      data = next;
      window.acxBooks = next; window.dispatchEvent(new Event('acx-books'));
      note('From Acacia Books: ' + next.stock.length + ' stock items, ' + next.deliveries.length + ' deliveries, ' + next.grns.length + ' goods received. Updated ' + new Date().toLocaleTimeString() + '.');
    } catch (e) { note('Could not load Books records (' + e.message + '). Sign in again.'); }
    draw();
  }
  find.addEventListener('input', draw);
  document.querySelectorAll('[data-view="deliveries"],[data-view="grns"],[data-view="inventory"]').forEach(x => x.addEventListener('click', load));
  window.addEventListener('focus', load);
  setInterval(() => { if (!document.hidden) load(); }, 30000);
  draw(); load();
})();

;
/* Support panel: same markup as Acacia Books, with Logistics answers */
const SUPPORT_HTML = "<div class=\"hidden fixed bottom-20 right-4 w-96 bg-white border border-gray-200 rounded-xl shadow-2xl z-50 overflow-hidden flex flex-col font-sans transition-all duration-300\" id=\"supportPopup\"><div class=\"bg-white text-black p-3 flex justify-between items-center shadow-md border-b border-gray-200\"><div class=\"flex items-center gap-2.5\"><div class=\"relative\"><div class=\"w-8 h-8 rounded-full bg-gray-100 border border-gray-300 flex items-center justify-center text-sm\">\ud83e\udd16</div><span class=\"absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-400 border-2 border-white rounded-full\"></span></div><div><h3 class=\"font-bold text-sm tracking-wide leading-none text-black\">Acacia Support</h3><small class=\"text-gray-500 text-sm leading-tight block mt-0.5\">How can we help?</small></div></div><button class=\"text-gray-500 hover:text-black hover:bg-black/10 w-7 h-7 rounded-lg flex items-center justify-center text-sm transition-colors\" onclick=\"toggleSupportPopup()\">\u2715</button></div><div class=\"hidden items-center justify-between gap-2 bg-blue-50 border-b border-blue-100 px-3 py-1.5 text-sm text-blue-900\" id=\"supportContextBar\"></div><div class=\"p-3 bg-slate-50 space-y-2\" id=\"supportMainMenu\"><p class=\"text-slate-500 text-sm px-0.5\">Pick how you'd like help:</p><div class=\"grid grid-cols-2 gap-2\"><button class=\"flex flex-col items-start gap-0.5 bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 rounded-xl p-3 text-left shadow-sm transition-all\" onclick='axShowMode(\"navigate\")' type=\"button\"><span class=\"text-sm\">\ud83e\udded</span> <span class=\"font-bold text-sm text-slate-900\">Navigate</span> <span class=\"text-sm text-slate-500 leading-snug\">Find any module &amp; how to get there</span></button> <button class=\"flex flex-col items-start gap-0.5 bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 rounded-xl p-3 text-left shadow-sm transition-all\" onclick='axShowMode(\"ai\")' type=\"button\"><span class=\"text-sm\">\ud83e\udd16</span> <span class=\"font-bold text-sm text-slate-900\">AI Assistant</span> <span class=\"text-sm text-slate-500 leading-snug\">Ask a question, get an instant answer</span></button> <button class=\"flex flex-col items-start gap-0.5 bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 rounded-xl p-3 text-left shadow-sm transition-all\" onclick=\"axOpenChatOption()\" title=\"Chat with our support team\" type=\"button\"><span class=\"text-sm\">\ud83d\udcac</span> <span class=\"font-bold text-sm text-slate-900\">Chat</span> <span class=\"text-sm text-slate-500 leading-snug\">Live chat with our team</span></button> <button class=\"flex flex-col items-start gap-0.5 bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 rounded-xl p-3 text-left shadow-sm transition-all\" onclick=\"axOpenSupportEmail()\" type=\"button\"><span class=\"text-sm\">\u2709\ufe0f</span> <span class=\"font-bold text-sm text-slate-900\">Email</span> <span class=\"text-sm text-slate-500 leading-snug\">Send us an email about this screen</span></button></div></div><div class=\"hidden flex-col\" id=\"supportNavigateMode\"><div class=\"flex items-center gap-2 p-2 border-b border-slate-200 bg-white\"><button class=\"text-slate-500 hover:text-slate-800 text-sm font-semibold px-1.5 py-1 rounded hover:bg-slate-100\" onclick='axShowMode(\"menu\")' type=\"button\">\u2190 Back</button> <input class=\"flex-1 border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600\" id=\"axNavSearch\" oninput=\"axRenderNavList(this.value)\" placeholder=\"Search modules\u2026 (Payroll, Invoices)\"/></div><div class=\"h-80 overflow-y-auto p-2 bg-slate-50 space-y-1.5\" id=\"axNavResults\"></div></div><div class=\"hidden flex-col\" id=\"supportAIMode\"><div class=\"flex items-center gap-2 p-2 border-b border-slate-200 bg-white\"><button class=\"text-slate-500 hover:text-black-800 text-sm font-semibold px-1.5 py-1 rounded hover:bg-slate-100\" onclick='axShowMode(\"menu\")' type=\"button\">\u2190 Back</button> <span class=\"text-sm font-bold text-slate-800\">\ud83e\udd16 AI Assistant</span></div><div class=\"h-72 overflow-y-auto p-3 bg-slate-50 text-slate-800 text-sm space-y-3\" id=\"supportMessages\"></div><div class=\"p-3 bg-white border-t border-slate-200 flex flex-col gap-2\"><form class=\"flex gap-1.5\" onsubmit=\"event.preventDefault(),sendSupportQuestion()\"><input class=\"flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 placeholder-slate-400 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent transition-all\" id=\"supportQuestion\" placeholder=\"Type your question...\"/> <button class=\"bg-blue-900 hover:bg-blue-800 active:bg-indigo-950 text-white px-4 py-2 rounded-lg text-sm font-semibold shadow-sm transition-all flex items-center justify-center gap-1\" type=\"submit\"><span>Send</span></button></form></div></div></div>";
(function () {
  const holder = document.createElement('div');
  holder.innerHTML = SUPPORT_HTML + '<button id="helpFabButton" class="fixed right-4 z-50 px-3 py-2 rounded-full bg-blue-900 hover:bg-blue-800 text-white font-semibold shadow-2xl" style="bottom:72px" title="Help &amp; Support" onclick="toggleSupportPopup()"><span>Support</span></button>';
  document.body.append(...holder.children);
  const $ = id => document.getElementById(id);
  $('supportPopup').style.cssText = 'bottom:128px;z-index:96';
  const KB = [
    ['Dashboard', 'yard', 'dashboard warehouse view inside docks aerial truck yard', 'Open Live 3D Yard. Pick a warehouse and a view at the top.'],
    ['Inventory & SKUs', 'inventory', 'stock item sku quantity inventory', 'Open Inventory & SKUs. Books stock is listed there; add items in Acacia Books.'],
    ['Deliveries', 'deliveries', 'delivery deliveries note dispatch driver truck', 'Create the delivery note in Acacia Books. It then shows on the Deliveries page.'],
    ['Goods Received', 'grns', 'goods received grn supplier receive', 'Create the goods received note in Acacia Books. It then shows on the Goods Received page.'],
    ['Shipments & Orders', 'shipments', 'shipment order tracking', 'Open Shipments & Orders in the left sidebar.'],
    ['Fleet & Docks', 'fleet', 'fleet vehicle dock forklift', 'Open Fleet & Docks in the left sidebar.'],
    ['Analytics & Reports', 'analytics', 'report analytics chart csv', 'Open Analytics & Reports. You can download a CSV there.'],
    ['Settings', 'settings', 'settings company password organisation organization', 'Open Settings from the gear at the top or Organization Details on the right.']
  ];
  const open_ = v => { const n = document.querySelector('.nav-btn[data-view="' + v + '"]'); n ? n.click() : switchView(v); };
  const history_ = [];
  const say = (html, mine) => { const b = $('supportMessages'); b.insertAdjacentHTML('beforeend', `<div class="${mine ? 'text-right' : ''}"><div class="inline-block p-2.5 rounded-lg max-w-xs text-sm ${mine ? 'bg-blue-900 text-white' : 'bg-white border border-slate-200'}">${html}</div></div>`); b.scrollTop = b.scrollHeight; };
  const safe = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  window.toggleSupportPopup = () => { const p = $('supportPopup'); const was = p.classList.contains('hidden'); p.classList.toggle('hidden'); if (was) window.axShowMode('menu'); };
  window.axShowMode = m => {
    const menu = $('supportMainMenu'), nav = $('supportNavigateMode'), ai = $('supportAIMode');
    menu.classList.toggle('hidden', m !== 'menu');
    [[nav, 'navigate'], [ai, 'ai']].forEach(([el, k]) => { el.classList.toggle('hidden', m !== k); el.classList.toggle('flex', m === k); });
    if (m === 'navigate') window.axRenderNavList('');
  };
  window.axRenderNavList = q => {
    const t = (q || '').toLowerCase().trim();
    $('axNavResults').innerHTML = KB.map((k, i) => (k[0] + ' ' + k[2]).toLowerCase().includes(t) ? `<button type="button" data-kb="${i}" class="w-full text-left bg-white hover:bg-blue-50 border border-slate-200 rounded-lg p-2.5 text-sm font-semibold">${k[0]}</button>` : '').join('');
  };
  $('supportPopup').addEventListener('click', e => { const b = e.target.closest('[data-kb]'); if (b) { open_(KB[b.dataset.kb][1]); window.toggleSupportPopup(); } });
  window.sendSupportQuestion = async () => {
    const input = $('supportQuestion'), q = input.value.trim();
    if (!q) return;
    input.value = ''; say(safe(q), true);
    const words = q.toLowerCase().split(/\W+/);
    const hit = KB.find(k => k[2].split(' ').some(w => words.includes(w)));
    if (hit) return say(hit[3]);
    try {
      const r = await fetch('/api/support', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: q, history: history_ }) });
      const a = await r.json();
      if (!r.ok || !a.answer) throw new Error();
      history_.push({ role: 'user', text: q }, { role: 'assistant', text: a.answer }); say(safe(a.answer));
    } catch (e) {
      say("I couldn't answer that. Please use Chat or Email.");
      const x = $('supportEscalation'); if (x) x.classList.remove('hidden');
    }
  };
  window.axOpenSupportEmail = () => { location.href = 'mailto:info@acaciabooks.ke?subject=' + encodeURIComponent('Support request - Acacia Logistics'); };
  // live chat uses the same Books chat script and cloud
  window.__SUPA_URL__ = 'https://xglsampckermarjpczdf.supabase.co';
  window.__SUPA_KEY__ = 'sb_publishable_x-dPR7pzhvJgag9soW0I8w_yfKTmi6A';
  window.ACX_APP = 'Logistics';
  window.acxSession = () => { try { const u = JSON.parse(localStorage.getItem('stowbay_user_profile_v3')); return u && u.companyId ? { companyId: u.companyId, obj: { companyName: u.company, name: u.name, email: u.email } } : null; } catch (e) { return null; } };
  window.axOpenChatOption = () => {
    const go = () => { window.toggleSupportPopup(); window.acxOpenSupportPanel(); };
    if (window.acxOpenSupportPanel) return go();
    const sc = document.createElement('script');
    sc.src = 'acacia-support.js'; sc.onload = go; sc.onerror = () => alert('Support chat could not be loaded.');
    document.body.appendChild(sc);
  };
})();

;
/* Fleet with goods on board (for tracing), and reports for every module */
(function () {
  const API = 'https://xglsampckermarjpczdf.supabase.co/rest/v1/company_state', KEY = 'sb_publishable_x-dPR7pzhvJgag9soW0I8w_yfKTmi6A';
  const LOCAL = 'acx-logistics-vehicles';
  const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const esc = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const $ = id => document.getElementById(id);
  const books = () => window.acxBooks || { deliveries: [], grns: [], stock: [], warehouses: [] };
  const user = () => read('stowbay_user_profile_v3') || {};
  const hdr = x => Object.assign({ apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', 'x-acx-session': (read('acx_sessions') || []).join(',') }, x);
  const lines = d => (Array.isArray(d.items) ? d.items : []).map(i => typeof i === 'string' ? i : [i.name || i.item || i.description, i.qty ?? i.quantity].filter(v => v != null && v !== '').join(' × ')).join(', ');
  const COLS = [['reg', 'Vehicle / Reg No.'], ['type', 'Type'], ['driver', 'Driver'], ['ref', 'Delivery / GRN No.'], ['goods', 'Goods on board'], ['status', 'Status'], ['date', 'Date']];
  // one list per company, kept in this browser and in company_state
  const owner = () => user().companyId || '';
  const local = () => { const x = read(LOCAL); return x && x.owner === owner() ? x.rows : []; };
  const keep = rows => localStorage.setItem(LOCAL, JSON.stringify({ owner: owner(), rows }));
  async function cloud() {
    if (!owner()) return local();
    const r = await fetch(API + '?select=value&key=eq.logistics_vehicles&company_id=eq.' + encodeURIComponent(owner()), { headers: hdr() });
    if (!r.ok) throw new Error(r.status);
    const rows = await r.json();
    if (!rows.length) return local();
    const v = rows[0].value;
    return typeof v === 'string' ? JSON.parse(v) : v;
  }
  async function change(fn) {
    try {
      const rows = fn(await cloud()); keep(rows); draw();
      if (!owner()) return;
      const r = await fetch(API + '?on_conflict=company_id,key', { method: 'POST', headers: hdr({ Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify({ company_id: owner(), key: 'logistics_vehicles', value: JSON.stringify(rows), updated_at: new Date().toISOString() }) });
      if (!r.ok) throw new Error(r.status);
    } catch (e) { alert('Vehicle not saved to the cloud (' + e.message + '). Sign in again and retry.'); }
  }
  function print(title, head, rows) {
    const w = window.open('', '_blank');
    if (!w) return alert('Allow pop-ups to print.');
    w.document.write('<title>' + esc(title) + '</title><style>body{font-family:Cambria,Georgia,serif}table{border-collapse:collapse;width:100%}th,td{border:1px solid #999;padding:6px;text-align:left;font-size:12px}p{margin-top:40px}</style><h2>' + esc(user().company || 'Acacia Logistics') + ' — ' + esc(title) + '</h2><div>' + esc(new Date().toLocaleString()) + '</div><table><tr>' + head.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr>' + rows.map(r => '<tr>' + r.map(v => '<td>' + esc(v) + '</td>').join('') + '</tr>').join('') + '</table><p>Dispatched by: ______________ &nbsp; Received by: ______________</p>');
    w.document.close(); w.focus(); w.print();
  }
  const table = (head, rows, extra) => '<table><tr>' + head.map(h => '<th>' + esc(h) + '</th>').join('') + (extra ? '<th></th>' : '') + '</tr>' + (rows.length ? rows.map((r, i) => '<tr>' + r.map(v => '<td>' + esc(v) + '</td>').join('') + (extra ? extra(i) : '') + '</tr>').join('') : '<tr><td colspan="8">Nothing yet.</td></tr>') + '</table>';
  const cls = 'class="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"', btn = 'class="px-3 py-2 rounded-xl brand-bg text-white text-xs font-bold cursor-pointer"';

  const fleet = document.createElement('div');
  fleet.innerHTML = `<h2 class="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">My fleet and goods on board</h2>
    <div class="flex flex-wrap gap-2 mb-2"><input id="v-reg" placeholder="Reg No. / name" ${cls}><select id="v-type" ${cls}><option>Truck</option><option>Van</option><option>Pickup</option><option>Motorbike</option><option>Forklift</option></select><input id="v-driver" placeholder="Driver" ${cls}><input id="v-ref" list="v-refs" placeholder="Delivery / GRN No." ${cls}><datalist id="v-refs"></datalist><input id="v-goods" placeholder="Goods on board" ${cls}><select id="v-status" ${cls}><option>Loading</option><option>In transit</option><option>Delivered</option><option>Available</option></select><button type="button" id="v-add" ${btn}>Add to fleet</button></div>
    <div class="flex flex-wrap gap-2 mb-2"><input id="v-find" placeholder="Trace: goods, reg, driver or number" ${cls} style="flex:1"><button type="button" id="v-print" ${btn}>Print list</button></div><div class="bk-table" id="v-list"></div>`;
  document.querySelector('#view-fleet > div').appendChild(fleet);
  let shown = [];
  function draw() {
    const q = $('v-find').value.toLowerCase();
    shown = local().filter(v => !q || COLS.map(c => v[c[0]]).join(' ').toLowerCase().includes(q));
    $('v-list').innerHTML = table(COLS.map(c => c[1]), shown.map(v => COLS.map(c => v[c[0]])), i => `<td><button type="button" data-p="${i}">🖨 Note</button> <button type="button" data-x="${i}">✕</button></td>`);
  }
  $('v-find').addEventListener('input', draw);
  $('v-ref').addEventListener('change', () => {
    const n = $('v-ref').value, d = books().deliveries.find(x => (x.dn || x.number) === n) || books().grns.find(x => (x.number || x.grnNumber) === n);
    if (d) { $('v-goods').value = lines(d); if (d.driver) $('v-driver').value = d.driver; if (d.truckNumber) $('v-reg').value = d.truckNumber; }
  });
  $('v-add').onclick = () => {
    const v = { id: Date.now(), date: new Date().toLocaleDateString() };
    ['reg', 'type', 'driver', 'ref', 'goods', 'status'].forEach(k => { v[k] = $('v-' + k).value.trim(); });
    if (!v.reg) return alert('Enter the vehicle registration or name.');
    change(rows => rows.concat(v));
    ['reg', 'driver', 'ref', 'goods'].forEach(k => { $('v-' + k).value = ''; });
  };
  $('v-print').onclick = () => print('Fleet and goods', COLS.map(c => c[1]), shown.map(v => COLS.map(c => v[c[0]])));
  $('v-list').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.p) { const v = shown[b.dataset.p]; return print('Goods note — ' + v.reg, ['Detail', 'Value'], COLS.map(c => [c[1], v[c[0]]])); }
    const id = shown[b.dataset.x].id;
    if (confirm('Remove this vehicle entry?')) change(rows => rows.filter(v => v.id !== id));
  });

  const host = document.querySelector('#view-analytics > div');
  const charts = Array.from(host.children);
  const rep = document.createElement('div');
  rep.id = 'rp';
  rep.innerHTML = `<div class="rp-total"></div><input id="rp-q" placeholder="🔍 Search Reports..."><div class="rp-main"><nav id="rp-side"></nav><div id="rp-body"></div></div>`;
  host.prepend(rep);
  const state = () => read('stowbay_logistics_state_v3') || {};
  const auto = list => { const h = [...new Set(list.flatMap(x => Object.keys(x).filter(k => typeof x[k] !== 'object')))]; return [h, list.map(x => h.map(k => x[k]))]; };
  const itemsOf = d => (Array.isArray(d.items) ? d.items : []).map(i => typeof i === 'string' ? [i, ''] : [i.name || i.item || i.description, i.qty ?? i.quantity ?? i.receivedQty]);
  const qty = x => Number(x.qty ?? x.quantity) || 0;
  const group = (list, key, label) => { const m = {}; list.forEach(x => { const k = key(x) || '(blank)'; m[k] = m[k] || [0, 0]; m[k][0]++; m[k][1] += itemsOf(x).reduce((n, i) => n + (Number(i[1]) || 0), 0); }); return [[label, 'Records', 'Total quantity'], Object.entries(m).map(([k, v]) => [k, ...v])]; };
  const stock = f => [['Item', 'SKU', 'Quantity', 'Warehouse'], books().stock.filter(f || (() => true)).map(x => [x.name || x.item, x.sku, x.qty ?? x.quantity, x.warehouse])];
  const dels = () => [['Number', 'Date', 'Customer', 'Items', 'Truck', 'Driver'], books().deliveries.map(d => [d.dn || d.number, d.date, d.customer, lines(d), d.truckNumber, d.driver])];
  const grns = () => [['Number', 'Date', 'Supplier', 'Items', 'Status'], books().grns.map(d => [d.number || d.grnNumber, d.date, d.supplier, lines(d), d.status])];
  const itemRows = (list, no, who, label) => [['Number', 'Date', label, 'Item', 'Quantity'], list.flatMap(d => itemsOf(d).map(i => [no(d), d.date, d[who], ...i]))];
  const veh = f => [COLS.map(c => c[1]), local().filter(f || (() => true)).map(v => COLS.map(c => v[c[0]]))];
  const CATS = {
    'Stock Reports': {
      'Stock on Hand': () => stock(),
      'Out of Stock': () => stock(x => qty(x) <= 0),
      'Stock by Warehouse': () => { const m = {}; books().stock.forEach(x => { const k = x.warehouse || '(blank)'; m[k] = m[k] || [0, 0]; m[k][0]++; m[k][1] += qty(x); }); return [['Warehouse', 'Items', 'Total quantity'], Object.entries(m).map(([k, v]) => [k, ...v])]; },
      'Warehouse List': () => auto(books().warehouses)
    },
    'Delivery Reports': {
      'All Deliveries': dels,
      'Delivered Items': () => itemRows(books().deliveries, d => d.dn || d.number, 'customer', 'Customer'),
      'Deliveries by Customer': () => group(books().deliveries, d => d.customer, 'Customer'),
      'Deliveries by Driver': () => group(books().deliveries, d => d.driver, 'Driver')
    },
    'Goods Received Reports': {
      'All Goods Received': grns,
      'Received Items': () => itemRows(books().grns, d => d.number || d.grnNumber, 'supplier', 'Supplier'),
      'Receipts by Supplier': () => group(books().grns, d => d.supplier, 'Supplier')
    },
    'Fleet Reports': {
      'Fleet & Goods on Board': () => veh(),
      'Goods In Transit': () => veh(v => v.status === 'In transit'),
      'Delivered by Fleet': () => veh(v => v.status === 'Delivered')
    },
    'Operations Reports': {
      'Shipments & Orders': () => auto(state().shipments || []),
      'Operations Charts': null
    }
  };
  const ALL = Object.entries(CATS).flatMap(([c, r]) => Object.keys(r).map(n => ({ n, c, fn: r[n] })));
  const prefs = () => read('acx-logistics-report-prefs') || { fav: [], seen: {} };
  const savePrefs = p => localStorage.setItem('acx-logistics-report-prefs', JSON.stringify(p));
  let openName = '', favOnly = false, current = [[], []];
  const closed = new Set();
  function report() {
    const p = prefs(), q = $('rp-q').value.toLowerCase(), r = ALL.find(x => x.n === openName);
    const star = n => `<button type="button" class="star" data-star="${esc(n)}">${p.fav.includes(n) ? '★' : '☆'}</button>`;
    const link = n => `<button type="button" class="open${n === openName ? ' on' : ''}" data-open="${esc(n)}">📁 ${esc(n)}</button>`;
    rep.querySelector('.rp-total').textContent = 'Total Reports: ' + ALL.length;
    $('rp-side').innerHTML = '<button type="button" data-tab="fav"><b>⭐ Favorites</b></button>' + p.fav.map(n => `<div>${link(n)}${star(n)}</div>`).join('') + Object.keys(CATS).map(c => `<button type="button" class="cat" data-cat="${c}"><b>${closed.has(c) ? '▶' : '▼'} ${c}</b><small>(${Object.keys(CATS[c]).length})</small></button>` + (closed.has(c) ? '' : Object.keys(CATS[c]).map(n => `<div>${link(n)}${star(n)}</div>`).join(''))).join('');
    charts.forEach(el => { el.style.display = r && !r.fn ? '' : 'none'; });
    if (r) {
      const [head, rows] = r.fn ? r.fn() : [[], []];
      current = [head, rows.filter(row => !q || row.join(' ').toLowerCase().includes(q))];
      $('rp-body').innerHTML = `<div class="rp-bar"><button type="button" data-tab="back">← Reports</button><b>${esc(r.n)}</b>${r.fn ? '<button type="button" data-tab="print">Print</button><button type="button" data-tab="csv">Download CSV</button>' : ''}</div>` + (r.fn ? `<div class="bk-table">${table(...current)}</div>` : '');
      return;
    }
    const list = ALL.filter(x => (!favOnly || p.fav.includes(x.n)) && (x.n + ' ' + x.c).toLowerCase().includes(q));
    $('rp-body').innerHTML = `<div class="rp-bar"><button type="button" data-tab="fav" class="${favOnly ? 'on' : ''}">⭐ Favorites (${p.fav.length})</button><button type="button" data-tab="all" class="${favOnly ? '' : 'on'}">All reports</button></div><div class="bk-table"><table><tr><th>Report Name</th><th>Category</th><th>Created By</th><th>Last Visited</th></tr>` + list.map(x => `<tr><td>${link(x.n)}</td><td>${x.c}</td><td>System Generated</td><td>${p.seen[x.n] ? new Date(p.seen[x.n]).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}</td></tr>`).join('') + '</table></div>';
  }
  $('rp-q').oninput = report;
  rep.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset, p = prefs();
    if (d.star) { p.fav = p.fav.includes(d.star) ? p.fav.filter(n => n !== d.star) : p.fav.concat(d.star); savePrefs(p); }
    else if (d.open) { openName = d.open; $('rp-q').value = ''; p.seen[openName] = Date.now(); savePrefs(p); }
    else if (d.cat) { closed.has(d.cat) ? closed.delete(d.cat) : closed.add(d.cat); }
    else if (d.tab === 'fav' || d.tab === 'all') { favOnly = d.tab === 'fav'; openName = ''; }
    else if (d.tab === 'back') openName = '';
    else if (d.tab === 'print') return print(openName, current[0], current[1]);
    else if (d.tab === 'csv') {
      const csv = [current[0], ...current[1]].map(r => r.map(v => { let t = String(v ?? ''); if (/^[=+\-@]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; }).join(',')).join('\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = openName + '.csv'; return a.click();
    }
    report();
  });
  async function refresh() {
    $('v-refs').innerHTML = books().deliveries.map(d => d.dn || d.number).concat(books().grns.map(d => d.number || d.grnNumber)).map(n => '<option value="' + esc(n) + '">').join('');
    try { keep(await cloud()); } catch (e) { /* offline: show the copy in this browser */ }
    draw(); report();
  }
  document.querySelectorAll('[data-view="fleet"],[data-view="analytics"]').forEach(x => x.addEventListener('click', refresh));
  window.addEventListener('acx-books', () => { report(); });
  refresh();
})();
