import { z } from '@limn/core';
import { renderActionBar, renderField, renderFormSection } from '../../primitives/index.js';
import { renderStatusLine } from '../../components/index.js';
import type { SettingsModuleManifest } from '../registry.js';

export const NotificationsConfigSchema = z.object({
  topicUrl: z.string().default(''),
});

export type NotificationsConfig = z.infer<typeof NotificationsConfigSchema>;

export const notificationsModule: SettingsModuleManifest<NotificationsConfig> = {
  id: 'notifications',
  title: 'Notifications',
  summary: 'Inbox escalation and health alerts',
  icon: 'bell',
  order: 4,
  route: '/admin/settings/notifications',
  version: 1,
  defaults: {
    topicUrl: '',
  },
  schema: NotificationsConfigSchema,
  status: (cfg, ctx) => {
    const raw = ctx?.settings || {};
    const notifObj = (raw.notifications && typeof raw.notifications === 'object' ? raw.notifications : {}) as Record<string, unknown>;
    const url = String(raw.notify_topic || raw.notificationTarget || notifObj.target || notifObj.topic || cfg.topicUrl || '').trim();
    return url ? 'Configured' : 'Not set up';
  },
  render: (cfg, ctx) => {
    const raw = ctx.settings || {};
    const notifObj = (raw.notifications && typeof raw.notifications === 'object' ? raw.notifications : {}) as Record<string, unknown>;
    const topicUrl = String(raw.notify_topic || raw.notificationTarget || notifObj.target || notifObj.topic || cfg.topicUrl || '');

    return `
      <form id="settings-module-form" data-settings-module="notifications" class="lp-stack lp-gap-section">
        ${renderStatusLine({ id: 'settings-status-banner' })}

        ${renderFormSection({
          title: 'Alert destination',
          fieldsHtml: `
            ${renderField({
              kind: 'input',
              id: 'setting-notify-topic',
              name: 'topicUrl',
              label: 'Notification topic URL',
              inputType: 'text',
              value: topicUrl,
              placeholder: 'https://ntfy.sh/owner-alerts',
              help: 'Notified when a question needs your attention.',
            })}
            <div id="notify-test-result" class="lp-help-text"></div>
          `,
        })}
        ${renderActionBar({
          pageLevel: true,
          primary: { id: 'btn-save-settings-module', label: 'Save', variant: 'primary', type: 'button' },
          secondary: { id: 'btn-test-notification', label: 'Test alert', variant: 'secondary', type: 'button' },
        })}
      </form>
    `;
  },
};
