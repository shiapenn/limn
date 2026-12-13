import { ADMIN_API_CLIENT_SCRIPT } from '../../lib/admin-api-client.js';

export const SETUP_SCRIPT_PART_1 = `
    <script>
      (function() {
        const form = document.getElementById('admin-setup-form');
        const statusBox = document.getElementById('setup-status');
        const chip = document.getElementById('wizard-step-chip');
        const progressFill = document.getElementById('wizard-progress-fill');
        const completedActions = document.getElementById('account-completed-actions');

        ${ADMIN_API_CLIENT_SCRIPT}

        const urlStepParam = parseInt(new URLSearchParams(window.location.search).get('step') || '', 10);
        const hasExplicitStep = !isNaN(urlStepParam) && urlStepParam >= 1 && urlStepParam <= 6;
        let currentActiveStep = hasExplicitStep ? urlStepParam : 1;

        async function saveStep(stepNum) {
          try {
            if (stepNum === 2) {
              const presetEl = document.querySelector('input[name="hosting-preset"]:checked');
              const preset = presetEl ? presetEl.value : 'hobbyist-docker';
              const publicAddress = (document.getElementById('setup-origin-url') || {}).value || '';
              await apiClient('/api/settings/hosting', {
                method: 'PATCH',
                body: JSON.stringify({ preset: preset, publicAddress: publicAddress })
              });
            } else if (stepNum === 3) {
              const provEl = document.querySelector('input[name="provider"]:checked');
              const statusEl = document.getElementById('setup-provider-status');
              if (!provEl && statusEl) {
                statusEl.textContent = 'Not set';
                statusEl.hidden = false;
              }
            } else if (stepNum === 4) {
              const channel = (document.getElementById('setup-notification-channel') || {}).value || 'ntfy';
              const target = (document.getElementById('setup-notification-target') || {}).value || '';
              await apiClient('/api/settings/notifications', {
                method: 'PATCH',
                body: JSON.stringify({ channel: channel, target: target })
              });
            } else if (stepNum === 5) {
              const dirEl = document.getElementById('setup-backup-dir');
              const destination = (dirEl && dirEl.value && dirEl.value.trim()) || './data/backups';
              const agePublicKey = (document.getElementById('setup-age-key') || {}).value || '';
              await apiClient('/api/settings/backups', {
                method: 'PATCH',
                body: JSON.stringify({ destination: destination, agePublicKey: agePublicKey })
              });
            } else if (stepNum === 6) {
              const themeEl = document.querySelector('input[name="theme-preset"]:checked');
              const preset = themeEl ? themeEl.value : 'Not set';
              await apiClient('/api/settings/theme', {
                method: 'PATCH',
                body: JSON.stringify({ preset: preset })
              });
            }
          } catch (_) {}
        }

        async function restoreSettings() {
          try {
            const sessRes = await apiClient('/api/auth/session');
            if (sessRes.ok) {
              const sessData = await sessRes.json();
              if (sessData.authenticated) {
                if (!hasExplicitStep) {
                  const f = document.getElementById('admin-setup-form');
                  if (f) f.classList.add('lp-is-hidden');
                  const s = document.getElementById('setup-status');
                  if (s) s.classList.add('lp-is-hidden');
                  if (currentActiveStep === 1) {
                    goToStep(2);
                  }
                }
              }
            }

            const res = await apiClient('/api/settings');
            if (!res.ok) return;
            const data = await res.json();
            const ownerVal = data.ownerDisplayName || (data.site && data.site.ownerDisplayName) || '';
            if (ownerVal) {
              const ownerInput = document.getElementById('setup-owner-name');
              if (ownerInput) ownerInput.value = ownerVal;
            }
            if (data.hosting) {
              const preset = data.hosting.preset || data.preset;
              if (preset) {
                const r = document.querySelector('input[name="hosting-preset"][value="' + preset + '"]');
                if (r) r.checked = true;
              }
              if (data.hosting.publicAddress) {
                const urlInput = document.getElementById('setup-origin-url');
                if (urlInput) urlInput.value = data.hosting.publicAddress;
              }
            }
            if (data.notifications) {
              if (data.notifications.channel) {
                const chanSelect = document.getElementById('setup-notification-channel');
                if (chanSelect) chanSelect.value = data.notifications.channel;
              }
              const targetVal = data.notifications.target || data.notifications.topic;
              if (targetVal) {
                const targetInput = document.getElementById('setup-notification-target');
                if (targetInput) targetInput.value = targetVal;
              }
            }
            if (data.backups) {
              if (data.backups.destination) {
                const dirInput = document.getElementById('setup-backup-dir');
                if (dirInput) dirInput.value = data.backups.destination;
              }
              if (data.backups.agePublicKey) {
                const ageInput = document.getElementById('setup-age-key');
                if (ageInput) ageInput.value = data.backups.agePublicKey;
              }
            }
            if (data.themePreset && data.themePreset !== 'Not set') {
              const tr = document.querySelector('input[name="theme-preset"][value="' + data.themePreset + '"]');
              if (tr) {
                tr.checked = true;
              }
              const previewEl = document.getElementById('setup-theme-preview');
              if (previewEl) previewEl.setAttribute('data-theme-preview', data.themePreset);
            }
          } catch (_) {}
        }

        function clearStepScopedFeedback() {
          if (statusBox) {
            statusBox.classList.add('lp-is-hidden');
            statusBox.textContent = '';
          }
          document.querySelectorAll('.wizard-step .lp-status-line, .wizard-step .lp-notice').forEach(function(el) {
            if (el.id === 'setup-step1-status' || el.id === 'setup-provider-status' || el.id === 'totp-confirm-error') {
              el.classList.add('lp-is-hidden');
              el.setAttribute('hidden', '');
              const msgEl = el.querySelector('.lp-status-line-text');
              if (msgEl) msgEl.textContent = '';
            }
          });
        }

        function goToStep(stepNum, opts) {
          const prevStep = currentActiveStep;
          currentActiveStep = stepNum;
          if (prevStep !== stepNum) {
            clearStepScopedFeedback();
          }
          for (let i = 1; i <= 6; i++) {
            const stepEl = document.getElementById('wizard-step-' + i);
            const lblEl = document.getElementById('step-lbl-' + i);
            if (stepEl) {
              stepEl.classList.toggle('lp-is-hidden', i !== stepNum);
            }
            if (lblEl) {
              lblEl.classList.toggle('is-active', i === stepNum);
              lblEl.classList.toggle('is-done', i < stepNum);
            }
          }
          const wizardHeader = document.querySelector('.lp-wizard-header');
          const activeHeader = document.querySelector('#wizard-step-' + stepNum + ' .lp-page-header');
          if (wizardHeader && activeHeader) {
            const titleEl = activeHeader.querySelector('[data-rel="title"]');
            if (titleEl) activeHeader.insertBefore(wizardHeader, titleEl);
          }
          if (progressFill) {
            progressFill.setAttribute('data-step', String(stepNum));
          }
          if (chip) {
            const stepNames = { 1: 'Account', 2: 'Hosting', 3: 'Providers', 4: 'Notifications', 5: 'Backups', 6: 'Theme' };
            chip.textContent = 'Step ' + stepNum + ' of 6 · ' + (stepNames[stepNum] || 'Setup');
          }
          if (!(opts && opts.skipHistory) && window.history && typeof window.history.pushState === 'function') {
            const nextUrl = '/admin/setup?step=' + stepNum;
            if (window.location.pathname + window.location.search !== nextUrl) {
              window.history.pushState({ step: stepNum }, '', nextUrl);
            }
          }
        }

        window.addEventListener('popstate', function(ev) {
          const st = (ev.state && ev.state.step) || parseInt(new URLSearchParams(window.location.search).get('step') || '1', 10);
          if (!isNaN(st) && st >= 1 && st <= 6) {
            goToStep(st, { skipHistory: true });
          }
        });

        window.addEventListener('pageshow', async function(ev) {
          if (!ev.persisted) return;
          try {
            const res = await apiClient('/api/settings');
            if (res.ok) {
              const data = await res.json();
              if (data && data.runtime && data.runtime.setupWizardCompleted) {
                window.location.replace('/admin/today');
              }
            }
          } catch (_) {}
        });

        document.querySelectorAll('.btn-nav-step').forEach(function(btn) {
          btn.addEventListener('click', async function(e) {
            if (e && typeof e.preventDefault === 'function') e.preventDefault();
            const target = parseInt(btn.getAttribute('data-target') || '1', 10);
            if (target > currentActiveStep) {
              await saveStep(currentActiveStep);
            }
            goToStep(target);
          });
        });

        document.querySelectorAll('input[name="theme-preset"]').forEach(function(radio) {
          radio.addEventListener('change', function() {
            const previewEl = document.getElementById('setup-theme-preview');
            if (previewEl && radio.value) {
              previewEl.setAttribute('data-theme-preview', radio.value);
            }
            saveStep(6);
          });
        });

        const finishLoginBtn = document.getElementById('btn-setup-finish-login');
        if (finishLoginBtn) {
          finishLoginBtn.addEventListener('click', async function(e) {
            if (e && typeof e.preventDefault === 'function') e.preventDefault();
            await saveStep(6);
            try {
              await apiClient('/api/settings', {
                method: 'PATCH',
                body: JSON.stringify({ setupWizardCompleted: true })
              });
            } catch (_) {}
            try {
              await apiClient('/api/publish/now', { method: 'POST' });
            } catch (_) {}
            window.location.replace('/admin/today');
          });
        }

        goToStep(hasExplicitStep ? urlStepParam : 1, { skipHistory: true });
        if (window.history && typeof window.history.replaceState === 'function') {
          window.history.replaceState({ step: currentActiveStep }, '', '/admin/setup?step=' + currentActiveStep);
        }
        restoreSettings();

        const continueBtn = document.getElementById('btn-continue-step2');
        if (continueBtn) {
          continueBtn.addEventListener('click', function() {
            goToStep(2);
          });
        }

        let cachedSetupData = null;
        let pendingOwnerName = '';

        form.addEventListener('submit', async function(e) {
          e.preventDefault();
          statusBox.classList.add('lp-is-hidden');
          const ownerEl = document.getElementById('setup-owner-name');
          pendingOwnerName = ownerEl ? ownerEl.value.trim() : '';
          const username = document.getElementById('setup-username').value;
          const password = document.getElementById('setup-password').value;
          const totpSecret = document.getElementById('setup-totp-secret').value || undefined;

          try {
            const res = await apiClient('/api/auth/setup', {
              method: 'POST',
              body: JSON.stringify({ username, password, totpSecret })
            });
            const data = await res.json();
            if (res.ok) {
              cachedSetupData = data;
              form.classList.add('lp-is-hidden');`;
