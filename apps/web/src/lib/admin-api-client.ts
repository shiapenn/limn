import { DEFAULT_STRATA_THEME } from "@limn/core";

export const ADMIN_API_CLIENT_SCRIPT = `
        async function apiClient(url, options) {
          var _fetch = window.fetch;
          var hydrateCsrf = async function() {
            try {
              var sessRes = await _fetch('/api/auth/session', { credentials: 'same-origin' });
              if (sessRes && sessRes.ok) {
                var sessData = await sessRes.json().catch(function() { return {}; });
                if (sessData && sessData.csrfToken) {
                  sessionStorage.setItem('lp_csrf_token', sessData.csrfToken);
                  return sessData.csrfToken;
                }
              }
            } catch (_) {}
            return sessionStorage.getItem('lp_csrf_token') || '';
          };
          var opts = options || {};
          var method = String(opts.method || 'GET').toUpperCase();
          var isMutating = method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
          var csrf = sessionStorage.getItem('lp_csrf_token') || '';
          if (isMutating && !csrf) {
            csrf = await hydrateCsrf();
          }
          var buildInit = function(token) {
            var headers = Object.assign({
              'Content-Type': 'application/json',
              'X-CSRF-Token': token || ''
            }, opts.headers || {});
            return Object.assign({ credentials: 'same-origin' }, opts, { headers: headers });
          };
          var res = await _fetch(url, buildInit(csrf));
          if (isMutating && res && res.status === 403) {
            var isCsrfError = false;
            try {
              var cloneData = await res.clone().json();
              isCsrfError = Boolean(
                cloneData && (
                  cloneData.code === 'CSRF_INVALID' ||
                  String(cloneData.error || '').toLowerCase().indexOf('csrf') !== -1
                )
              );
            } catch (_) {}
            if (isCsrfError) {
              var freshCsrf = await hydrateCsrf();
              if (freshCsrf) {
                res = await _fetch(url, buildInit(freshCsrf));
              }
            }
          }
          return res;
        }
        window.apiClient = apiClient;
        window.setLpCsrfToken = function(token) {
          try { if (token) sessionStorage.setItem('lp_csrf_token', token); } catch (_) {}
        };
        window.clearLpCsrfToken = function() {
          try { sessionStorage.removeItem('lp_csrf_token'); } catch (_) {}
        };
        window.formatAdminApiError = function(status, message, code) {
          if (!status) {
            return 'Network error connecting to server.';
          }
          if (status === 401) {
            return 'Your session has expired. <a href="/admin/login">Sign in again</a>.';
          }
          if (status === 403) {
            var isCsrf = code === 'CSRF_INVALID' || !message || String(message || '').toLowerCase().indexOf('csrf') !== -1;
            if (isCsrf) {
              return 'Security check failed (CSRF token invalid or missing). Reload and sign in again.';
            }
            return "You don't have permission to perform this action. Sign in as the site owner.";
          }
          if (status >= 500) {
            return 'Server error. Please try again.';
          }
          return message || 'Request failed. Please try again.';
        };
`;

export const CSRF_CLEAR_SCRIPT = "sessionStorage.removeItem('lp_csrf_token');";

export interface AdminSettingsState {
  automatedAnsweringEnabled?: boolean;
  calibrationFrozen?: boolean;
  simulatedDegradationMode?: 'normal' | 'extractive' | 'disabled';
  tier1_floor?: number;
  tier2_floor?: number;
  facet_known_threshold?: number;
  theme?: typeof DEFAULT_STRATA_THEME;
  calibration?: {
    suggestion_thresholds?: boolean;
    routing_calibration?: boolean;
    topology_audit?: boolean;
    scoped_constraint_mining?: boolean;
  };
}
