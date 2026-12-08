import { AddonCategory, AddonEntry } from '../types/seprator';

export const ADDON_CATEGORIES: AddonCategory[] = [
  'Appearance',
  'Billing',
  'Database',
  'Essentials',
  'Management',
  'Network',
  'Security',
  'Special',
  'User Experience',
  'User Management',
  'Minecraft',
  'Ark',
  'Arma Reforger',
  'FiveM',
  'Hytale',
];

export const INITIAL_ADDONS: AddonEntry[] = [
  // Appearance (1)
  { id: 'theme-settings', name: 'Theme Settings', description: 'User theme customization & accessibility preferences', category: 'Appearance', v1Compat: true, v2Compat: true, enabled: true },
  // Billing (1)
  { id: 'billing', name: 'Billing System', description: 'Complete billing solution with credits, storefront, promo codes & gateways', category: 'Billing', v1Compat: true, v2Compat: true, enabled: false },
  // Database (1)
  { id: 'database-manager', name: 'Database Manager', description: 'Advanced database management tools & phpMyAdmin SSO', category: 'Database', v1Compat: true, v2Compat: true, enabled: true },
  // Essentials (4)
  { id: 'upload-from-url', name: 'Upload from URL', description: 'Fetch and upload files directly from remote URLs to a server', category: 'Essentials', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'pwa', name: 'Progressive Web App', description: 'Installable PWA manifest, service worker cache & offline fallback', category: 'Essentials', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'direct-folder-upload', name: 'Direct Folder Upload', description: 'Upload nested directories directly via the file manager', category: 'Essentials', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'ddos-alert', name: 'DDOS Alert', description: 'Account-level DDoS attack statistics and webhook notifications', category: 'Essentials', v1Compat: true, v2Compat: true, enabled: false },
  // Management (20)
  { id: 'subdomain-manager', name: 'Subdomain Manager', description: 'Allow users to create and manage DNS subdomains for servers', category: 'Management', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'staff-request', name: 'Staff Request', description: 'Audited staff access request workflow with auto-expiration', category: 'Management', v1Compat: true, v2Compat: true, enabled: false },
  { id: 'server-importer', name: 'Server Importer', description: 'Import files from external FTP/SFTP servers into containers', category: 'Management', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'restrict-files', name: 'Restrict Files', description: 'Protect critical files from edit, rename, delete, or move', category: 'Management', v1Compat: true, v2Compat: true, enabled: false },
  { id: 'server-splitter', name: 'Server Splitter', description: 'Split server CPU, RAM, and disk resources into sub-servers', category: 'Management', v1Compat: true, v2Compat: false, enabled: false },
  { id: 'server-type-changer', name: 'Server Type Changer', description: 'Switch server nest/egg configuration with data management', category: 'Management', v1Compat: true, v2Compat: true, enabled: false },
  { id: 'startup-presets', name: 'Startup Presets', description: 'Create and apply reusable startup command presets', category: 'Management', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'schedule-presets', name: 'Schedule Presets', description: 'Pre-configured schedule templates for quick server automation', category: 'Management', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'console-log-upload', name: 'Console Log Upload', description: 'One-click console log capture and shareable upload', category: 'Management', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'move-files', name: 'Move Files', description: 'Batch file moving across directories in the file manager', category: 'Management', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'quick-file-access', name: 'Quick File Access', description: 'Bookmark files and folders for instant access from any directory', category: 'Management', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'recycle-bin', name: 'Recycle Bin', description: 'Soft-delete file recovery system with scheduled purge', category: 'Management', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'simple-schedule', name: 'Simple Schedule', description: 'Human-friendly schedule builder mode alongside cron', category: 'Management', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'auto-suspend', name: 'Auto Suspend', description: 'Automatically suspend and archive expired servers', category: 'Management', v1Compat: true, v2Compat: false, enabled: false },
  { id: 'server-wiper', name: 'Server Wiper', description: 'Automated wipe scheduling with game-specific map/data presets', category: 'Management', v1Compat: true, v2Compat: true, enabled: false },
  { id: 'node-status', name: 'Node Status', description: 'Real-time public and private node health & telemetry page', category: 'Management', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'discord-bot', name: 'Discord Bot', description: 'Automated role syncing, status updates & webhook alerts', category: 'Management', v1Compat: true, v2Compat: true, enabled: false },
  { id: 'ads-layout', name: 'Ads Layout', description: 'Admin-managed, script-free sponsored banner, sidebar, and footer placements', category: 'Management', v1Compat: true, v2Compat: false, enabled: false },
  { id: 'fastdl', name: 'FastDL Manager', description: 'Distributed Fast Download (FastDL) asset syncing', category: 'Management', v1Compat: true, v2Compat: true, enabled: false },
  { id: 'wings-agent', name: 'Wings Agent', description: 'Companion node agent for live telemetry, firewall & radar', category: 'Management', v1Compat: true, v2Compat: true, enabled: true },
  // Network (1)
  { id: 'reverse-proxy', name: 'Reverse Proxy', description: 'Create and manage NGINX reverse proxies for allocations', category: 'Network', v1Compat: true, v2Compat: true, enabled: false },
  // Security (4)
  { id: 'demo-mode', name: 'Demo Mode', description: 'Restricted read-only demonstration mode for showcase panels', category: 'Security', v1Compat: true, v2Compat: true, enabled: false },
  { id: 'cloudflare-turnstile', name: 'Cloudflare Turnstile', description: 'Privacy-preserving Cloudflare Turnstile captcha integration', category: 'Security', v1Compat: true, v2Compat: true, enabled: false },
  { id: 'network-statistics', name: 'Network Statistics', description: 'Live per-server receive/transmit rates from the panel resource stream with a short in-session history graph', category: 'Security', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'firewall-manager', name: 'Firewall Manager', description: 'Manage server-scoped nftables firewall rules', category: 'Security', v1Compat: true, v2Compat: true, enabled: false },
  // Special (3)
  { id: 'custom-mod-manager', name: 'Custom Mod Manager', description: 'Install prebuilt server templates directly onto a server', category: 'Special', v1Compat: true, v2Compat: true, enabled: false },
  { id: 'github-source-control', name: 'GitHub Source Control', description: 'Repository import, branches, commits & diffs inside File Manager', category: 'Special', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'radar', name: 'Radar', description: 'Server network and file security monitoring via Wings Agent', category: 'Special', v1Compat: true, v2Compat: true, enabled: false },
  // User Experience (4)
  { id: 'system-notifications', name: 'System Notifications', description: 'Account-scoped notification center for live server status changes', category: 'User Experience', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'language-translations', name: 'Language Translations', description: '17-locale i18n switcher and guest default language control', category: 'User Experience', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'server-sorter', name: 'Server Sorter', description: 'Server sorting, status filtering & 3-mode layout switcher', category: 'User Experience', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'site-alerts', name: 'Site Alerts', description: 'Site-wide announcement banners with CTA buttons & intervals', category: 'User Experience', v1Compat: true, v2Compat: true, enabled: true },
  // User Management (2)
  { id: 'account-info-update', name: 'Account Info Update', description: 'Enable password-verified self-service email changes in Account settings', category: 'User Management', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'user-register', name: 'User Registration', description: 'Self-service user registration page with captcha protection', category: 'User Management', v1Compat: true, v2Compat: true, enabled: false },
  // Minecraft (14)
  { id: 'minecraft-player-count', name: 'Minecraft Player Count', description: 'Query live Java Edition player count, version, MOTD, and latency from server addons', category: 'Minecraft', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'minecraft-configuration', name: 'Minecraft Configuration', description: 'Visual server.properties & paper/spigot config editor', category: 'Minecraft', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'minecraft-motd-changer', name: 'Minecraft MOTD Changer', description: 'Rich color-coded MOTD editor with live preview', category: 'Minecraft', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'minecraft-icon-changer', name: 'Minecraft Icon Changer', description: 'Upload, crop & resize 64x64 server-icon.png', category: 'Minecraft', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'minecraft-mod-installer', name: 'Minecraft Mod Installer', description: 'Search and install verified Modrinth mod releases', category: 'Minecraft', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'minecraft-modpack-installer', name: 'Minecraft Modpack Installer', description: 'One-click modpack installer with version management', category: 'Minecraft', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'minecraft-plugin-installer', name: 'Minecraft Plugin Installer', description: 'Search and install verified Modrinth plugin releases', category: 'Minecraft', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'minecraft-version-changer', name: 'Minecraft Version Changer', description: 'Switch Paper, Purpur, Fabric, Forge & Vanilla builds', category: 'Minecraft', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'minecraft-world-manager', name: 'Minecraft World Manager', description: 'Inspect, backup, reset & upload worlds', category: 'Minecraft', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'minecraft-bedrock-map-manager', name: 'Minecraft Bedrock Map Manager', description: 'Manage Minecraft Bedrock .mcworld maps', category: 'Minecraft', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'minecraft-bedrock-version-changer', name: 'Minecraft Bedrock Version Changer', description: 'Switch Minecraft Bedrock Dedicated Server versions', category: 'Minecraft', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'minecraft-bedrock-pack-installer', name: 'Minecraft Bedrock Pack Installer', description: 'Install .mcpack / .mcaddon resource & behavior packs', category: 'Minecraft', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'minecraft-bedrock-script-installer', name: 'Minecraft Bedrock Script Installer', description: 'Install and manage Bedrock behavior scripts', category: 'Minecraft', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'minecraft-votifier-tester', name: 'Minecraft Votifier Tester', description: 'Test Votifier v1/v2 vote packets against your server', category: 'Minecraft', v1Compat: true, v2Compat: true, enabled: true },
  // Ark (1)
  { id: 'ark-mod-installer', name: 'Ark Mod Installer', description: 'Install and manage ARK: Survival Evolved Steam Workshop mods', category: 'Ark', v1Compat: true, v2Compat: true, enabled: true },
  // Arma Reforger (2)
  { id: 'arma-reforger-mod-manager', name: 'Arma Reforger Mod Manager', description: 'Manage, order & sync Arma Reforger Workshop mods', category: 'Arma Reforger', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'arma-reforger-admin-tools', name: 'Arma Reforger Admin Tools', description: 'Administrative tools, bans & config editor for Arma Reforger', category: 'Arma Reforger', v1Compat: true, v2Compat: true, enabled: true },
  // FiveM (1)
  { id: 'fivem-utils', name: 'FiveM Utils', description: 'FiveM cache cleaner, build/artifact switcher, TxAdmin & DB tools', category: 'FiveM', v1Compat: true, v2Compat: true, enabled: true },
  // Hytale (2)
  { id: 'hytale-mod-installer', name: 'Hytale Mod Installer', description: 'Install and manage Hytale server mods', category: 'Hytale', v1Compat: true, v2Compat: true, enabled: true },
  { id: 'hytale-world-manager', name: 'Hytale World Manager', description: 'Manage Hytale server worlds & backups', category: 'Hytale', v1Compat: true, v2Compat: true, enabled: true },
];
