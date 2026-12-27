import { ADMIN_API_CLIENT_SCRIPT } from '../../lib/admin-api-client.js';
import { CREDENTIAL_CLIENT_SCRIPT } from '../../components/credential.js';

export const ACCOUNT_SCRIPT = `
<script>
  (function() {
    ${ADMIN_API_CLIENT_SCRIPT}
    ${CREDENTIAL_CLIENT_SCRIPT}
    var emitToast = function(msg, tone) {
      if (typeof window.showToast === 'function' && msg) {
        window.showToast({ message: String(msg), tone: tone || 'neutral' });
      }
    };

    var credsSec = document.getElementById('account-credentials-section');
    var btnCreds = document.getElementById('btn-update-credentials');
    if (btnCreds) {
      btnCreds.addEventListener('click', async function() {
        var cur = document.getElementById('account-current-password');
        var user = document.getElementById('account-new-username');
        var pwd = document.getElementById('account-new-password');
        btnCreds.disabled = true;
        btnCreds.textContent = 'Saving…';
        if (credsSec) credsSec.setAttribute('aria-busy', 'true');
        try {
          var res = await apiClient('/api/auth/account', {
            method: 'PATCH',
            body: JSON.stringify({
              currentPassword: cur ? cur.value : '',
              newUsername: user && user.value.trim() ? user.value.trim() : undefined,
              newPassword: pwd && pwd.value ? pwd.value : undefined,
            }),
          });
          var data = await res.json().catch(function() { return {}; });
          if (res.ok) {
            if (cur) cur.value = '';
            if (pwd) pwd.value = '';
            emitToast('Credentials updated.', 'success');
          } else {
            emitToast(data.message || data.error || 'Could not update credentials.', 'danger');
          }
        } catch {
          emitToast('Network error updating credentials.', 'danger');
        } finally {
          btnCreds.disabled = false;
          btnCreds.textContent = 'Save credentials';
          if (credsSec) credsSec.removeAttribute('aria-busy');
        }
      });
    }

    var btnReenrol = document.getElementById('btn-reenrol-totp');
    var btnConfirmTotp = document.getElementById('btn-confirm-totp');
    var btnCancelTotp = document.getElementById('btn-cancel-totp');
    var totpStartActions = document.getElementById('account-totp-start-actions');
    var totpBox = document.getElementById('account-totp-reenrol-box');
    var totpQr = document.getElementById('account-totp-qr');
    var closeTotpEnrol = function() {
      if (totpBox) totpBox.classList.add('lp-is-hidden');
      if (totpStartActions) totpStartActions.classList.remove('lp-is-hidden');
      var codeEl = document.getElementById('account-totp-code');
      if (codeEl) codeEl.value = '';
    };
    if (btnReenrol) {
      btnReenrol.addEventListener('click', async function() {
        btnReenrol.disabled = true;
        try {
          var res = await apiClient('/api/auth/totp/reenrol', { method: 'POST', body: '{}' });
          var data = await res.json().catch(function() { return {}; });
          if (res.ok) {
            if (totpStartActions) totpStartActions.classList.add('lp-is-hidden');
            if (totpBox) totpBox.classList.remove('lp-is-hidden');
            if (totpQr && data.qrCodeSvg) totpQr.innerHTML = data.qrCodeSvg;
            if (data.totpSecretBase32) lpSetCredentialSingle('account-totp-manual-cred', data.totpSecretBase32, true);
            emitToast('Authenticator setup started. Scan the code and confirm below.', 'neutral');
          } else {
            emitToast(data.error || 'Could not start authenticator re-enrolment.', 'danger');
          }
        } catch {
          emitToast('Could not start authenticator re-enrolment.', 'danger');
        } finally {
          btnReenrol.disabled = false;
        }
      });
    }
    if (btnCancelTotp) {
      btnCancelTotp.addEventListener('click', function() {
        closeTotpEnrol();
      });
    }
    if (btnConfirmTotp) {
      btnConfirmTotp.addEventListener('click', async function() {
        var codeEl = document.getElementById('account-totp-code');
        var code = codeEl ? codeEl.value.trim() : '';
        if (!code) { emitToast('Enter the 6-digit code first.', 'danger'); return; }
        btnConfirmTotp.disabled = true;
        try {
          var res = await apiClient('/api/auth/totp/reenrol/confirm', {
            method: 'POST',
            body: JSON.stringify({ code: code }),
          });
          var data = await res.json().catch(function() { return {}; });
          if (res.ok) {
            closeTotpEnrol();
            emitToast('Authenticator updated.', 'success');
          } else {
            emitToast(data.message || data.error || 'Invalid 6-digit code.', 'danger');
          }
        } catch {
          emitToast('Could not confirm authenticator code.', 'danger');
        } finally {
          btnConfirmTotp.disabled = false;
        }
      });
    }

    var btnRegen = document.getElementById('btn-regen-recovery');
    if (btnRegen) {
      btnRegen.addEventListener('click', async function() {
        btnRegen.disabled = true;
        try {
          var res = await apiClient('/api/auth/recovery-codes/regenerate', { method: 'POST', body: '{}' });
          var data = await res.json().catch(function() { return {}; });
          if (res.ok && Array.isArray(data.recoveryCodes)) {
            lpSetCredentialList('account-recovery-output', data.recoveryCodes);
            var hint = document.getElementById('account-recovery-hint');
            if (hint) hint.classList.add('lp-is-hidden');
            emitToast('Recovery codes regenerated.', 'success');
          } else {
            emitToast(data.error || 'Could not regenerate recovery codes.', 'danger');
          }
        } catch {
          emitToast('Could not regenerate recovery codes.', 'danger');
        } finally {
          btnRegen.disabled = false;
        }
      });
    }

    var tokensContainer = document.getElementById('account-tokens-container');
    var loadTokens = async function() {
      if (!tokensContainer) return;
      var res = await apiClient('/api/auth/tokens', { method: 'GET' });
      if (!res.ok) return;
      var data = await res.json().catch(function() { return { tokens: [] }; });
      var list = Array.isArray(data.tokens) ? data.tokens.filter(function(t) { return !t.revokedAt; }) : [];
      if (list.length === 0) {
        tokensContainer.innerHTML = '<div class="lp-empty-state"><p data-c="Text" data-variant="description" data-purpose="empty" class="lp-empty-body">No active API tokens.</p></div>';
        tokensContainer.classList.remove('lp-is-empty');
        return;
      }
      tokensContainer.classList.remove('lp-is-empty');
      var fmtTokenDate = function(iso) {
        if (!iso) return '';
        var d = new Date(iso);
        if (isNaN(d.getTime())) return '';
        var m = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()];
        return d.getDate() + ' ' + m + ' ' + d.getFullYear();
      };
      var items = list.map(function(t) {
        var titleHtml = '<div data-rel="title" data-purpose="title" class="lp-item-title"><span>' + (t.label || 'Token') + '</span></div>';
        var created = fmtTokenDate(t.createdAt || t.created_at);
        var lastUsed = fmtTokenDate(t.lastUsedAt || t.last_used_at);
        var metaParts = [];
        if (created) metaParts.push('<span class="lp-item-meta-field">Created ' + created + '</span>');
        if (lastUsed) metaParts.push('<span class="lp-item-meta-field">Last used ' + lastUsed + '</span>');
        var metaHtml = metaParts.length > 0 ? '<div data-purpose="meta" class="lp-item-meta">' + metaParts.join('') + '</div>' : '';
        var actionsHtml = '<div data-rel="actions" class="lp-item-actions"><div data-c="ActionBar" data-level="item" class="lp-action-bar lp-action-bar-item"><button type="button" data-c="Button" class="lp-btn lp-btn-text lp-btn-text-danger lp-btn-sm" data-destructive="true" data-consequence="irreversible" data-revoke-token="' + t.id + '" data-revoke-label="' + (t.label || 'Token') + '"><span>Revoke</span></button></div></div>';
        return '<div data-c="Item" data-rel="item" class="lp-item lp-item-has-actions" data-token-id="' + t.id + '"><div class="lp-item-content">' + titleHtml + metaHtml + '</div>' + actionsHtml + '</div>';
      }).join('');
      tokensContainer.innerHTML = items;
    };
    loadTokens();

    var revokeDlg = document.getElementById('account-revoke-token-dialog');
    var revokeLabelEl = document.getElementById('account-revoke-token-label');
    var revokeConfirmBtn = document.getElementById('btn-account-revoke-token-confirm');
    var revokeCancelBtn = document.getElementById('btn-account-revoke-token-cancel');
    var pendingRevokeId = null;
    var pendingRevokeTrigger = null;

    var closeRevokeDlg = function() {
      if (revokeDlg) revokeDlg.setAttribute('hidden', '');
      pendingRevokeId = null;
      if (pendingRevokeTrigger && typeof pendingRevokeTrigger.focus === 'function') pendingRevokeTrigger.focus();
    };
    if (revokeCancelBtn) revokeCancelBtn.addEventListener('click', closeRevokeDlg);
    document.querySelectorAll('#account-revoke-token-dialog [data-lp-dialog-close]').forEach(function(el) {
      el.addEventListener('click', closeRevokeDlg);
    });

    if (tokensContainer) {
      tokensContainer.addEventListener('click', function(e) {
        var btn = e.target && e.target.closest ? e.target.closest('button[data-revoke-token]') : null;
        if (!btn) return;
        pendingRevokeId = btn.getAttribute('data-revoke-token');
        pendingRevokeTrigger = btn;
        if (revokeLabelEl) revokeLabelEl.textContent = btn.getAttribute('data-revoke-label') || 'Selected token';
        if (revokeDlg) revokeDlg.removeAttribute('hidden');
      });
    }

    if (revokeConfirmBtn) {
      revokeConfirmBtn.addEventListener('click', async function() {
        if (!pendingRevokeId) return;
        revokeConfirmBtn.setAttribute('aria-busy', 'true');
        try {
          var res = await apiClient('/api/auth/tokens/' + encodeURIComponent(pendingRevokeId), { method: 'DELETE' });
          closeRevokeDlg();
          if (res.ok) {
            emitToast('Token revoked.', 'success');
            loadTokens();
          } else {
            emitToast('Could not revoke token.', 'danger');
          }
        } catch {
          closeRevokeDlg();
          emitToast('Could not revoke token.', 'danger');
        } finally {
          revokeConfirmBtn.removeAttribute('aria-busy');
        }
      });
    }

    var btnCreateToken = document.getElementById('btn-create-token');
    if (btnCreateToken) {
      btnCreateToken.addEventListener('click', async function() {
        var labelEl = document.getElementById('account-token-label');
        var label = labelEl && labelEl.value.trim() ? labelEl.value.trim() : 'owner-api-token';
        btnCreateToken.disabled = true;
        try {
          var res = await apiClient('/api/auth/tokens', {
            method: 'POST',
            body: JSON.stringify({ label: label }),
          });
          var data = await res.json().catch(function() { return {}; });
          if (res.ok && data.token) {
            lpSetCredentialSingle('account-token-created', data.token, false);
            if (labelEl) labelEl.value = '';
            loadTokens();
            emitToast('API token created.', 'success');
          } else {
            emitToast(data.error || 'Could not create token.', 'danger');
          }
        } catch {
          emitToast('Could not create token.', 'danger');
        } finally {
          btnCreateToken.disabled = false;
        }
      });
    }

    var btnRevokeOthers = document.getElementById('btn-revoke-other-sessions');
    var sessionsOut = document.getElementById('account-sessions-result');
    if (btnRevokeOthers) {
      btnRevokeOthers.addEventListener('click', async function() {
        btnRevokeOthers.disabled = true;
        try {
          var res = await apiClient('/api/auth/sessions/revoke-others', { method: 'POST', body: '{}' });
          var data = await res.json().catch(function() { return {}; });
          if (res.ok) {
            var count = Number(data.revokedCount || 0);
            if (sessionsOut) sessionsOut.textContent = count === 1 ? 'Signed out 1 other session.' : 'Signed out ' + count + ' other sessions.';
            emitToast('Other sessions signed out.', 'success');
          } else {
            emitToast('Could not sign out other sessions.', 'danger');
          }
        } catch {
          emitToast('Could not sign out other sessions.', 'danger');
        } finally {
          btnRevokeOthers.disabled = false;
        }
      });
    }
  })();
</script>`;
