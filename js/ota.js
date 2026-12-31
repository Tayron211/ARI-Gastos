/**
 * ARI-CONTROL — SAFE OTA (Over-The-Air) UPDATE MANAGER
 * - Native Android APK: shows a centered frosted-glass Update Modal with version + changelog
 * - Web/PWA: shows a quiet top-center OTA banner
 * - STRICT GUARANTEE: NEVER modifies, clears, or overwrites localStorage,
 *   finanflow_expenses_v1, finanflow_loans_v1, ari-user-data-vault-v1, or /api/sync.
 */

const OTAManager = {
  manifestUrl: './ota-manifest.json',
  storageKey: 'ari_ota_build_id',
  pollIntervalMs: 60 * 1000,
  intervalId: null,
  isChecking: false,
  pendingManifest: null,
  bannerEl: null,
  modalEl: null,

  isNativeApk() {
    return !!(window.AndroidApp || window.AndroidBridge);
  },

  init() {
    this.createBanner();
    this.createApkModal();

    setTimeout(() => this.check(false), 3400);

    if (!this.intervalId) {
      this.intervalId = setInterval(() => {
        if (!document.hidden && navigator.onLine) {
          this.check(false);
        }
      }, this.pollIntervalMs);
    }

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && navigator.onLine) {
        this.check(false);
      }
    });

    window.addEventListener('online', () => this.check(false));
  },

  createBanner() {
    if (document.getElementById('ota-update-banner')) {
      this.bannerEl = document.getElementById('ota-update-banner');
      return;
    }
    const el = document.createElement('div');
    el.id = 'ota-update-banner';
    el.className = 'ota-update-banner';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML = `
      <div class="ota-banner-dot"></div>
      <div class="ota-banner-text">
        <strong>Actualización OTA disponible</strong>
        <span id="ota-banner-sub">Tus datos y sincronización siguen intactos</span>
      </div>
      <button type="button" class="ota-banner-btn" id="ota-apply-btn">Actualizar</button>
      <button type="button" class="ota-banner-close" id="ota-dismiss-btn" aria-label="Más tarde">✕</button>
    `;
    document.body.appendChild(el);
    this.bannerEl = el;

    el.querySelector('#ota-apply-btn').addEventListener('click', () => this.applyUpdate());
    el.querySelector('#ota-dismiss-btn').addEventListener('click', () => this.hideBanner());
  },

  createApkModal() {
    if (document.getElementById('modal-ota-update')) {
      this.modalEl = document.getElementById('modal-ota-update');
      return;
    }
    const backdrop = document.createElement('div');
    backdrop.id = 'modal-ota-update';
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-dialog ota-modal-dialog" style="max-width: 420px;">
        <div class="modal-header">
          <div style="display:flex; align-items:center; gap:10px;">
            <img src="./icons/logo-a-mark.svg?v=3.2.5" alt="Ari-Control" style="width:28px; height:23px; object-fit:contain;">
            <div>
              <h3 style="margin:0; font-size:0.98rem;">Nueva actualización OTA</h3>
              <span id="ota-modal-version" class="ota-version-pill">v3.6.0-mesa</span>
            </div>
          </div>
          <button class="modal-close-btn" id="ota-modal-close" type="button" aria-label="Cerrar">
            <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <div class="modal-body" style="padding: 16px 18px;">
          <div class="ota-changelog-label">Novedades recientes</div>
          <ul class="ota-changelog-list" id="ota-modal-changelog"></ul>
          <div class="ota-safe-note">
            <span class="ota-banner-dot"></span>
            <span>Actualización en vivo sin reinstalar APK · Tus datos y sincronización siguen intactos</span>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary btn-sm" id="ota-modal-later">Más tarde</button>
          <button type="button" class="btn btn-aqua-glow btn-sm" id="ota-modal-apply">Actualizar ahora</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    this.modalEl = backdrop;

    const close = () => backdrop.classList.remove('open');
    backdrop.querySelector('#ota-modal-close').addEventListener('click', close);
    backdrop.querySelector('#ota-modal-later').addEventListener('click', close);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
    backdrop.querySelector('#ota-modal-apply').addEventListener('click', () => this.applyUpdate());
  },

  isModalOpen() {
    return !!document.querySelector('.modal-backdrop.open, .modal-backdrop.show');
  },

  async check(forcePrompt = false) {
    if (this.isChecking || !navigator.onLine) return false;
    this.isChecking = true;

    try {
      const res = await fetch(`${this.manifestUrl}?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' }
      });
      if (!res.ok) return false;

      const manifest = await res.json();
      if (!manifest || !manifest.buildId) return false;

      const currentBuild = localStorage.getItem(this.storageKey);

      if (!currentBuild) {
        localStorage.setItem(this.storageKey, manifest.buildId);
        return false;
      }

      if (manifest.buildId !== currentBuild) {
        this.pendingManifest = manifest;

        if (this.isNativeApk()) {
          if (!this.isModalOpen() || forcePrompt) {
            this.showApkModal(manifest);
          }
        } else {
          this.showBanner(manifest);
        }
        return true;
      }
      return false;
    } catch (err) {
      return false;
    } finally {
      this.isChecking = false;
    }
  },

  showApkModal(manifest) {
    if (!this.modalEl) this.createApkModal();
    const verEl = this.modalEl.querySelector('#ota-modal-version');
    const listEl = this.modalEl.querySelector('#ota-modal-changelog');
    if (verEl) {
      verEl.textContent = `Versión ${manifest.versionName || manifest.buildId}`;
    }
    if (listEl) {
      const items = Array.isArray(manifest.changelog) && manifest.changelog.length
        ? manifest.changelog
        : [manifest.notes || 'Mejoras de rendimiento, interfaz y estabilidad'];
      listEl.innerHTML = items.map(item => `<li>${item}</li>`).join('');
    }
    this.modalEl.classList.add('open');
  },

  showBanner(manifest) {
    if (!this.bannerEl) this.createBanner();
    const sub = this.bannerEl.querySelector('#ota-banner-sub');
    if (sub) {
      sub.textContent = manifest.versionName
        ? `Versión ${manifest.versionName} lista · Datos intactos`
        : 'Nueva versión lista · Datos intactos';
    }
    this.bannerEl.classList.add('show');
  },

  hideBanner() {
    if (this.bannerEl) this.bannerEl.classList.remove('show');
  },

  async applyUpdate() {
    const manifest = this.pendingManifest;
    const modalBtn = this.modalEl ? this.modalEl.querySelector('#ota-modal-apply') : null;
    const bannerBtn = this.bannerEl ? this.bannerEl.querySelector('#ota-apply-btn') : null;
    [modalBtn, bannerBtn].forEach(b => {
      if (b) {
        b.disabled = true;
        b.textContent = 'Actualizando…';
      }
    });

    try {
      // 1. Delete ONLY UI asset caches — NEVER touch user data vault cache or localStorage!
      if ('caches' in window) {
        const names = await caches.keys();
        await Promise.all(
          names.map((name) => {
            if (name !== 'ari-user-data-vault-v1' && name.startsWith('ari-control-')) {
              return caches.delete(name);
            }
            return Promise.resolve();
          })
        );
      }

      // 2. Ask Service Worker to activate new version
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update().catch(() => {});
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        }
      }

      // 3. On native Android APK, clear HTTP cache only (never DOMStorage/localStorage)
      if (window.AndroidApp && typeof window.AndroidApp.clearHttpCacheOnly === 'function') {
        try {
          window.AndroidApp.clearHttpCacheOnly();
        } catch (e) {}
      }

      if (manifest && manifest.buildId) {
        localStorage.setItem(this.storageKey, manifest.buildId);
      }
    } finally {
      const url = new URL(window.location.href);
      url.searchParams.set('ota', String(Date.now()));
      window.location.replace(url.toString());
    }
  }
};

window.OTAManager = OTAManager;
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => OTAManager.init());
} else {
  OTAManager.init();
}
