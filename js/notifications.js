/**
 * ARI-CONTROL - PUSH NOTIFICATIONS CONTROLLER (MÓVIL & PC)
 * Web Push / Service Worker Notifications & Daily Alert Engine for Cobros & Gastos
 */

const NotificationsController = {
  permission: 'default',
  checkIntervalId: null,

  init() {
    this.checkSupport();
    this.bindEvents();
    this.updateUI();

    // In Native Android APK, ensure push notifications are enabled by default without manual button
    const isNativeApk = !!(window.AndroidApp || window.AndroidBridge);
    if (isNativeApk && !this.isGranted() && window.AndroidApp && typeof window.AndroidApp.requestNotificationPermission === 'function') {
      try {
        window.AndroidApp.requestNotificationPermission();
        this.permission = 'granted';
      } catch (e) {}
    }

    if (this.isGranted() || isNativeApk) {
      setTimeout(() => this.checkDailyAlerts(false), 1500);
    }

    if (!this.checkIntervalId) {
      this.checkIntervalId = setInterval(() => {
        if (this.isGranted() || isNativeApk) {
          this.checkDailyAlerts(false);
        }
      }, 20 * 60 * 1000);
    }
  },

  checkSupport() {
    if (typeof window.AndroidApp !== 'undefined') {
      return true;
    }
    if (!('Notification' in window)) {
      return false;
    }
    this.permission = Notification.permission;
    return true;
  },

  isGranted() {
    if (typeof window.AndroidApp !== 'undefined' && window.AndroidApp.isNotificationEnabled) {
      return window.AndroidApp.isNotificationEnabled();
    }
    return 'Notification' in window && Notification.permission === 'granted';
  },

  async requestPermission() {
    // 1. Native Android APK Bridge
    if (typeof window.AndroidApp !== 'undefined' && window.AndroidApp.requestNotificationPermission) {
      try {
        window.AndroidApp.requestNotificationPermission();
        this.permission = 'granted';
        this.updateUI();
        this.updateModalContent();
        Utils.showToast('¡Notificaciones Push nativas habilitadas en tu teléfono!', 'success');
        setTimeout(() => {
          this.sendPushNotification({
            title: 'Ari-Control • Alertas de Cobro Activas',
            body: 'Te recordaremos las fechas y montos exactos a cobrar a tus deudores.',
            tag: 'welcome-apk-notification',
            url: './index.html?tab=loans'
          });
          this.checkDailyAlerts(true);
        }, 1200);
        return true;
      } catch (err) {
        console.warn('[Notificaciones APK] Error al solicitar permisos:', err);
      }
    }

    if (!('Notification' in window)) {
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
      if (isIOS) {
        Utils.showToast('En iPhone/iPad: agrega la app al inicio para activar alertas Push.', 'info');
      } else {
        Utils.showToast('Tu dispositivo no admite notificaciones Push.', 'warning');
      }
      return false;
    }

    try {
      // Request permission (compatible with promise and callback implementations)
      let perm;
      if (Notification.requestPermission.length === 0) {
        perm = await Notification.requestPermission();
      } else {
        perm = await new Promise((resolve) => Notification.requestPermission(resolve));
      }

      this.permission = perm;
      this.updateUI();
      this.updateModalContent();

      if (perm === 'granted') {
        Utils.showToast('Alertas Push activadas en este dispositivo', 'success');
        await this.sendPushNotification({
          title: 'Ari-Control • Alertas de Cobro Activas',
          body: 'Recibirás avisos de cobros y pagos del día en tu móvil o PC.',
          tag: 'welcome-notification',
          url: './index.html?tab=loans'
        });
        this.checkDailyAlerts(true);
        return true;
      } else if (perm === 'denied') {
        Utils.showToast('Permiso bloqueado. Habilítalo en los ajustes del dispositivo.', 'warning');
        return false;
      }
    } catch (err) {
      console.error('[Notificaciones] Error solicitando permisos:', err);
      return false;
    }
    return false;
  },

  bindEvents() {
    const btnBell = document.getElementById('btn-toggle-notifications');
    if (btnBell) {
      btnBell.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleDropdown();
      });
    }

    document.addEventListener('click', (e) => {
      if (this.dropdownEl && this.dropdownEl.classList.contains('open')) {
        if (!e.target.closest('#notif-dropdown') && !e.target.closest('#btn-toggle-notifications')) {
          this.closeDropdown();
        }
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.dropdownEl && this.dropdownEl.classList.contains('open')) {
        this.closeDropdown();
      }
    });

    window.addEventListener('resize', () => {
      if (this.dropdownEl && this.dropdownEl.classList.contains('open')) {
        this.positionDropdown();
      }
    });

    window.addEventListener('storage', () => this.updateUI());
  },

  ensureDropdown() {
    if (this.dropdownEl && document.body.contains(this.dropdownEl)) return this.dropdownEl;
    const el = document.createElement('div');
    el.id = 'notif-dropdown';
    el.className = 'notif-dropdown';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Notificaciones');
    document.body.appendChild(el);
    this.dropdownEl = el;
    return el;
  },

  positionDropdown() {
    const btn = document.getElementById('btn-toggle-notifications');
    const el = this.ensureDropdown();
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const dropW = Math.min(372, window.innerWidth - 20);
    const rightGap = Math.max(10, window.innerWidth - rect.right);
    el.style.width = `${dropW}px`;
    el.style.top = `${rect.bottom + 8}px`;
    el.style.right = `${Math.min(rightGap, window.innerWidth - dropW - 10)}px`;
  },

  toggleDropdown() {
    const el = this.ensureDropdown();
    if (el.classList.contains('open')) {
      this.closeDropdown();
    } else {
      this.renderDropdownContent();
      this.positionDropdown();
      requestAnimationFrame(() => el.classList.add('open'));
    }
  },

  closeDropdown() {
    if (this.dropdownEl) this.dropdownEl.classList.remove('open');
  },

  openNotificationModal() {
    this.toggleDropdown();
  },

  renderDropdownContent() {
    const el = this.ensureDropdown();
    const summary = this.getTodaySummary();
    const hasAny = summary.overdueCount > 0 || summary.cobrosCount > 0 || summary.pagosCount > 0;

    const esc = (str) => {
      const d = document.createElement('div');
      d.textContent = str || '';
      return d.innerHTML;
    };

    const getDaysLate = (loan) => {
      if (typeof loan.daysOverdue === 'number' && loan.daysOverdue > 0) return loan.daysOverdue;
      if (typeof loan.daysLate === 'number' && loan.daysLate > 0) return loan.daysLate;
      const dueStr = loan.nextCuota && loan.nextCuota.date ? loan.nextCuota.date : loan.nextPaymentDate;
      if (!dueStr) return 0;
      const diff = Math.floor((new Date(summary.todayStr + 'T00:00:00') - new Date(dueStr + 'T00:00:00')) / 86400000);
      return diff > 0 ? diff : 0;
    };

    let itemsHtml = '';
    if (!hasAny) {
      itemsHtml = `
        <div class="notif-drop-empty">
          <span class="notif-dot emerald"></span>
          <div class="notif-drop-text">
            <strong>Todo al día</strong>
            <small>No tienes cobros vencidos ni cuotas pendientes para hoy.</small>
          </div>
        </div>
      `;
    } else {
      // 1. Moras (Overdue loans — clear debtor, cuota, amount & days overdue)
      if (summary.overdueCount > 0) {
        const shownOverdues = summary.overdues.slice(0, 3);
        shownOverdues.forEach(o => {
          const cuotaNum = (o.nextCuota && (o.nextCuota.installmentNumber || o.nextCuota.number)) || (Number(o.paidInstallments || 0) + 1);
          const totalC = Number(o.totalInstallments || 1);
          const monto = o.nextCuota ? Number(o.nextCuota.amount) : Number(o.installmentAmount || o.remainingAmount || 0);
          const late = getDaysLate(o);
          const lateTxt = late > 0 ? ` · ${late}d de atraso` : ' · Vencido';
          itemsHtml += `
            <div class="notif-drop-item overdue" onclick="NotificationsController.closeDropdown(); App.switchTab('loans'); LoansModule.switchSubTab('agenda');">
              <span class="notif-dot rose"></span>
              <div class="notif-drop-text">
                <strong>Mora · ${esc(o.clientName)}</strong>
                <small>Cuota #${cuotaNum}/${totalC} · ${Utils.formatCurrency(monto, o.currency || 'PEN')}${lateTxt}</small>
              </div>
              <span class="notif-drop-go">Cobrar</span>
            </div>
          `;
        });
        if (summary.overdueCount > 3) {
          itemsHtml += `
            <div class="notif-drop-item overdue" onclick="NotificationsController.closeDropdown(); App.switchTab('loans'); LoansModule.switchSubTab('agenda');">
              <span class="notif-dot rose"></span>
              <div class="notif-drop-text">
                <strong>+${summary.overdueCount - 3} préstamo(s) más en mora</strong>
                <small>Toca para revisar toda la agenda vencida</small>
              </div>
              <span class="notif-drop-go">Ver</span>
            </div>
          `;
        }
      }

      // 2. Cobros programados para hoy
      if (summary.cobrosCount > 0) {
        const shownToday = summary.cobrosToday.slice(0, 3);
        shownToday.forEach(c => {
          const cuotaNum = (c.nextCuota && (c.nextCuota.installmentNumber || c.nextCuota.number)) || (Number(c.paidInstallments || 0) + 1);
          const totalC = Number(c.totalInstallments || 1);
          const monto = c.nextCuota ? Number(c.nextCuota.amount) : Number(c.installmentAmount || 0);
          itemsHtml += `
            <div class="notif-drop-item due-today" onclick="NotificationsController.closeDropdown(); App.switchTab('loans'); LoansModule.switchSubTab('agenda');">
              <span class="notif-dot aqua"></span>
              <div class="notif-drop-text">
                <strong>Cobro hoy · ${esc(c.clientName)}</strong>
                <small>Cuota #${cuotaNum}/${totalC} · ${Utils.formatCurrency(monto, c.currency || 'PEN')} · Vence hoy</small>
              </div>
              <span class="notif-drop-go">Ver</span>
            </div>
          `;
        });
        if (summary.cobrosCount > 3) {
          itemsHtml += `
            <div class="notif-drop-item due-today" onclick="NotificationsController.closeDropdown(); App.switchTab('loans'); LoansModule.switchSubTab('agenda');">
              <span class="notif-dot aqua"></span>
              <div class="notif-drop-text">
                <strong>+${summary.cobrosCount - 3} cobro(s) más hoy</strong>
                <small>Total programado: S/ ${summary.totalCobrosMonto.toFixed(2)}</small>
              </div>
              <span class="notif-drop-go">Ver</span>
            </div>
          `;
        }
      }

      // 3. Gastos registrados hoy
      if (summary.pagosCount > 0) {
        const titles = summary.pagosToday.map(p => esc(p.title)).slice(0, 2).join(', ');
        const extra = summary.pagosCount > 2 ? ` (+${summary.pagosCount - 2})` : '';
        itemsHtml += `
          <div class="notif-drop-item expense-today" onclick="NotificationsController.closeDropdown(); App.switchTab('expenses');">
            <span class="notif-dot amber"></span>
            <div class="notif-drop-text">
              <strong>${summary.pagosCount} gasto${summary.pagosCount > 1 ? 's' : ''} hoy · S/ ${summary.totalPagosMonto.toFixed(2)}</strong>
              <small>${titles}${extra}</small>
            </div>
            <span class="notif-drop-go">Ver</span>
          </div>
        `;
      }
    }

    el.innerHTML = `
      <div class="notif-drop-head">
        <strong>Notificaciones</strong>
        <span class="notif-drop-date">${Utils.formatDate(summary.todayStr)}</span>
      </div>
      <div class="notif-drop-list">${itemsHtml}</div>
    `;
  },

  updateUI() {
    const badge = document.getElementById('notif-badge');
    const summary = this.getTodaySummary();
    const totalAlerts = summary.cobrosCount + summary.overdueCount + summary.pagosCount;

    if (badge) {
      if (totalAlerts > 0) {
        badge.textContent = totalAlerts > 9 ? '9+' : totalAlerts;
        badge.style.display = 'inline-flex';
        badge.className = summary.overdueCount > 0 ? 'notif-badge overdue' : 'notif-badge';
      } else {
        badge.style.display = 'none';
      }
    }
  },

  getTodaySummary() {
    const todayStr = Utils.getTodayString();

    let cobrosToday = [];
    let overdues = [];
    if (typeof LoansModule !== 'undefined' && LoansModule.getTodayCollections) {
      const collections = LoansModule.getTodayCollections();
      cobrosToday = collections.filter(c => c.status === 'due-today');
      overdues = collections.filter(c => c.status === 'overdue');
    }

    let pagosToday = [];
    if (typeof Storage !== 'undefined') {
      const expenses = Storage.getExpenses() || [];
      pagosToday = expenses.filter(e => e.date === todayStr);
    }

    const totalCobrosMonto = cobrosToday.reduce((sum, c) => sum + (c.nextCuota ? c.nextCuota.amount : c.installmentAmount), 0);
    const totalPagosMonto = pagosToday.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

    return {
      todayStr,
      cobrosToday,
      cobrosCount: cobrosToday.length,
      totalCobrosMonto,
      overdues,
      overdueCount: overdues.length,
      pagosToday,
      pagosCount: pagosToday.length,
      totalPagosMonto
    };
  },

  updateModalContent() {
    const statusContainer = document.getElementById('notif-status-box');
    const summaryContainer = document.getElementById('notif-summary-box');
    const summary = this.getTodaySummary();

    if (statusContainer) {
      const isNativeApk = !!(window.AndroidApp || window.AndroidBridge);
      statusContainer.innerHTML = `
        <div class="notif-actions-row" style="margin-top: 0;">
          <button class="btn btn-secondary btn-sm" id="btn-test-notification" onclick="NotificationsController.triggerTestNotification()" type="button">
            <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
            <span>Probar notificación</span>
          </button>
          ${isNativeApk ? `
            <button class="btn btn-secondary btn-sm" onclick="if(window.OTAManager){OTAManager.check(true).then(found=>{if(!found)Utils.showToast('Ya tienes la última versión','info');});}" type="button">
              <span id="ota-version-badge">Buscar actualización</span>
            </button>
          ` : ''}
        </div>
      `;
    }

    if (summaryContainer) {
      const hasAny = summary.overdueCount > 0 || summary.cobrosCount > 0 || summary.pagosCount > 0;
      let html = `
        <div class="notif-section-title">Hoy (${Utils.formatDate(summary.todayStr)})</div>
      `;

      if (!hasAny) {
        html += `
          <div class="notif-item-row">
            <div class="notif-item-left">
              <span class="notif-dot emerald"></span>
              <span>Todo al día · Sin cobros ni moras hoy</span>
            </div>
          </div>
        `;
      } else {
        if (summary.overdueCount > 0) {
          html += `
            <div class="notif-item-row overdue">
              <div class="notif-item-left">
                <span class="notif-dot rose"></span>
                <div>
                  <strong>${summary.overdueCount} en Mora</strong>
                  <small>${summary.overdues.map(o => o.clientName).slice(0, 3).join(', ')}</small>
                </div>
              </div>
              <button class="btn btn-danger-ghost btn-sm" onclick="App.closeModal('modal-notifications'); App.switchTab('loans'); LoansModule.switchSubTab('agenda');" type="button">Ver</button>
            </div>
          `;
        }

        if (summary.cobrosCount > 0) {
          html += `
            <div class="notif-item-row">
              <div class="notif-item-left">
                <span class="notif-dot aqua"></span>
                <div>
                  <strong>${summary.cobrosCount} Cobro(s) Hoy</strong>
                  <small>S/ ${summary.totalCobrosMonto.toFixed(2)}</small>
                </div>
              </div>
              <button class="btn btn-secondary btn-sm" onclick="App.closeModal('modal-notifications'); App.switchTab('loans'); LoansModule.switchSubTab('agenda');" type="button">Ver</button>
            </div>
          `;
        }

        if (summary.pagosCount > 0) {
          html += `
            <div class="notif-item-row">
              <div class="notif-item-left">
                <span class="notif-dot amber"></span>
                <div>
                  <strong>${summary.pagosCount} Gasto(s) Hoy</strong>
                  <small>S/ ${summary.totalPagosMonto.toFixed(2)}</small>
                </div>
              </div>
              <button class="btn btn-secondary btn-sm" onclick="App.closeModal('modal-notifications'); App.switchTab('expenses');" type="button">Ver</button>
            </div>
          `;
        }
      }

      summaryContainer.innerHTML = html;
    }
  },

  checkDailyAlerts(force = false) {
    if (!this.isGranted()) return;

    const summary = this.getTodaySummary();
    const todayStr = summary.todayStr;
    const lastNotif = localStorage.getItem('ari_last_notif_date');

    if (!force && lastNotif === todayStr) {
      this.updateUI();
      return;
    }

    let hasAlerts = false;

    // 1. Recordatorios específicos por cada deudor a cobrar hoy
    if (summary.cobrosCount > 0) {
      summary.cobrosToday.forEach((c, idx) => {
        const monto = c.nextCuota ? c.nextCuota.amount : c.installmentAmount;
        const cuotaText = c.nextCuota ? `Cuota #${c.nextCuota.installmentNumber}` : 'Cuota';
        setTimeout(() => {
          this.sendPushNotification({
            title: `🔔 Toca cobrar hoy: ${c.clientName}`,
            body: `Monto: S/ ${monto.toFixed(2)} (${cuotaText}). Préstamo: S/ ${c.principalAmount.toFixed(2)}.`,
            tag: `cobro-${c.id}-${todayStr}`,
            url: './index.html?tab=loans'
          });
        }, idx * 600);
      });
      hasAlerts = true;
    }

    // 2. Alertas específicas por cada deudor con cuota vencida (Mora)
    if (summary.overdueCount > 0) {
      summary.overdues.forEach((c, idx) => {
        const monto = c.nextCuota ? c.nextCuota.amount : c.installmentAmount;
        const cuotaText = c.nextCuota ? `Cuota #${c.nextCuota.installmentNumber}` : 'Cuota';
        const delay = (summary.cobrosCount * 600) + (idx * 600) + 800;
        setTimeout(() => {
          this.sendPushNotification({
            title: `⚠️ Deudor en Mora: ${c.clientName}`,
            body: `Tiene ${c.daysOverdue} días de atraso en ${cuotaText} por S/ ${monto.toFixed(2)}.`,
            tag: `mora-${c.id}-${todayStr}`,
            url: './index.html?tab=loans'
          });
        }, delay);
      });
      hasAlerts = true;
    }

    // 3. Resumen de gastos del día si los hay
    if (summary.pagosCount > 0) {
      const delay = (summary.cobrosCount * 600) + (summary.overdueCount * 600) + 1600;
      setTimeout(() => {
        this.sendPushNotification({
          title: `Gastos de Hoy (${summary.pagosCount})`,
          body: `Total registrado hoy: S/ ${summary.totalPagosMonto.toFixed(2)}`,
          tag: `pagos-${todayStr}`,
          url: './index.html?tab=expenses'
        });
      }, delay);
      hasAlerts = true;
    }

    if (hasAlerts) {
      localStorage.setItem('ari_last_notif_date', todayStr);
    }

    this.updateUI();
  },

  /**
   * Unified Push Notification sender for Android Native APK, ServiceWorker & Desktop PC
   */
  async sendPushNotification(options) {
    const title = options.title || 'Ari-Control';
    const body = options.body || '';
    const tag = options.tag || ('notif-' + Date.now());
    const icon = './icons/icon-192.png';
    const badge = './icons/icon-192.png';
    const url = options.url || './index.html?tab=loans';

    // 0. Android Native APK Bridge: Highest priority for native background & sound
    if (typeof window.AndroidApp !== 'undefined' && window.AndroidApp.showNotification) {
      try {
        window.AndroidApp.showNotification(title, body, tag);
        return true;
      } catch (apkErr) {
        console.warn('[Push APK] Fallback desde bridge:', apkErr);
      }
    }

    const notifOptions = {
      body,
      icon,
      badge,
      tag,
      renotify: true,
      vibrate: [200, 100, 200],
      data: { url }
    };

    // 1. Mobile & PWA Standard: Use ServiceWorkerRegistration.showNotification()
    if ('serviceWorker' in navigator) {
      try {
        let reg = await navigator.serviceWorker.getRegistration();
        if (!reg) {
          reg = await navigator.serviceWorker.register('./sw.js');
        }
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(title, notifOptions);
          return true;
        }
      } catch (swErr) {
        console.warn('[Push] Fallback a notificación directa:', swErr);
      }
    }

    // 2. Desktop Browser Fallback
    return this.fallbackStandardNotification(title, body, tag, icon, url);
  },

  // Alias for backwards compatibility
  sendWindowsNotification(options) {
    return this.sendPushNotification(options);
  },

  fallbackStandardNotification(title, body, tag, icon, url) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return false;
    try {
      const n = new Notification(title, {
        body,
        icon,
        tag
      });
      n.onclick = function(e) {
        e.preventDefault();
        window.focus();
        if (typeof App !== 'undefined' && App.switchTab) {
          if (url.includes('expenses')) App.switchTab('expenses');
          else App.switchTab('loans');
        }
        n.close();
      };
      return true;
    } catch (err) {
      console.warn('[Notificaciones] Error en notificación estándar:', err);
      return false;
    }
  },

  showInAppPreviewBanner(title, body) {
    let banner = document.getElementById('notif-preview-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'notif-preview-banner';
      banner.className = 'notif-preview-banner';
      banner.setAttribute('role', 'status');
      document.body.appendChild(banner);
    }
    banner.innerHTML = `
      <span class="notif-dot aqua" style="margin-top:5px;"></span>
      <div style="min-width:0; flex:1;">
        <strong>${Utils.escapeHTML ? Utils.escapeHTML(title) : title}</strong>
        <p>${Utils.escapeHTML ? Utils.escapeHTML(body) : body}</p>
      </div>
    `;
    banner.classList.add('show');
    clearTimeout(this._previewTimer);
    this._previewTimer = setTimeout(() => banner.classList.remove('show'), 3800);
  },

  async triggerTestNotification() {
    const title = 'Ari-Control · Prueba de notificación';
    const body = 'Recordatorio de ejemplo: Lizy tiene una cuota de S/ 80.00 programada hoy.';

    // Always show the frosted-glass visual preview banner
    this.showInAppPreviewBanner(title, body);

    if (this.isGranted()) {
      await this.sendPushNotification({
        title,
        body,
        tag: 'test-cobro-' + Date.now(),
        url: './index.html?tab=loans'
      });
      Utils.showToast('Notificación real enviada', 'success');
    } else {
      Utils.showToast('Vista previa mostrada (activa Push para recibirla en el sistema)', 'info');
    }
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => NotificationsController.init());
} else {
  NotificationsController.init();
}
