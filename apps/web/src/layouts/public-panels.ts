import {
  composePublicShellInteractionScript,
  ICON_ASK,
  ICON_CLOCK,
  ICON_CLOSE,
  ICON_MENU,
  ICON_RSS,
  renderCornerTogglesHtml,
  renderMenuSheetHtml,
} from './public-panel-shell.js';
import {
  PUBLIC_TIMELINE_PANEL_SCRIPT,
  renderTimeBannerHtml,
  renderTimeRailPanelHtml,
} from './public-timeline-panel.js';
import {
  extractEntryScopeSlug,
  PUBLIC_ASK_PANEL_SCRIPT,
  renderAskPanelHtml,
  splitFacetValues,
} from './public-ask-panel.js';

export {
  ICON_CLOCK,
  ICON_ASK,
  ICON_MENU,
  ICON_RSS,
  ICON_CLOSE,
  renderCornerTogglesHtml,
  renderMenuSheetHtml,
  renderTimeBannerHtml,
  renderTimeRailPanelHtml,
  extractEntryScopeSlug,
  splitFacetValues,
  renderAskPanelHtml,
};

export const PUBLIC_SHELL_INTERACTION_SCRIPT = composePublicShellInteractionScript({
  timelineScript: PUBLIC_TIMELINE_PANEL_SCRIPT,
  askScript: PUBLIC_ASK_PANEL_SCRIPT,
});
