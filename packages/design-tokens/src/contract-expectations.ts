/* AUTO-GENERATED FROM docs/design/contract/*.json — DO NOT EDIT BY HAND */
/* Regenerate with: node scripts/generate-design-contract.mjs */

export const CONTRACT_PROXIMITY_TIERS = {
  "S1": {
    "px": 4,
    "token": "--lp-space-proximity-1",
    "meaning": "Same unit (label->control, title->subtitle, title->excerpt)"
  },
  "S2": {
    "px": 8,
    "token": "--lp-space-proximity-2",
    "meaning": "Close pair (button->button, control->helper, consequence->ActionBar)"
  },
  "S3": {
    "px": 16,
    "token": "--lp-space-proximity-3",
    "meaning": "Sibling items (field->field, excerpt->actions, ActionBar->feedback, subsection->content)"
  },
  "S4": {
    "px": 32,
    "token": "--lp-space-proximity-4",
    "meaning": "Distinct groups (section header->content, fields->ActionBar, standalone trigger below list)"
  },
  "S5": {
    "px": 48,
    "token": "--lp-space-proximity-5",
    "meaning": "Major sections (section->section, page header->first section)"
  }
} as const;

export const CONTRACT_RELATIONS = {
  "label-to-control": {
    "tier": "S1",
    "px": 4,
    "token": "--lp-space-stack-label-to-control"
  },
  "section-heading-to-intro": {
    "tier": "S1",
    "px": 4,
    "token": "--lp-space-proximity-1"
  },
  "title-to-excerpt": {
    "tier": "S1",
    "px": 4,
    "token": "--lp-space-proximity-1"
  },
  "control-to-helper": {
    "tier": "S2",
    "px": 8,
    "token": "--lp-space-proximity-2"
  },
  "consequence-to-action-bar": {
    "tier": "S2",
    "px": 8,
    "token": "--lp-space-proximity-2"
  },
  "button-to-button": {
    "tier": "S2",
    "px": 8,
    "token": "--lp-space-inline-button-button"
  },
  "field-to-field": {
    "tier": "S3",
    "px": 16,
    "token": "--lp-space-stack-field-to-field"
  },
  "excerpt-to-actions": {
    "tier": "S3",
    "px": 16,
    "token": "--lp-space-proximity-3"
  },
  "action-bar-to-feedback": {
    "tier": "S3",
    "px": 16,
    "token": "--lp-space-stack-action-bar-to-feedback"
  },
  "header-to-content": {
    "tier": "S4",
    "px": 32,
    "token": "--lp-space-stack-header-to-content"
  },
  "sibling-to-action-group": {
    "tier": "S4",
    "px": 32,
    "token": "--lp-space-stack-sibling-to-action-group"
  },
  "section-to-section": {
    "tier": "S5",
    "px": 48,
    "token": "--lp-space-stack-section-to-section"
  }
} as const;

export const CONTRACT_TYPE_ROLES = {
  "page-title": {
    "sizeToken": "--lp-font-size-22",
    "lineHeightToken": "--lp-font-line-28",
    "weightToken": "--lp-font-weight-700",
    "familyToken": "--lp-font-family-ui"
  },
  "section-heading": {
    "sizeToken": "--lp-font-size-16",
    "lineHeightToken": "--lp-font-line-24",
    "weightToken": "--lp-font-weight-600",
    "familyToken": "--lp-font-family-ui"
  },
  "item-title": {
    "sizeToken": "--lp-font-size-14",
    "lineHeightToken": "--lp-font-line-20",
    "weightToken": "--lp-font-weight-600",
    "familyToken": "--lp-font-family-ui"
  },
  "body": {
    "sizeToken": "--lp-font-size-14",
    "lineHeightToken": "--lp-font-line-20",
    "weightToken": "--lp-font-weight-400",
    "familyToken": "--lp-font-family-ui"
  },
  "helper": {
    "sizeToken": "--lp-font-size-13",
    "lineHeightToken": "--lp-font-line-18",
    "weightToken": "--lp-font-weight-400",
    "familyToken": "--lp-font-family-ui"
  },
  "meta": {
    "sizeToken": "--lp-font-size-12",
    "lineHeightToken": "--lp-font-line-16",
    "weightToken": "--lp-font-weight-400",
    "familyToken": "--lp-font-family-ui"
  },
  "code": {
    "sizeToken": "--lp-font-size-13",
    "lineHeightToken": "--lp-font-line-20",
    "weightToken": "--lp-font-weight-400",
    "familyToken": "--lp-font-family-code"
  },
  "field-value": {
    "sizeToken": "--lp-font-size-16",
    "lineHeightToken": "--lp-font-line-24",
    "weightToken": "--lp-font-weight-400",
    "familyToken": "--lp-font-family-ui",
    "colorToken": "--lp-color-text-1"
  },
  "field-placeholder": {
    "sizeToken": "--lp-font-size-16",
    "lineHeightToken": "--lp-font-line-24",
    "weightToken": "--lp-font-weight-400",
    "familyToken": "--lp-font-family-ui",
    "colorToken": "--lp-color-text-3"
  },
  "footer-monument": {
    "sizeToken": "--pub-font-size-footer-monument",
    "lineHeightToken": "--pub-font-line-monument",
    "weightToken": "--pub-font-weight-600",
    "familyToken": "--pub-font-family-display",
    "colorToken": "--pub-color-text-primary"
  }
} as const;

export const CONTRACT_BUTTONS = {
  "$schema": "living-portfolio.design-contract.buttons.v1",
  "version": "1.0.0",
  "variants": {
    "primary": {
      "class": "lp-btn-primary",
      "maxPerContext": 1,
      "description": "Single primary commitment per screen or dialog"
    },
    "secondary": {
      "class": "lp-btn-secondary",
      "description": "Standard non-primary action with visible border"
    },
    "text": {
      "class": "lp-btn-text",
      "inkEdgeAligned": true,
      "outwardBleedToken": "--lp-space-inset-item-x",
      "minHeightToken": "--lp-size-btn-text-min-h",
      "coarseMinHeightToken": "--lp-size-target-min",
      "paddingInlineToken": "--lp-space-inset-item-x",
      "hoverFillToken": "--lp-color-fill-neutral-tint-2",
      "gapToken": "--lp-space-inline-button-button",
      "description": "Low-emphasis inline or row action; ink flush on contentLeft with 32px (44px coarse) hit box and tonal hover fill (V66)"
    },
    "text-danger": {
      "class": "lp-btn-text-danger",
      "inkEdgeAligned": true,
      "outwardBleedToken": "--lp-space-inset-item-x",
      "minHeightToken": "--lp-size-btn-text-min-h",
      "coarseMinHeightToken": "--lp-size-target-min",
      "paddingInlineToken": "--lp-space-inset-item-x",
      "hoverFillToken": "--lp-color-role-danger-surface",
      "gapToken": "--lp-space-inline-button-button",
      "requiresIrreversible": true,
      "description": "Destructive text action; requires data-consequence='irreversible' and confirmation dialog (V29, V66)"
    },
    "quiet": {
      "class": "lp-btn-quiet",
      "description": "Subtle chrome/menu trigger"
    },
    "icon": {
      "class": "lp-icon-btn",
      "requiresAriaLabel": true,
      "description": "Icon-only toolbar/chrome button with aria-label and tooltip"
    }
  },
  "consequenceRules": {
    "reversible": {
      "dataConsequence": "reversible",
      "requiresConfirmDialog": false,
      "allowedVariants": [
        "primary",
        "secondary",
        "text",
        "quiet",
        "icon"
      ],
      "feedback": "Inline StatusLine with Undo where applicable"
    },
    "irreversible": {
      "dataConsequence": "irreversible",
      "requiresConfirmDialog": true,
      "allowedTriggerVariants": [
        "text-danger"
      ],
      "confirmButtonVariant": "primary",
      "examples": [
        "Delete media file",
        "Remove unused files",
        "Delete entry",
        "Revoke API token",
        "Discard draft buffer"
      ]
    }
  }
} as const;

export const CONTRACT_COMPONENTS = {
  "$schema": "living-portfolio.design-contract.components.v1",
  "version": "1.0.0",
  "registryRef": "docs/design/components.json",
  "variantLedgerRef": "docs/design/variant-ledger.json",
  "allowedPurposes": [
    "title",
    "label",
    "value",
    "helper",
    "consequence",
    "status",
    "feedback",
    "empty",
    "meta",
    "intro"
  ],
  "components": {
    "Button": {
      "variants": [
        "primary",
        "secondary",
        "text",
        "text-danger",
        "quiet"
      ],
      "requiredAttrs": [
        "data-c"
      ]
    },
    "IconButton": {
      "variants": [
        "default"
      ],
      "requiredAttrs": [
        "data-c",
        "aria-label"
      ]
    },
    "ActionBar": {
      "variants": [
        "page",
        "dialog",
        "item"
      ],
      "requiredAttrs": [
        "data-c",
        "data-level"
      ]
    },
    "Field": {
      "variants": [
        "text",
        "textarea",
        "select",
        "file",
        "date"
      ],
      "requiredAttrs": [
        "data-c"
      ]
    },
    "Choice": {
      "variants": [
        "radio",
        "checkbox"
      ],
      "requiredAttrs": [
        "data-c"
      ]
    },
    "Item": {
      "variants": [
        "default",
        "review",
        "media"
      ],
      "requiredAttrs": [
        "data-c",
        "data-rel"
      ]
    },
    "List": {
      "variants": [
        "plain",
        "interactive",
        "definition"
      ],
      "requiredAttrs": [
        "data-c",
        "data-variant"
      ]
    },
    "Overlay": {
      "variants": [
        "dialog",
        "drawer",
        "menu"
      ],
      "requiredAttrs": [
        "data-c"
      ]
    },
    "StatusLabel": {
      "variants": [
        "neutral",
        "ok",
        "warn",
        "danger",
        "info",
        "action"
      ],
      "requiredAttrs": [
        "data-c",
        "data-purpose"
      ]
    },
    "StatusLine": {
      "variants": [
        "neutral",
        "ok",
        "danger"
      ],
      "requiredAttrs": [
        "data-c"
      ]
    },
    "toast": {
      "variants": [
        "neutral",
        "success",
        "danger"
      ],
      "requiredAttrs": [
        "data-c",
        "data-tone",
        "role"
      ]
    },
    "Notice": {
      "variants": [
        "info",
        "warn",
        "danger",
        "ok"
      ],
      "requiredAttrs": [
        "data-c"
      ]
    },
    "FormSection": {
      "variants": [
        "default"
      ],
      "requiredAttrs": [
        "data-c"
      ]
    },
    "BackLink": {
      "variants": [
        "default"
      ],
      "requiredAttrs": [
        "data-c"
      ]
    },
    "EmptyState": {
      "variants": [
        "default",
        "empty",
        "no-results"
      ],
      "requiredAttrs": [
        "data-c"
      ]
    },
    "Text": {
      "variants": [
        "body",
        "secondary",
        "caption",
        "quote",
        "code"
      ],
      "requiredAttrs": [
        "data-c"
      ]
    },
    "ThemeToggle": {
      "variants": [
        "default"
      ],
      "requiredAttrs": [
        "data-c",
        "aria-label",
        "aria-pressed"
      ]
    },
    "Panel": {
      "variants": [
        "timeline",
        "ask"
      ],
      "requiredAttrs": [
        "data-c",
        "data-panel"
      ]
    },
    "MenuSheet": {
      "variants": [
        "default"
      ],
      "requiredAttrs": [
        "data-c"
      ]
    },
    "ChatThread": {
      "variants": [
        "default",
        "empty"
      ],
      "requiredAttrs": [
        "data-c",
        "role"
      ]
    },
    "ChatMessage": {
      "variants": [
        "visitor",
        "system"
      ],
      "requiredAttrs": [
        "data-c",
        "data-role"
      ]
    },
    "Composer": {
      "variants": [
        "active",
        "disabled"
      ],
      "requiredAttrs": [
        "data-c"
      ]
    }
  }
} as const;

export const CONTRACT_FEEDBACK = {
  "field-validation": {
    "channel": "inline-field-helper",
    "placement": "Directly beneath the invalid control inside .lp-field",
    "aria": [
      "aria-invalid='true'",
      "aria-describedby"
    ],
    "forbidNotice": true
  },
  "file-upload-error": {
    "channel": "inline-field-helper",
    "placement": "File field helper slot (.lp-field-help.lp-field-help-error), replacing 'No file chosen'",
    "aria": [
      "aria-invalid='true'",
      "aria-describedby"
    ],
    "forbidNotice": true
  },
  "action-failure": {
    "channel": "notice-below-action-bar",
    "placement": "S3 below ActionBar",
    "aria": [
      "role='alert'"
    ]
  },
  "page-failure": {
    "channel": "page-top-notice",
    "placement": "Top of page content area (page-level failure only)",
    "aria": [
      "role='alert'"
    ]
  },
  "save-success": {
    "channel": "status-line",
    "placement": "S3 below ActionBar or editor status slot",
    "aria": [
      "role='status'",
      "aria-live='polite'"
    ]
  },
  "undoable-remove": {
    "channel": "toast",
    "placement": "Toast region (offset S4; bottom-right >=1024px, top-centre <1024px; max 3; de-duplicated) with inline Undo action",
    "aria": [
      "role='status'",
      "aria-live='polite'"
    ],
    "tones": [
      "neutral",
      "success"
    ],
    "autoDismissMs": 6000,
    "pauseOnHoverOrFocus": true
  },
  "toast-confirmation": {
    "channel": "toast",
    "placement": "Toast region (offset S4; width min(360px, 100vw - 2*S3); bottom-right >=1024px, top-centre <1024px)",
    "aria": [
      "role='status'",
      "aria-live='polite'"
    ],
    "tones": [
      "neutral",
      "success"
    ],
    "autoDismissMs": 6000,
    "pauseOnHoverOrFocus": true,
    "examples": [
      "No changes to save.",
      "Inserted."
    ]
  },
  "toast-draft-restored": {
    "channel": "toast",
    "placement": "Toast region with Discard action",
    "aria": [
      "role='status'",
      "aria-live='polite'"
    ],
    "tones": [
      "neutral"
    ],
    "autoDismissMs": 6000,
    "pauseOnHoverOrFocus": true
  },
  "toast-async-failure": {
    "channel": "toast",
    "placement": "Toast region (persistent until dismissed)",
    "aria": [
      "role='alert'",
      "aria-live='assertive'"
    ],
    "tones": [
      "danger"
    ],
    "persistent": true
  },
  "async-busy": {
    "channel": "busy-button",
    "placement": "aria-busy='true' on active primary button with 16px spinner (static '...' under reduced motion)",
    "forbidDisabledAttr": true
  },
  "irreversible-confirm": {
    "channel": "overlay-dialog",
    "placement": "Centred Overlay dialog with Primary confirm button + Text Cancel button"
  }
} as const;

export const CONTRACT_BREAKPOINTS = {
  "$schema": "living-portfolio.design-contract.breakpoints.v1",
  "version": "1.0.0",
  "container": {
    "compact": 360,
    "regular": 480
  },
  "viewport": {
    "xs": 320,
    "sm": 640,
    "md": 768,
    "lg": 1024,
    "xl": 1280,
    "2xl": 1920
  },
  "auditViewports": [
    {
      "name": "mobile",
      "width": 320,
      "height": 640
    },
    {
      "name": "desktop",
      "width": 1280,
      "height": 800
    },
    {
      "name": "wide",
      "width": 1920,
      "height": 900
    }
  ],
  "pixelBaselineViewports": [
    {
      "name": "mobile",
      "width": 320,
      "height": 640,
      "theme": "light"
    },
    {
      "name": "desktop",
      "width": 1280,
      "height": 800,
      "theme": "light"
    }
  ]
} as const;

export const CONTRACT_PUBLIC_ALLOWLIST = {
  "$schema": "living-portfolio.design-contract.public-intake-allowlist.v1",
  "version": "1.0.0",
  "maxEntries": 10,
  "owner": "WP-19.1",
  "policy": "WP-19.1a resolved all 5 measured public I1/I2 intake items. Allowlist is now empty (0/10).",
  "entries": []
} as const;
