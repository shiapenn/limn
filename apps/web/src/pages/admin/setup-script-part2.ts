export const SETUP_SCRIPT_PART_2 = `              const qrBox = document.getElementById('setup-qr-code');
              if (qrBox) qrBox.innerHTML = data.qrCodeSvg || '';
              const keyEl = document.getElementById('setup-manual-key');
              if (keyEl) keyEl.textContent = data.totpSecretBase32 || '';
              const enrolBox = document.getElementById('totp-enrolment-container');
              if (enrolBox) enrolBox.classList.remove('lp-is-hidden');
            } else if (res.status === 409) {
              statusBox.className = 'lp-notice lp-notice-warn';
              statusBox.textContent = data.error || 'Account setup already completed.';
            } else if (res.status >= 500) {
              statusBox.className = 'lp-notice lp-notice-danger';
              statusBox.textContent = 'Server error during setup. Please retry.';
            } else {
              statusBox.className = 'lp-notice lp-notice-danger';
              statusBox.textContent = data.error || 'Could not complete setup. Please try again.';
            }
          } catch (err) {
            statusBox.className = 'lp-notice lp-notice-danger';
            statusBox.textContent = 'Network error during setup.';
          }
        });

        const confirmForm = document.getElementById('totp-confirm-form');
        if (confirmForm) {
          confirmForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            const codeInput = document.getElementById('confirm-totp-code');
            const code = codeInput ? codeInput.value.trim() : '';
            const confirmError = document.getElementById('totp-confirm-error');
            if (confirmError) confirmError.classList.add('lp-is-hidden');

            try {
              const res = await apiClient('/api/auth/totp/confirm', {
                method: 'POST',
                body: JSON.stringify({ code })
              });
              const data = await res.json();
              if (res.ok) {
                if (data.csrfToken && typeof window.setLpCsrfToken === 'function') {
                  window.setLpCsrfToken(data.csrfToken);
                }
                if (pendingOwnerName) {
                  try {
                    await apiClient('/api/settings', {
                      method: 'PATCH',
                      body: JSON.stringify({ ownerDisplayName: pendingOwnerName })
                    });
                  } catch (_) {}
                }
                const enrolBox = document.getElementById('totp-enrolment-container');
                if (enrolBox) enrolBox.classList.add('lp-is-hidden');
                // WP-18.14d V113: Single StatusLine inside Step 1 only; no blue banner, no hex TOTP secret.
                const step1Status = document.getElementById('setup-step1-status');
                if (step1Status) {
                  step1Status.setAttribute('data-tone', 'ok');
                  const txtEl = step1Status.querySelector('.lp-status-line-text');
                  if (txtEl) txtEl.textContent = 'Authenticator enrolled.';
                  else step1Status.textContent = 'Authenticator enrolled.';
                  step1Status.removeAttribute('hidden');
                  step1Status.classList.remove('lp-is-hidden');
                }
                if (statusBox) {
                  statusBox.classList.add('lp-is-hidden');
                  statusBox.textContent = '';
                }

                const credBox = document.getElementById('credentials-display-container');
                if (credBox) {
                  const keyEl = document.getElementById('credentials-totp-key');
                  if (keyEl) keyEl.textContent = (cachedSetupData && cachedSetupData.totpSecretBase32) || '';
                  const grid = document.getElementById('recovery-codes-grid');
                  if (grid && cachedSetupData && cachedSetupData.recoveryCodes) {
                    grid.innerHTML = cachedSetupData.recoveryCodes.map(function(c) {
                      return '<div class="lp-code-cell"><code>' + c + '</code></div>';
                    }).join('');
                  }
                  credBox.classList.remove('lp-is-hidden');
                }
              } else {
                if (confirmError) {
                  confirmError.textContent = data.message || data.error || 'Invalid TOTP code. Please check your authenticator app.';
                  confirmError.classList.remove('lp-is-hidden');
                }
              }
            } catch (err) {
              if (confirmError) {
                confirmError.textContent = 'Network error verifying TOTP code.';
                confirmError.classList.remove('lp-is-hidden');
              }
            }
          });
        }

        // Credentials screen interactive handlers (WP-13.3, UX-30)
        const savedGate = document.getElementById('setup-saved-credentials-gate');
        if (savedGate && continueBtn) {
          savedGate.addEventListener('change', function() {
            if (savedGate.checked) {
              continueBtn.disabled = false;
              continueBtn.removeAttribute('disabled');
            } else {
              continueBtn.disabled = true;
              continueBtn.setAttribute('disabled', 'disabled');
            }
          });
        }

        const downloadBtn = document.getElementById('btn-download-recovery-codes');
        if (downloadBtn) {
          downloadBtn.addEventListener('click', function() {
            const codes = (cachedSetupData && cachedSetupData.recoveryCodes) || [];
            const username = (cachedSetupData && cachedSetupData.username) || 'owner';
            const text = 'Living Portfolio Emergency Recovery Codes\\n' +
              'Account: ' + username + '\\n' +
              'Generated: ' + new Date().toISOString() + '\\n\\n' +
              'Each code can be used once if you lose access to your authenticator app:\\n\\n' +
              codes.map(function(c, i) { return (i + 1) + '. ' + c; }).join('\\n') + '\\n';
            const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'living-portfolio-recovery-codes.txt';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
          });
        }

        const copyCodesBtn = document.getElementById('btn-copy-recovery-codes');
        if (copyCodesBtn) {
          copyCodesBtn.addEventListener('click', function() {
            const codes = (cachedSetupData && cachedSetupData.recoveryCodes) || [];
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(codes.join('\\n'));
              copyCodesBtn.textContent = 'Copied!';
              setTimeout(function() { copyCodesBtn.textContent = 'Copy All'; }, 2000);
            }
          });
        }

        const copyKeyBtn = document.getElementById('btn-copy-totp-key');
        if (copyKeyBtn) {
          copyKeyBtn.addEventListener('click', function() {
            const key = (cachedSetupData && (cachedSetupData.totpSecretBase32 || cachedSetupData.totpSecret)) || '';
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(key);
              copyKeyBtn.textContent = 'Copied!';
              setTimeout(function() { copyKeyBtn.textContent = 'Copy Key'; }, 2000);
            }
          });
        }

        // Step 5: Test Drill button
        const testDrillBtn = document.getElementById('btn-setup-test-drill');
        const drillResult = document.getElementById('setup-drill-result');
        if (testDrillBtn && drillResult) {
          testDrillBtn.addEventListener('click', async function() {
            drillResult.classList.add('lp-is-hidden');
            const destFolder = (document.getElementById('setup-backup-dir') || {}).value || './data/backups';
            const ageKey = (document.getElementById('setup-age-key') || {}).value || '';

            try {
              const res = await apiClient('/api/settings/backups/run-drill', {
                method: 'POST',
                body: JSON.stringify({ destinationDir: destFolder.trim() || undefined, agePublicKey: ageKey.trim() || undefined })
              });
              const data = await res.json();
              if (res.status === 501) {
                drillResult.className = 'lp-notice lp-notice-warn';
                drillResult.textContent = data.message || 'Not available until a backup folder is set';
              } else if (res.ok && data.ok) {
                drillResult.className = 'lp-chip';
                drillResult.textContent = '✓ Backup created & restore verification drill succeeded!';
              } else {
                drillResult.className = 'lp-notice lp-notice-danger';
                drillResult.textContent = data.message || data.error || "The app can't write to that folder. Choose another folder or fix its permissions.";
              }
            } catch (err) {
              drillResult.className = 'lp-notice lp-notice-danger';
              drillResult.textContent = "The app can't write to that folder. Choose another folder or fix its permissions.";
            }
          });
        }

        // Step 3 (V93): Single-page progressive reveal with Choice model selector & real adapter test
        const providerRoot = document.getElementById('setup-provider-flow-root');
        const providerDetails = document.getElementById('setup-provider-details');
        const modelRoot = document.getElementById('setup-provider-model-root');
        const keyField = document.getElementById('setup-provider-key-field');
        const keyInput = document.getElementById('lp-provider-key');
        const keyError = document.getElementById('lp-provider-key-error');
        const testSaveBtn = document.getElementById('lp-provider-test-save');
        const providerStatus = document.getElementById('setup-provider-status');
        const providerWarning = document.getElementById('setup-provider-warning');

        if (providerRoot) {
          const catalog = {
            local: { label: 'Local only', requiresKey: false, models: [] },
            openai: { label: 'OpenAI Compatible', requiresKey: true, models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'] },
            anthropic: { label: 'Anthropic', requiresKey: true, models: ['claude-3-5-haiku-latest', 'claude-3-7-sonnet-latest'] },
            ollama: { label: 'Ollama', requiresKey: false, models: ['llama3.2', 'qwen2.5', 'mistral'] },
          };
          let pfProvider = '';
          let pfModel = '';
          let pfConnected = false;

          const escHtml = function(s) {
            return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
          };

          const mapAdapterError = function(reason, fallbackMessage) {
            const r = String(reason || '').toLowerCase();
            if (r === 'invalid_key' || r === 'unauthorized' || r === 'auth_failed') {
              return 'API key was rejected. Check the key and try again.';
            }
            if (r === 'missing_key') {
              return 'Enter an API key to test and save.';
            }
            if (r === 'rate_limited') {
              return 'Provider rate limit reached. Try again shortly.';
            }
            if (r === 'network_error' || r === 'unreachable' || r === 'timeout') {
              return 'Could not reach the provider. Check your connection and try again.';
            }
            return fallbackMessage || 'Could not verify the API key. Nothing was saved.';
          };

          const setKeyError = function(msg) {
            if (!keyError) return;
            if (msg) {
              keyError.textContent = msg;
              keyError.hidden = false;
              keyError.classList.remove('lp-is-hidden');
              if (keyInput) {
                keyInput.setAttribute('aria-invalid', 'true');
                keyInput.setAttribute('aria-describedby', 'lp-provider-key-error');
              }
            } else {
              keyError.textContent = '';
              keyError.hidden = true;
              keyError.classList.add('lp-is-hidden');
              if (keyInput) {
                keyInput.removeAttribute('aria-invalid');
                keyInput.removeAttribute('aria-describedby');
              }
            }
          };

          const setStatusLine = function(msg, tone) {
            if (!providerStatus) return;
            const resolvedTone = tone || 'info';
            const iconMap = {
              info: 'info',
              ok: 'check-circle',
              warn: 'alert-triangle',
              danger: 'alert-circle',
            };
            const iconName = iconMap[resolvedTone] || 'info';
            providerStatus.className = 'lp-status-line lp-status-line-' + resolvedTone;
            providerStatus.setAttribute('role', resolvedTone === 'danger' ? 'alert' : 'status');
            providerStatus.setAttribute('aria-live', resolvedTone === 'danger' ? 'assertive' : 'polite');
            if (msg) {
              providerStatus.removeAttribute('data-empty');
              providerStatus.hidden = false;
              providerStatus.innerHTML =
                '<svg class="lp-icon lp-icon-16 lp-status-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><use href="#lp-icon-' + iconName + '"></use></svg>' +
                '<span class="lp-status-line-body"><span data-purpose="feedback" class="lp-status-line-text">' + escHtml(msg) + '</span></span>';
            } else {
              providerStatus.setAttribute('data-empty', 'true');
              providerStatus.hidden = true;
              providerStatus.innerHTML = '<span class="lp-status-line-body"><span data-purpose="feedback" class="lp-status-line-text"></span></span>';
            }
          };

          const updateWarning = function() {
            if (!providerWarning) return;
            const show = Boolean(pfProvider && pfProvider !== 'local' && !pfConnected);
            providerWarning.hidden = !show;
            providerWarning.classList.toggle('lp-is-hidden', !show);
          };

          const renderModelChoices = function(models) {
            if (!modelRoot) return;
            if (!models || models.length === 0) {
              modelRoot.innerHTML = '';
              return;
            }
            pfModel = models[0];
            modelRoot.innerHTML =
              '<fieldset id="setup-provider-model-choice" data-c="Choice" data-rel="choice" class="lp-choice-group lp-choice-variant-card lp-choice-mode-single" role="radiogroup" aria-label="Model">' +
              '<legend class="lp-choice-legend">Model</legend>' +
              '<div class="lp-choice-list">' +
              models.map(function(m, idx) {
                const cid = 'provider-model-opt-' + idx;
                return '<label class="lp-choice lp-choice-card" for="' + cid + '">' +
                  '<input id="' + cid + '" class="lp-choice-input" type="radio" name="provider-model" value="' + escHtml(m) + '"' + (idx === 0 ? ' checked' : '') + ' />' +
                  '<span class="lp-choice-card-body"><span class="lp-choice-card-title-row"><span class="lp-choice-card-title" title="' + escHtml(m) + '">' + escHtml(m) + '</span><span class="lp-choice-radio-dot" aria-hidden="true"></span></span></span>' +
                  '</label>';
              }).join('') +
              '</div></fieldset>';
          };

          providerRoot.addEventListener('change', function(e) {
            const target = e.target;
            if (!(target instanceof HTMLInputElement)) return;
            if (target.name === 'provider-model') {
              pfModel = target.value || pfModel;
              return;
            }
            if (target.name !== 'provider') return;
            pfProvider = target.value || '';
            pfConnected = false;
            setKeyError('');
            setStatusLine('', 'info');
            const meta = catalog[pfProvider];
            if (!meta || pfProvider === 'local') {
              if (providerDetails) {
                providerDetails.hidden = true;
                providerDetails.classList.add('lp-is-hidden');
              }
              if (modelRoot) modelRoot.innerHTML = '';
              updateWarning();
              return;
            }
            renderModelChoices(meta.models);
            if (keyField) {
              keyField.hidden = !meta.requiresKey;
              keyField.classList.toggle('lp-is-hidden', !meta.requiresKey);
            }
            if (providerDetails) {
              providerDetails.hidden = false;
              providerDetails.classList.remove('lp-is-hidden');
            }
            updateWarning();
          });

          if (testSaveBtn) {
            testSaveBtn.addEventListener('click', async function() {
              const checkedModel = providerRoot.querySelector('input[name="provider-model"]:checked');
              if (checkedModel && checkedModel.value) pfModel = checkedModel.value;
              const meta = catalog[pfProvider] || catalog.local;
              const apiKey = keyInput ? keyInput.value.trim() : '';
              setKeyError('');
              if (meta.requiresKey && !apiKey) {
                setKeyError('Enter an API key to test and save.');
                pfConnected = false;
                updateWarning();
                return;
              }
              testSaveBtn.setAttribute('aria-busy', 'true');
              try {
                const res = await apiClient('/api/settings', {
                  method: 'PUT',
                  body: JSON.stringify({ provider: pfProvider, model: pfModel || undefined, apiKey: apiKey || undefined })
                });
                const data = await res.json().catch(function() { return {}; });
                if (res.ok && data.ok) {
                  pfConnected = true;
                  setKeyError('');
                  setStatusLine('Connected', 'ok');
                  const stEl = document.getElementById('status-' + pfProvider);
                  if (stEl) stEl.textContent = 'Connected';
                  updateWarning();
                } else {
                  pfConnected = false;
                  setStatusLine('', 'info');
                  setKeyError(mapAdapterError(data.reason, data.message || data.error));
                  updateWarning();
                }
              } catch (_) {
                pfConnected = false;
                setStatusLine('', 'info');
                setKeyError('Could not reach the provider. Check your connection and try again.');
                updateWarning();
              } finally {
                testSaveBtn.removeAttribute('aria-busy');
              }
            });
          }
        }
      })();
    </script>`;
