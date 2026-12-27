# 2026-12-20-ux-specification-audit

---

# Admin-facing

I am currently unsure whether our definitions and implementations for the various modules under `admin/` are consistent. Please refer to the definitions in `/Users/shiapeng/Antigravity/limn/docs/spec/The_Limn_Open_Source_Spec.md` and `/Users/shiapeng/Antigravity/limn/docs/plans/P004-ux-remediation-work-packages.md` to supplement the JTBD (Jobs To Be Done) for each module.

## **Write**

### **Today**

"Today" refers to the tasks I currently need to focus on.

Current state:

After a new user logs in for the first time, they see `Needs attention` and `Getting started checklist`. Among these:

1.1 Clicking `Getting started checklist/Write or import your first portfolio entry` does not redirect anywhere; it should go to `/admin/entries`.

1.2 Clicking `Getting started checklist/Review automated answering thresholds` redirects to `/admin/settings`; however, it should go to `/admin/settings/answering`.

1.3 Clicking `Getting started checklist/Verify encrypted backup destination` redirects to `/admin/settings`; however, it should go to `/admin/settings/backups`.

Suggestions:

Why these three tasks? How is this `Getting started checklist` updated after these three tasks are completed? What is the update and scheduling mechanism for `Needs attention`?

### **Entries**

"Entries" refers to the core editing and management module of the CMS.
Current state:

It includes creating three main types: `New entry/Work`, `New entry/Writing`, and `New entry/Build`, along with two import entry points: `New entry/Import existing material` and `Import existing material`.

Suggestions:

Remove the `Import existing material` import entry point. Reason: It overemphasizes importing.

Remove `New entry/Work`, `New entry/Writing`, and `New entry/Build`. Reason: Selecting a type here does not affect the subsequent editing workflow, and users can modify it in `Settings` later, so there is no need to pre-classify and select here.

Fix the divider style issue above `New entry/Import existing material`.

Change to `New entry/Add`; keep `New entry/Import existing material` but rename it to `New entry/Import`. Overall, clicking `New entry` should reveal a dropdown with two options: `Add` and `Import`.

For the list sorting, it is recommended to change it to sort by the most recently edited time.

#### **Import existing material**

"Import existing material" refers to importing historical text; batch operations are questionable.

Current state:

1. `Step 1 of 2 · Add material`: Easy to understand, upload or paste text; however, the prompt in `Step 1 of 2 · Add material` says "Separate several entries with ---.", implying that if you upload a single document containing `---`, it will be split into many entries. This is incorrect. In a Markdown-formatted text, `---` represents a horizontal rule (divider). Using `Choose files` parses and imports it into the Markdown input box, which was not the expected behavior.
2. `Step 2 of 2 · Review`: Hard to understand. What is an `item`? What is the purpose of `Review items`? Regardless of the purpose, there is no `item` data entity. The options for `Edit details/Change type` are also problematic; currently, there are only three options: `Case study`, `Decision record`, and `How-to`. According to the `New entry` setup, `Case study` and `Decision record` belong to `Work`, while `How-to` belongs to `Writing`. `Change type` should align with the `New entry/Settings/Type` field. Therefore, `Step 2 of 2 · Review` should be renamed to `Step 2 of 2 · Settings`. Naturally, there would be no `Include`, `Leave out`, and `Edit details`; the fields the user needs to fill out should directly align with all fields in `New entry/Settings`. Furthermore, combining Step 1 and Step 2, we need to redefine whether to support batch uploads:
    
    2.1 If batch upload is supported: Then multi-entries should not be split by `---`, but by some other string; at th`e same time, in `Step 2 of 2 · Settings`, the same `New entry/Settings` fields should be applied in batch.
    
    2.2 If batch upload is not supported: Then what is uploaded in `Step 1 of 2 · Add material` is just a single text document, where `---` is the standard Markdown horizontal rule, followed by `Step 2 of 2 · Settings`.
    

#### **New entry**

"New entry" refers to creating a new entry.

#### **admin/entries/<uuid>**

The editing and settings page for an entry.

Current state:

The left side of `New Entry` lacks a `History` icon, whereas the `Import` page has a `History` icon. Here, whether it is newly created or imported, the left side should have a `History` icon; it's just that clicking the `History` icon on the left side of `New Entry` will show an empty state panel.

Clicking `Save` on the editing page does not immediately reflect the recent save in the left-side `History` panel. You have to exit and re-enter to see it.

Check if the styles of these two toasts, `No changes to save.` and `Draft saved` with `Undo`, meet the design system requirements.

#### **admin/entries/<uuid>/Edit**

Issues (this is relatively independent and can be optimized as a separate requirement):

Currently, the concept of a "row" is missing. A Row is a horizontal layout that arranges content or elements side by side within an entry. Meaning, when I use `command`+`A` on a Mac, it should first select this row, and `command`+`A`+`A` should select all rows. Similarly, deleting a row should allow selecting and deleting the whole thing at once. This includes holding and dragging the row up and down to move it.

In the styles for heading 1, heading 2, and heading 3, the visual differences can be further enlarged; especially for heading 2 and heading 3, there is almost no visible difference.

The style for Quote can be defined based on the row, not just as a text style, for example, by adding a quotation line. (Of course, the current text style is not much different from the default either, so the distinctiveness can be enhanced.)

The style for Code Block can be defined based on the row. For example, by adding a background color block. (Pay attention to the margins.)

Style for insert columns: This should not have a background; it simply divides the content into several columns by default. Essentially, it is still a row. (Refer to Notion.)

For the "/" command: For some unknown reason, after typing some text, typing "/" again fails to invoke the panel.

The "/" dropdown panel should also add `Text` as the first item, as it is the default; after the divider, add `Button`.

The capabilities provided by `ref-format-bar` should be consistent with "/":

8.1 Consistent with the previous point, add a `Text` icon.

8.2 Split `heading` into options for `heading 1` icon, `heading 2` icon, and `heading 3` icon;

8.3 `Bold`, `Italic`, `Link`, etc., are for text style editing (provide `Bold`, `Italic`, `Link` first, and add properties like color, background color, strikethrough, etc., later); this text style editing should apply to selected text within any text block like `text`, `heading`, `bullet`, `numbered list`, `Code Block`. Therefore, `Bold`, `Italic`, `Link` should not appear in the `ref-format-bar`. Instead, it should be a floating text style editor that automatically appears nearby after, for example, double-clicking to select a word or dragging to select a text fragment.

8.4 When using "/image" or clicking the `Insert image` icon, the dialog box that appears has an overlay inside it, causing the close icon in the top right and the active state of "Caption" to be partially obscured. This might be the same issue as the `editor-media-edit` mentioned earlier. At the same time, hovering over the `Cancel` button in the dialog box reveals a style issue: it has a light gray background with white text, making the text almost invisible.

8.5 Consistent with the previous point, add a `Button` icon. Whether using "/button" or clicking the `insert Button` icon from `ref-format-bar`, the button has different style properties from Quote and Code Block. After adding it, users can copy the text on the button and use the text style editor to add a `Link`.

9. Need to support `/table`. Currently, copied tables are pasted as plain text.

10. Regarding the deletion of rows (or blocks), represented by columns, it is neither easy to select nor easy to delete. This is a key operation that needs optimization.

11. When changing `Visibility`, the `Save` button changes to a `Save Draft` button, or a `Save Changes` button. Please confirm if this is intentional design.

#### **admin/entries/<uuid>/Settings**

Settings for the entry. Very confusing, requires focused analysis of JTBD. Critical thinking is needed for adding, deleting, modifying, and presenting each field (admin-facing and public-facing).

Current state:

Part of the page is very confusing, including `Structure` and the progress bars `Captured`, `Tagged`, `Claimed`, `Grounded`, and the `Add a claim to reach Claimed` text button. These elements have no practical use and can be considered for deletion.

Under `Tags`, there are `Category` and `Tag`. This directly corresponds to the tags of the public-facing articles and the tags for "ask". This is correct. However, the issue is that `Category` is hardcoded, including only four values: `Topic`, `Role`, `Technology`, and `Domain`.

Customization needs to be opened up here, meaning the admin can customize the values of `Category` and `Tag`. [Location for configuring the values of `Category` and `Tag`]
The name `Suggested roles` is ambiguous. Does the content under the `Context` groups below completely fail to correspond to `Suggested roles`? What is the purpose of `Context` towards the admin, and the public? I cannot perceive what its purpose is.

`Claims`: First, what are `Claims`? What does the user need to input when clicking `Add claim`? After confirming `Add`, it cannot be modified or deleted. After adding "test Claims", it displays `Conclusions`, `Fact. Outcome: Unknown`, and "test Claims" on the public-facing side. The data here is not aligned between admin and public. It needs to be unified and editable.

`Evidence`: First, currently it automatically identifies all URLs, but the identified URLs cannot be modified or deleted (`Attach evidence` requires inputting `Evidence title` and `Evidence URL`). Second, are there other types of `Evidence` values besides URLs here? How are they identified? Third, on the public-facing side, `Evidence` defaults to displaying as empty—"No links or files attached to this entry."—which is different from the display logic of `Claims`.

`Claims` are only displayed on the public-facing side if the admin adds them; whereas `Evidence` is displayed on the public-facing side even if the admin hasn't added any. Please unify it so that the corresponding section is only displayed when the admin has added `Claims` or `Evidence`, which is more appropriate.

Cross-referencing with `/admin/settings/home`, it was found that the `Featured entry` switch is missing, defaulting to switched off.

The most serious issue is that after an entry is categorized by `Structure` into `Work`, `Writing`, or `Build`, it does not automatically appear under the corresponding page.

### **Media**

This should be the media center of the CMS.

Current state: It should be that after uploading files in an Entry, they can be centrally viewed here, but not managed. This is acceptable. However, clicking `Used in 1 entry` redirects to `admin/entries` instead of the specific `admin/entries/<uuid>/Edit`, which needs optimization. Otherwise, it cannot be edited. Also, `Used in 1 entry` does not have an option for `Used in 3 entries`; similarly, when inserting an `Image` in the admin editor, it is impossible to select from already uploaded files. Therefore, changing `Used in 1 entry` to `View` would be better. As a media center, it needs separate optimization in the future.

### **Import**

This module needs to be deleted because it has already been merged into `Entry`.

### **Page**

Current state: The admin's `Pages` has three tabs: `About`, `Now`, and `Uses`, along with a description "Edit About, Now, and Uses pages."

Issue: `About`, `Now`, and `Uses` are no longer three separate pages, but rather three fields on the same page `/about`. At the same time, the public-facing `/about` does not correspond to these three fields and displays as empty.

Suggestions:

Rename module: `Pages` -> `About`, modify the description to "Edit About, Now, and Use."

Rename tabs:

2.1 Change `About`, `Now`, `Uses` to `In Use`, `Revision history`

2.2 `In Use` has three fields and a `Save` button;

2.3 `Revision history` has modification records sorted by time; it displays `Current`; non-`Current` entries can be deleted.

Rename fields:

3.1 Rename the `About content` field to `About`, with sticky bottom text "Introduce yourself."

3.2 Rename `Now content` to `Now`, with sticky bottom text "What I am currently focused on."

3.3 Rename `Uses content` to `Use`, with sticky bottom text "Tools, stack, and hardware I rely on."

## **Respond**

`Inbox` and `Bookings`: I can roughly guess what they are from the module names. But there is no content, so I cannot manually check. JTBD can be prioritized here.

## **Govern**

Almost completely incomprehensible, a key focus for admin JTBD analysis.

### **Audit**

100% incomprehensible module. What is the JTBD? The description says "Review answer rules and contradictions before they affect replies," but under what circumstances are there answer rules?

### **Calibration**

100% incomprehensible module. What is the JTBD? The only operation is `Save switches`; after clicking, `Calibration switches saved.` appears, but the position and style are wrong. I also don't understand why we need to toggle `Calibration switches`, and what the empty `Pending proposals` is. `Change history` can be distinguished in combination with `In Use` and `Revision history` of `Page` (renamed to `About`). Meaning, add new tabs.

### **Structure**

100% incomprehensible module. What is the JTBD? Currently, it only presents results, corresponding to the classification of Entries:

- `Work`: `Case study`, `Decision record`, `Design project`
- `Writing`: `Research note`, `How-to`, `Freeform`
- `Build`: `Build`

My guess is that this should allow customizing the values of `Work`, `Writing`, and `Build`, but at least one must be retained, and the above configurations should be the default settings. At the same time, combine this with the values of `Category` and `Tag` in `admin/entries/<uuid>/Settings`. Specifically:

1.1 Rename `Entry profiles` to `Entry types`; the admin can add, delete, and modify the values under the three categories `Work`, `Writing`, and `Build`;

1.2 Add `Entry category`; the admin can customize the values of `Category` and `Tag`, which also have default configurations, and at least one must be retained.

### **Status**

100% incomprehensible module. What is the JTBD?
It looks like the status of the website. But it is coupled with the `Automated answering` switch, `Backups`, and `Providers`. Why are these not in `Configure` but in `Govern`?
After clicking `Rebuild site`, `Could not queue site rebuild.` appears, with incorrect position and style.

## **Configure**

### **Site**

After clicking `Save`, `Saved.` appears, with incorrect position and style.

### **Answering**

There is also `Automatic answering` here, which duplicates the `Automated answering` in `Status`. Keep only one. Whichever is kept (requires critical thinking, so don't just take the easy way out), please use the style of `Automated answering` from `Status`.
After clicking `Restore recommended`, `Could not queue site rebuild.` appears, with incorrect position and style.
After clicking `Save`, `Saved.` appears, with incorrect position and style.

### **Providers**

No issues.

### **Appearance**

No issues. However, `Public site` is missing the customization part (referring to the background animation section).

### **Notifications**

After clicking `Save`, `Saved.` appears, with incorrect position and style.

After clicking `Test alert`, `Test alert is not enabled in this environment.` appears, with incorrect position and style.

### **Backups**

After clicking `Run drill`, `Restore drill passed.` appears, with incorrect position and style.

After clicking `Download archive`, it downloads successfully, but lacks toast feedback.

### **Visibility**

After clicking `Save`, `Saved.` appears, with incorrect position and style.

There are `Save` buttons on the page; delete the module-level ones and only keep the page-level one.

### **Account**

Looks like there are no issues, but there is no feedback for test operations. Similarly, confirm the use of a consistent toast style for positioning.

All issues regarding incorrect position and style of feedback after clicking a button need to be globally unified for the toast style. Currently, there are two sets.

### **Home**

Currently, `/admin/settings/home` is under `Configure`. Please move it above `About` (formerly `Pages`), i.e., under the `Write` architecture.

Rename `Featured items count` to `Featured entries count`, and it needs to be confirmed that when a new entry exceeds the limit, attempting to `Switch on Featured entry` in `admin/entries/<uuid>/Settings` will trigger a toast prompt.

Unsure about the presentation of `Pinned entry slugs` on the public-facing side; no difference is seen.

After clicking `Save`, `Saved.` appears, with incorrect position and style.

### **Storage**

Clicking `Manage files` goes to `/admin/media`; is this as expected?
After clicking `Save`, `Storage limits saved.` appears, with incorrect position and style.

---

# **Public-facing**

The main content area is too wide and not centered; currently, it is left-aligned;

The footer is not full-width; it should be the same as the top navigation. It should stretch to both edges;

In the timeline panel, mouse dragging, scrolling, and clicking are currently not supported. Please refer to `decouple example/portfolio-spacetime.html`.

Confirm that the styles are constrained by `admin/settings/appearance`.