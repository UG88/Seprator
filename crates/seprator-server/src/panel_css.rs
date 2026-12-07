//! Clean-room CSS generators for Pterodactyl v1 Client (`#app`) and Admin (AdminLTE) views.

use seprator_core::SepratorTheme;

/// Compiles `--seprator-*` tokens + comprehensive clean-room CSS rules for Pterodactyl v1's React `#app` client UI.
pub fn compile_client_css(theme: &SepratorTheme) -> String {
    let base_tokens = theme.compile_css();
    let backdrop_layer = "radial-gradient(circle at 18% 0%, rgba(var(--seprator-primary-rgb, 99, 102, 241), 0.16), transparent 46%),\n                    radial-gradient(circle at 82% 100%, rgba(34, 211, 238, 0.09), transparent 46%)";

    format!(
        r#"{base_tokens}

/* Seprator Clean-Room Pterodactyl v1 Client Theme */
html, body {{
  background-color: var(--seprator-background, #09090B);
  color: var(--seprator-text-primary, #FAFAFA);
  font-family: var(--seprator-font-sans, 'Poppins', 'Inter', system-ui, sans-serif);
}}

#app {{
  min-height: 100vh;
  background-color: var(--seprator-background, #09090B);
  background-image: {backdrop_layer};
  background-size: cover;
  background-position: center;
  background-attachment: fixed;
  color: var(--seprator-text-primary, #FAFAFA);
}}

/* Animations & Reduced Motion */
@keyframes sepratorFadeUp {{
  from {{
    opacity: 0;
    transform: translateY(6px);
  }}
  to {{
    opacity: 1;
    transform: translateY(0);
  }}
}}

@media (prefers-reduced-motion: reduce) {{
  #app * {{
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }}
}}

/* Seprator Brand Logo in Navbar */
.seprator-brand-link {{
  display: inline-flex !important;
  align-items: center;
  gap: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--seprator-text-primary, #FAFAFA) !important;
  text-decoration: none !important;
}}

.seprator-brand-mark {{
  width: 28px;
  height: 28px;
  border-radius: 6px;
  flex-shrink: 0;
}}

/* Top Navigation Bar & Server Sub-Navigation */
#app nav,
#app header,
#app [class*="NavigationBar"],
#app [class*="SubNavigation"] {{
  background-color: var(--seprator-sidebar, #111115);
  border-color: var(--seprator-border-default, #27272A);
  backdrop-filter: blur(var(--seprator-blur, 16px));
  -webkit-backdrop-filter: blur(var(--seprator-blur, 16px));
}}

#app [class*="SubNavigation"] {{
  border-bottom: 1px solid var(--seprator-border-default, #27272A);
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.25);
}}

#app [class*="SubNavigation"] > div {{
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}}

#app [class*="NavigationBar"] a,
#app [class*="SubNavigation"] a {{
  color: var(--seprator-text-muted, #A1A1AA);
  background: transparent;
  border-radius: 0;
  border-bottom: 2px solid transparent;
  transition: color 150ms ease, background-color 150ms ease, border-color 150ms ease;
}}

#app [class*="NavigationBar"] a:hover,
#app [class*="NavigationBar"] a.active,
#app [class*="SubNavigation"] a:hover,
#app [class*="SubNavigation"] a.active {{
  color: var(--seprator-text-primary, #FAFAFA);
  border-bottom-color: var(--seprator-primary, #6366F1);
}}

.seprator-back-btn {{
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 9px 12px;
  margin-bottom: 8px;
  border-radius: var(--seprator-radius, 8px);
  border: 1px solid var(--seprator-border-default, #27272A);
  background: rgba(24, 24, 27, 0.72);
  color: var(--seprator-text-primary, #FAFAFA);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 150ms ease, background-color 150ms ease;
}}

.seprator-back-btn:hover {{
  border-color: var(--seprator-primary, #6366F1);
  background: rgba(var(--seprator-primary-rgb, 99, 102, 241), 0.16);
}}

@media (min-width: 768px) {{
  #app [class*="SubNavigation"] {{
    position: fixed;
    top: 56px;
    left: 0;
    bottom: 0;
    width: 230px;
    z-index: 30;
    background: rgba(11, 15, 25, 0.88);
    backdrop-filter: blur(18px);
    -webkit-backdrop-filter: blur(18px);
    border-bottom: none;
    border-right: 1px solid var(--seprator-border-default, #27272A);
    padding: 16px 12px;
    overflow-y: auto;
  }}

  #app [class*="SubNavigation"] > div {{
    flex-direction: column;
    align-items: stretch;
    width: 100%;
    max-width: none;
    margin: 0;
    padding: 0;
    gap: 4px;
  }}

  #app [class*="SubNavigation"] a {{
    display: flex;
    align-items: center;
    width: 100%;
    padding: 9px 12px;
    border-radius: var(--seprator-radius, 8px);
    border-bottom: none;
    border-left: 3px solid transparent;
    font-size: 13px;
    font-weight: 500;
  }}

  #app [class*="SubNavigation"] a:hover,
  #app [class*="SubNavigation"] a.active {{
    background: rgba(var(--seprator-primary-rgb, 99, 102, 241), 0.16);
    color: var(--seprator-text-primary, #FAFAFA);
    border-bottom: none;
    border-left-color: var(--seprator-primary, #6366F1);
  }}

  body.seprator-has-server-sidebar #app [class*="PageContentBlock"] {{
    margin-left: 230px;
    width: calc(100% - 230px);
    max-width: none;
  }}
}}

/* Dashboard Server Rows, Cards & Content Boxes */
#app [class*="ServerRow"],
#app [class*="GreyRowBox"],
#app [class*="TitledGreyBox"],
#app [class*="ContentBox"] {{
  background-color: var(--seprator-card, #111115CC);
  border: 1px solid var(--seprator-border-default, #27272A);
  border-radius: var(--seprator-radius, 8px);
  backdrop-filter: blur(var(--seprator-blur, 16px));
  -webkit-backdrop-filter: blur(var(--seprator-blur, 16px));
  transition: border-color 150ms ease, transform 150ms ease, box-shadow 150ms ease;
  animation: sepratorFadeUp 220ms cubic-bezier(0.16, 1, 0.3, 1) both;
}}

#app [class*="ServerRow"]:hover,
#app [class*="GreyRowBox"]:hover,
#app [class*="AllocationRow"]:hover,
#app [class*="DatabaseRow"]:hover,
#app [class*="BackupRow"]:hover,
#app [class*="ScheduleRow"]:hover {{
  border-color: var(--seprator-border-strong, #6366F1);
  box-shadow: 0 8px 28px rgba(var(--seprator-primary-rgb, 99, 102, 241), 0.14);
}}

/* Seprator DOM Enhancer Controls (Live Studio link, Power Bar, Copy Feedback) */
.seprator-studio-link {{
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  margin: 0 6px;
  border-radius: var(--seprator-radius, 8px);
  background: rgba(var(--seprator-primary-rgb, 99, 102, 241), 0.16);
  border: 1px solid var(--seprator-primary, #6366F1);
  color: var(--seprator-text-primary, #FAFAFA) !important;
  font-size: 12px;
  font-weight: 600;
  text-decoration: none !important;
}}

.seprator-studio-link:hover {{
  background: var(--seprator-primary, #6366F1);
}}

.seprator-power-bar {{
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: 10px;
}}

.seprator-power-btn {{
  padding: 3px 8px;
  font-size: 11px;
  font-weight: 600;
  border-radius: 6px;
  border: 1px solid var(--seprator-border-default, #27272A);
  background: var(--seprator-surface, #18181B);
  color: var(--seprator-text-primary, #FAFAFA);
  cursor: pointer;
}}

.seprator-power-btn[data-signal="start"]:hover {{ border-color: var(--seprator-success, #10B981); color: var(--seprator-success, #10B981); }}
.seprator-power-btn[data-signal="restart"]:hover {{ border-color: var(--seprator-warning, #F59E0B); color: var(--seprator-warning, #F59E0B); }}
.seprator-power-btn[data-signal="stop"]:hover,
.seprator-power-btn[data-signal="kill"]:hover {{ border-color: var(--seprator-destructive, #F43F5E); color: var(--seprator-destructive-text, #F43F5E); }}

.seprator-copyable {{
  cursor: pointer;
  position: relative;
}}

.seprator-copy-toast {{
  position: fixed;
  bottom: 20px;
  right: 20px;
  z-index: 9999;
  padding: 8px 14px;
  border-radius: 8px;
  background: var(--seprator-surface, #18181B);
  border: 1px solid var(--seprator-primary, #6366F1);
  color: var(--seprator-text-primary, #FAFAFA);
  font-size: 12px;
  font-weight: 600;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45);
}}

/* Console Terminal & Power Controls */
#app .xterm,
#app [class*="Console"],
#app [class*="Terminal"],
#app pre,
#app code {{
  font-family: var(--seprator-font-mono, 'JetBrains Mono', ui-monospace, monospace);
}}

#app [class*="Console"] {{
  background-color: #050507;
  border: 1px solid var(--seprator-border-default, #27272A);
  border-radius: var(--seprator-radius, 8px);
}}

#app [class*="PowerButtons"] button,
#app [class*="StatBlock"] {{
  background-color: var(--seprator-surface, #18181B);
  border: 1px solid var(--seprator-border-default, #27272A);
  border-radius: var(--seprator-radius, 8px);
}}

/* File Manager Rows, Breadcrumbs & Action Bars */
#app [class*="FileManager"],
#app [class*="FileObjectRow"],
#app [class*="Breadcrumbs"] {{
  border-color: var(--seprator-border-default, #27272A);
}}

#app [class*="FileObjectRow"] {{
  background-color: var(--seprator-card, #111115CC);
  border: 1px solid var(--seprator-border-default, #27272A);
  border-radius: var(--seprator-radius, 8px);
  margin-bottom: 4px;
}}

#app [class*="FileObjectRow"]:hover {{
  background-color: var(--seprator-surface, #18181B);
  border-color: var(--seprator-border-strong, #6366F1);
}}

/* Network / Allocations, Databases, Backups, Schedules, Startup & Server Settings */
#app [class*="AllocationRow"],
#app [class*="DatabaseRow"],
#app [class*="BackupRow"],
#app [class*="ScheduleRow"],
#app [class*="StartupContainer"] [class*="TitledGreyBox"],
#app [class*="SettingsContainer"] [class*="TitledGreyBox"],
#app [class*="AccountOverviewContainer"] [class*="ContentBox"],
#app [class*="ApiKeyRow"],
#app [class*="SshKeyRow"] {{
  background-color: var(--seprator-card, #111115CC);
  border: 1px solid var(--seprator-border-default, #27272A);
  border-radius: var(--seprator-radius, 8px);
}}

#app [class*="AllocationRow"] code,
#app [class*="DatabaseRow"] code,
#app [class*="ApiKeyRow"] code {{
  background-color: var(--seprator-surface, #18181B);
  border: 1px solid var(--seprator-border-default, #27272A);
  border-radius: 6px;
  padding: 2px 6px;
}}

/* Buttons & Switches */
#app button,
#app [class*="Button"] {{
  border-radius: var(--seprator-radius, 8px);
  transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease;
}}

#app button[type="submit"],
#app [class*="Button__ButtonStyle"][color="primary"] {{
  background-color: var(--seprator-btn-primary-bg, #4F46E5);
  color: var(--seprator-btn-primary-text, #FFFFFF);
  border: 1px solid var(--seprator-btn-primary-border, #6366F1);
}}

#app button[type="submit"]:hover,
#app [class*="Button__ButtonStyle"][color="primary"]:hover {{
  background-color: var(--seprator-btn-primary-hover-bg, #6366F1);
  border-color: var(--seprator-btn-primary-hover-border, #818CF8);
}}

#app [class*="Button__ButtonStyle"][color="red"],
#app [class*="Button__ButtonStyle"][color="danger"] {{
  background-color: var(--seprator-destructive, #9F1239);
  border-color: var(--seprator-destructive, #9F1239);
  color: var(--seprator-text-destructive, #FFF1F2);
}}

#app [class*="Switch"] input:checked + label {{
  background-color: var(--seprator-primary, #6366F1);
}}

/* Inputs, Selects & Textareas */
#app input,
#app select,
#app textarea {{
  background-color: var(--seprator-surface, #18181B);
  color: var(--seprator-text-primary, #FAFAFA);
  border: 1px solid var(--seprator-border-default, #27272A);
  border-radius: var(--seprator-radius, 8px);
}}

#app input:focus,
#app select:focus,
#app textarea:focus {{
  outline: none;
  border-color: var(--seprator-primary, #6366F1);
  box-shadow: 0 0 0 2px rgba(var(--seprator-primary-rgb, 99, 102, 241), 0.25);
}}

/* Modals & Dialogs */
#app [role="dialog"],
#app [class*="Modal"] {{
  background-color: var(--seprator-surface, #18181B);
  border: 1px solid var(--seprator-border-default, #27272A);
  border-radius: var(--seprator-radius, 8px);
  color: var(--seprator-text-primary, #FAFAFA);
}}

/* Auth Pages (/auth/login, /auth/password) */
#app [class*="LoginFormContainer"],
#app [class*="ForgotPasswordContainer"],
#app [class*="ResetPasswordContainer"],
#app [class*="AuthContainer"] {{
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}}

#app [class*="LoginFormContainer"] form,
#app [class*="ForgotPasswordContainer"] form,
#app [class*="ResetPasswordContainer"] form {{
  background-color: var(--seprator-card, #111115CC);
  border: 1px solid var(--seprator-border-default, #27272A);
  border-radius: var(--seprator-radius, 12px);
  backdrop-filter: blur(var(--seprator-blur, 18px));
  -webkit-backdrop-filter: blur(var(--seprator-blur, 18px));
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.48);
  padding: 28px;
}}

#app [class*="LoginFormContainer"] h2,
#app [class*="ForgotPasswordContainer"] h2 {{
  color: var(--seprator-text-primary, #FAFAFA);
}}

#app [class*="LoginFormContainer"] a,
#app [class*="ForgotPasswordContainer"] a {{
  color: var(--seprator-primary-hover, #818CF8);
}}
"#
    )
}

/// Compiles `--seprator-*` tokens + comprehensive clean-room AdminLTE override CSS for Pterodactyl v1 Admin.
pub fn compile_admin_css(theme: &SepratorTheme) -> String {
    let base_tokens = theme.compile_css();
    format!(
        r#"{base_tokens}

/* Seprator Clean-Room Pterodactyl v1 AdminLTE Theme */
body,
body.skin-blue,
.wrapper,
.content-wrapper,
.right-side {{
  background-color: var(--seprator-background, #09090B) !important;
  color: var(--seprator-text-primary, #FAFAFA) !important;
  font-family: var(--seprator-font-sans, 'Poppins', 'Inter', system-ui, sans-serif);
}}

.content-header > h1,
.content-header > h1 > small {{
  color: var(--seprator-text-primary, #FAFAFA) !important;
}}

.content-header > .breadcrumb {{
  background-color: transparent !important;
  color: var(--seprator-text-muted, #A1A1AA) !important;
}}

/* Top Header & Navbar */
.main-header,
.main-header .navbar,
.main-header .logo {{
  background-color: var(--seprator-sidebar, #111115) !important;
  color: var(--seprator-text-primary, #FAFAFA) !important;
  border-bottom: 1px solid var(--seprator-border-default, #27272A) !important;
}}

.main-header .navbar .nav > li > a,
.main-header .navbar .sidebar-toggle {{
  color: var(--seprator-text-muted, #A1A1AA) !important;
}}

.main-header .navbar .nav > li > a:hover,
.main-header .navbar .sidebar-toggle:hover {{
  color: var(--seprator-text-primary, #FAFAFA) !important;
  background-color: var(--seprator-surface, #18181B) !important;
}}

/* Left Sidebar */
.main-sidebar,
.left-side {{
  background-color: var(--seprator-sidebar, #111115) !important;
  border-right: 1px solid var(--seprator-border-default, #27272A) !important;
}}

.sidebar-menu > li.header {{
  background-color: transparent !important;
  color: var(--seprator-text-subtle, #71717A) !important;
}}

.sidebar-menu > li > a {{
  color: var(--seprator-text-muted, #A1A1AA) !important;
  border-left: 3px solid transparent;
}}

.sidebar-menu > li:hover > a,
.sidebar-menu > li.active > a {{
  background-color: var(--seprator-surface, #18181B) !important;
  color: var(--seprator-text-primary, #FAFAFA) !important;
  border-left-color: var(--seprator-primary, #6366F1) !important;
}}

/* Boxes, Info-Boxes & Nav Tabs (Settings, Nodes, Allocations, Servers, Users) */
.box,
.info-box,
.small-box {{
  background-color: var(--seprator-card, #111115CC) !important;
  border: 1px solid var(--seprator-border-default, #27272A) !important;
  border-top: 2px solid var(--seprator-primary, #6366F1) !important;
  border-radius: var(--seprator-radius, 8px) !important;
  color: var(--seprator-text-primary, #FAFAFA) !important;
  backdrop-filter: blur(var(--seprator-blur, 16px));
}}

.box-header,
.box-footer {{
  background-color: transparent !important;
  color: var(--seprator-text-primary, #FAFAFA) !important;
  border-color: var(--seprator-border-default, #27272A) !important;
}}

.box-title {{
  color: var(--seprator-text-primary, #FAFAFA) !important;
}}

.nav-tabs-custom {{
  background-color: var(--seprator-card, #111115CC) !important;
  border: 1px solid var(--seprator-border-default, #27272A) !important;
  border-radius: var(--seprator-radius, 8px) !important;
}}

.nav-tabs-custom > .nav-tabs {{
  border-bottom-color: var(--seprator-border-default, #27272A) !important;
}}

.nav-tabs-custom > .nav-tabs > li > a {{
  color: var(--seprator-text-muted, #A1A1AA) !important;
}}

.nav-tabs-custom > .nav-tabs > li.active {{
  border-top-color: var(--seprator-primary, #6366F1) !important;
}}

.nav-tabs-custom > .nav-tabs > li.active > a {{
  background-color: var(--seprator-surface, #18181B) !important;
  color: var(--seprator-text-primary, #FAFAFA) !important;
  border-color: var(--seprator-border-default, #27272A) !important;
}}

.nav-tabs-custom > .tab-content {{
  background-color: transparent !important;
  color: var(--seprator-text-primary, #FAFAFA) !important;
}}

/* Buttons & Button Groups */
.btn {{
  border-radius: var(--seprator-radius, 8px) !important;
}}

.btn-group .btn {{
  border-color: var(--seprator-border-default, #27272A) !important;
}}

.btn-group .btn.active {{
  background-color: var(--seprator-primary, #6366F1) !important;
  border-color: var(--seprator-primary, #6366F1) !important;
  color: #FFFFFF !important;
}}

.btn-primary {{
  background-color: var(--seprator-btn-primary-bg, #4F46E5) !important;
  border-color: var(--seprator-btn-primary-border, #6366F1) !important;
  color: var(--seprator-btn-primary-text, #FFFFFF) !important;
}}

.btn-primary:hover {{
  background-color: var(--seprator-btn-primary-hover-bg, #6366F1) !important;
  border-color: var(--seprator-btn-primary-hover-border, #818CF8) !important;
}}

.btn-default {{
  background-color: var(--seprator-btn-secondary-bg, #27272A) !important;
  border-color: var(--seprator-btn-secondary-border, #3F3F46) !important;
  color: var(--seprator-btn-secondary-text, #FAFAFA) !important;
}}

.btn-success {{
  background-color: var(--seprator-success, #10B981) !important;
  border-color: var(--seprator-success, #10B981) !important;
}}

.btn-warning {{
  background-color: var(--seprator-warning, #F59E0B) !important;
  border-color: var(--seprator-warning, #F59E0B) !important;
}}

.btn-danger {{
  background-color: var(--seprator-destructive, #9F1239) !important;
  border-color: var(--seprator-destructive, #9F1239) !important;
}}

/* Form Controls, Labels & Select2 */
label,
.control-label {{
  color: var(--seprator-text-primary, #FAFAFA) !important;
}}

.text-muted,
.help-block {{
  color: var(--seprator-text-muted, #A1A1AA) !important;
}}

.form-control,
.input-group-addon,
.select2-container--default .select2-selection--single,
.select2-container--default .select2-selection--multiple,
.select2-dropdown {{
  background-color: var(--seprator-surface, #18181B) !important;
  color: var(--seprator-text-primary, #FAFAFA) !important;
  border: 1px solid var(--seprator-border-default, #27272A) !important;
  border-radius: var(--seprator-radius, 8px) !important;
}}

.select2-container--default .select2-selection--single .select2-selection__rendered {{
  color: var(--seprator-text-primary, #FAFAFA) !important;
}}

.select2-container--default .select2-results__option--highlighted[aria-selected] {{
  background-color: var(--seprator-primary, #6366F1) !important;
  color: #FFFFFF !important;
}}

.form-control:focus {{
  border-color: var(--seprator-primary, #6366F1) !important;
  box-shadow: 0 0 0 2px rgba(var(--seprator-primary-rgb, 99, 102, 241), 0.25) !important;
}}

/* Tables & Pagination */
.table > thead > tr > th,
.table > tbody > tr > td,
.table > tfoot > tr > td {{
  border-color: var(--seprator-border-default, #27272A) !important;
  color: var(--seprator-text-primary, #FAFAFA) !important;
}}

.table-striped > tbody > tr:nth-of-type(odd) {{
  background-color: rgba(24, 24, 27, 0.45) !important;
}}

.table-hover > tbody > tr:hover {{
  background-color: var(--seprator-surface, #18181B) !important;
}}

.pagination > li > a,
.pagination > li > span {{
  background-color: var(--seprator-surface, #18181B) !important;
  border-color: var(--seprator-border-default, #27272A) !important;
  color: var(--seprator-text-muted, #A1A1AA) !important;
}}

.pagination > .active > a,
.pagination > .active > span {{
  background-color: var(--seprator-primary, #6366F1) !important;
  border-color: var(--seprator-primary, #6366F1) !important;
  color: #FFFFFF !important;
}}

/* Callouts, Alerts, Modals & Footer */
.callout,
.alert {{
  border-radius: var(--seprator-radius, 8px) !important;
}}

.modal-content {{
  background-color: var(--seprator-surface, #18181B) !important;
  border: 1px solid var(--seprator-border-default, #27272A) !important;
  color: var(--seprator-text-primary, #FAFAFA) !important;
}}

.modal-header,
.modal-footer {{
  border-color: var(--seprator-border-default, #27272A) !important;
}}

.main-footer {{
  background-color: var(--seprator-sidebar, #111115) !important;
  border-top: 1px solid var(--seprator-border-default, #27272A) !important;
  color: var(--seprator-text-muted, #A1A1AA) !important;
}}
"#
    )
}

/// Renders the non-destructive DOM enhancer for Pterodactyl v1 `#app` with dynamic brand name & logo.
pub fn render_client_js(theme: &SepratorTheme) -> String {
    let brand_name = if theme.site.title.trim().is_empty() {
        "Seprator".to_string()
    } else {
        theme.site.title.trim().to_string()
    };
    let raw_logo = theme.site.logo_url.trim();
    let brand_logo = if raw_logo.is_empty()
        || raw_logo == "/assets/seprator-logo.svg"
        || raw_logo == "/assets/seprator-mark.svg"
    {
        "/seprator-media/seprator-mark.svg".to_string()
    } else {
        raw_logo.to_string()
    };

    let brand_name_json = serde_json::to_string(&brand_name).unwrap_or_else(|_| "\"Seprator\"".to_string());
    let brand_logo_json = serde_json::to_string(&brand_logo).unwrap_or_else(|_| "\"/seprator-media/seprator-mark.svg\"".to_string());

    let template = r##"(function () {
  if (window.__sepratorClientEnhanced) return;
  window.__sepratorClientEnhanced = true;

  var BRAND_NAME = __BRAND_NAME__;
  var BRAND_LOGO = __BRAND_LOGO__;

  function getXsrfToken() {
    var match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : "";
  }

  function showToast(msg) {
    var el = document.createElement("div");
    el.className = "seprator-copy-toast";
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 1800);
  }

  function sendPower(serverId, signal, btn) {
    var orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = "...";
    fetch("/api/client/servers/" + encodeURIComponent(serverId) + "/power", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "X-XSRF-TOKEN": getXsrfToken()
      },
      body: JSON.stringify({ signal: signal })
    })
      .then(function (res) {
        showToast(res.ok ? ("Sent " + signal + " to " + serverId) : ("Power action failed (" + res.status + ")"));
      })
      .catch(function () {
        showToast("Power action request failed");
      })
      .finally(function () {
        btn.disabled = false;
        btn.textContent = orig;
      });
  }

  function bindHomeNavigation(el) {
    if (!el || el.dataset.sepratorHomeBound) return;
    el.dataset.sepratorHomeBound = "1";
    el.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      window.location.assign("/");
    }, true);
  }

  function initStudioPreviewIsolation() {
    var isStudioPreview = window.location.search.indexOf("studio_preview=1") !== -1 || window.self !== window.top;
    if (!isStudioPreview) return false;

    if (window.location.pathname.indexOf("/admin") === 0) {
      document.documentElement.style.background = "#09090B";
      if (document.body) {
        document.body.innerHTML =
          '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#09090B;color:#FAFAFA;font-family:system-ui,sans-serif;padding:24px;text-align:center;">' +
          '<div style="max-width:440px;padding:28px;border:1px solid #27272A;border-radius:12px;background:#111115;">' +
          '<h2 style="margin:0 0 8px;font-size:18px;font-weight:700;">Preview Blocked</h2>' +
          '<p style="margin:0;font-size:13px;color:#A1A1AA;">Pterodactyl Admin Panel cannot be opened inside Seprator Studio mode.</p>' +
          '</div></div>';
      }
      return true;
    }

    window.addEventListener("message", function (ev) {
      if (!ev.data || ev.data.type !== "seprator:apply-css" || typeof ev.data.css !== "string") return;
      var styleEl = document.getElementById("seprator-studio-live-css");
      if (!styleEl) {
        styleEl = document.createElement("style");
        styleEl.id = "seprator-studio-live-css";
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = ev.data.css;
    });

    var origFetch = window.fetch;
    if (typeof origFetch === "function") {
      window.fetch = function (input, init) {
        var url = typeof input === "string" ? input : (input && input.url ? input.url : "");
        var method = (init && init.method ? init.method : "GET").toUpperCase();
        if (method === "POST" && url.indexOf("/auth/logout") !== -1) {
          window.parent.postMessage({ type: "seprator:studio-logout" }, "*");
          return Promise.resolve(new Response("", { status: 204 }));
        }
        return origFetch.apply(this, arguments);
      };
    }

    document.addEventListener("click", function (e) {
      var target = e.target && e.target.closest ? e.target.closest('button, a, [role="button"]') : null;
      if (!target) return;
      var href = target.getAttribute("href") || "";
      var label = (target.getAttribute("aria-label") || target.getAttribute("title") || target.textContent || "").trim();
      if (href === "/auth/logout" || /^(sign\s*out|log\s*out)$/i.test(label)) {
        e.preventDefault();
        e.stopPropagation();
        window.parent.postMessage({ type: "seprator:studio-logout" }, "*");
      }
    }, true);

    return false;
  }

  function enhanceBrandLogo() {
    if (document.title && /Pterodactyl/i.test(document.title)) {
      document.title = document.title.replace(/Pterodactyl/gi, BRAND_NAME);
    }
    var brandLink = document.querySelector("#app #logo a");
    if (!brandLink) return;
    bindHomeNavigation(brandLink);
    if (brandLink.dataset.sepratorBrand) return;
    brandLink.dataset.sepratorBrand = "1";
    brandLink.classList.add("seprator-brand-link");
    brandLink.innerHTML = "";
    var img = document.createElement("img");
    img.src = BRAND_LOGO;
    img.alt = BRAND_NAME;
    img.className = "seprator-brand-mark";
    var span = document.createElement("span");
    span.textContent = BRAND_NAME;
    brandLink.appendChild(img);
    brandLink.appendChild(span);
  }

  function enhanceServerSidebar() {
    var subNav = document.querySelector('#app [class*="SubNavigation"]');
    var isServerPage = window.location.pathname.indexOf("/server/") === 0;
    if (subNav && isServerPage) {
      document.body.classList.add("seprator-has-server-sidebar");
      var container = subNav.querySelector("div") || subNav;
      if (!container.querySelector(".seprator-back-btn")) {
        var backBtn = document.createElement("button");
        backBtn.type = "button";
        backBtn.className = "seprator-back-btn";
        backBtn.textContent = "\u2190 Back to Servers";
        backBtn.addEventListener("click", function (e) {
          e.preventDefault();
          e.stopPropagation();
          window.location.assign("/");
        });
        container.insertBefore(backBtn, container.firstChild);
      }
    } else {
      document.body.classList.remove("seprator-has-server-sidebar");
    }
  }

  function enhanceServerRows() {
    if (window.location.pathname !== "/") return;
    var rows = document.querySelectorAll('#app a[href^="/server/"]');
    rows.forEach(function (row) {
      if (row.dataset.sepratorEnhanced) return;
      if (row.closest('nav, header, [class*="SubNavigation"], [class*="NavigationBar"]')) return;
      var href = row.getAttribute("href") || "";
      var m = href.match(/^\/server\/([a-zA-Z0-9-]+)\/?$/);
      if (!m) return;
      var serverId = m[1];
      row.dataset.sepratorEnhanced = "1";

      var bar = document.createElement("div");
      bar.className = "seprator-power-bar";
      ["start", "restart", "stop", "kill"].forEach(function (sig) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "seprator-power-btn";
        btn.dataset.signal = sig;
        btn.textContent = sig.charAt(0).toUpperCase() + sig.slice(1);
        btn.addEventListener("click", function (e) {
          e.preventDefault();
          e.stopPropagation();
          sendPower(serverId, sig, btn);
        });
        bar.appendChild(btn);
      });
      row.appendChild(bar);
    });
  }

  function enhanceCopyableIps() {
    var candidates = document.querySelectorAll("#app code, #app p, #app span");
    candidates.forEach(function (el) {
      if (el.dataset.sepratorCopyBound || el.children.length > 0) return;
      var text = (el.textContent || "").trim();
      if (/^\d{1,3}(?:\.\d{1,3}){3}:\d{2,5}$/.test(text)) {
        el.dataset.sepratorCopyBound = "1";
        el.classList.add("seprator-copyable");
        el.title = "Click to copy IP:Port";
        el.addEventListener("click", function (e) {
          e.preventDefault();
          e.stopPropagation();
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(function () {
              showToast("Copied " + text);
            });
          }
        });
      }
    });
  }

  function replaceFooter() {
    var nodes = document.querySelectorAll("#app p, #app span, #app div");
    nodes.forEach(function (el) {
      if (el.dataset.sepratorFooter) return;
      if (el.children.length === 0 && /Pterodactyl.*2015/i.test(el.textContent || "")) {
        el.dataset.sepratorFooter = "1";
        el.textContent = BRAND_NAME + " v1.0.0 \u2022 UNTILGAMER (UG88)";
      }
    });
  }

  function runEnhancements() {
    if (
      window.location.pathname === "/" &&
      window.PterodactylUser &&
      !document.getElementById("root") &&
      !window.__SEPRATOR_ASSET_BASE__ &&
      window.location.search.indexOf("studio_preview=1") === -1 &&
      window.self === window.top
    ) {
      window.location.replace("/");
      return;
    }
    enhanceBrandLogo();
    enhanceServerSidebar();
    enhanceServerRows();
    enhanceCopyableIps();
    replaceFooter();
  }

  var scheduled = false;
  var observer = new MutationObserver(function () {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(function () {
      scheduled = false;
      runEnhancements();
    });
  });

  function init() {
    if (initStudioPreviewIsolation()) return;
    var app = document.getElementById("app");
    if (!app) return;
    runEnhancements();
    observer.observe(app, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
"##;

    template
        .replace("__BRAND_NAME__", &brand_name_json)
        .replace("__BRAND_LOGO__", &brand_logo_json)
}

