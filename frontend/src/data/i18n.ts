import { LocaleCode } from '../types/seprator';

export interface LocaleOption {
  code: LocaleCode;
  label: string;
  nativeName: string;
  rtl?: boolean;
}

export const SUPPORTED_LOCALES: LocaleOption[] = [
  { code: 'en', label: 'English', nativeName: 'English' },
  { code: 'es', label: 'Spanish', nativeName: 'Español' },
  { code: 'fr', label: 'French', nativeName: 'Français' },
  { code: 'de', label: 'German', nativeName: 'Deutsch' },
  { code: 'pt', label: 'Portuguese', nativeName: 'Português' },
  { code: 'ru', label: 'Russian', nativeName: 'Русский' },
  { code: 'cn', label: 'Chinese (Simplified)', nativeName: '简体中文' },
  { code: 'tw', label: 'Chinese (Traditional)', nativeName: '繁體中文' },
  { code: 'ja', label: 'Japanese', nativeName: '日本語' },
  { code: 'ar', label: 'Arabic', nativeName: 'العربية', rtl: true },
  { code: 'hi', label: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'hu', label: 'Hungarian', nativeName: 'Magyar' },
  { code: 'id', label: 'Indonesian', nativeName: 'Bahasa Indonesia' },
  { code: 'it', label: 'Italian', nativeName: 'Italiano' },
  { code: 'pl', label: 'Polish', nativeName: 'Polski' },
  { code: 'th', label: 'Thai', nativeName: 'ไทย' },
  { code: 'tr', label: 'Turkish', nativeName: 'Türkçe' },
];

type Dict = Record<string, string>;

const DICTIONARIES: Partial<Record<LocaleCode, Dict>> = {
  en: {
    'nav.servers': 'Dashboard',
    'nav.workspace': 'Workspace',
    'nav.themeEditor': 'Theme Editor',
    'nav.addons': 'Addon Catalog',
    'dashboard.title': 'Server Fleet',
    'dashboard.subtitle': 'Manage isolated containers across your nodes',
    'dashboard.search': 'Search servers, nodes, or allocations...',
    'dashboard.allStatuses': 'All Statuses',
    'addons.title': 'Addon Catalog',
    'addons.subtitle': '61 modular extensions across 15 categories with v1 & v2 compatibility',
    'editor.title': 'Visual Theme Editor',
    'editor.subtitle': 'Customize --seprator-* design tokens with live WCAG contrast validation',
    'workspace.title': 'Server Workspace',
    'workspace.subtitle': 'Modular widget grid with JSON preset import & export',
  },
  es: {
    'nav.servers': 'Servidores',
    'nav.workspace': 'Espacio de trabajo',
    'nav.themeEditor': 'Editor de Tema',
    'nav.addons': 'Catálogo de Addons',
    'dashboard.title': 'Flota de Servidores',
    'dashboard.subtitle': 'Administra contenedores aislados en tus nodos',
    'dashboard.search': 'Buscar servidores, nodos o direcciones...',
    'dashboard.allStatuses': 'Todos los estados',
    'addons.title': 'Catálogo de Addons',
    'addons.subtitle': '61 extensiones modulares en 15 categorías con compatibilidad v1 y v2',
    'editor.title': 'Editor Visual de Tema',
    'editor.subtitle': 'Personaliza tokens --seprator-* con validación WCAG en vivo',
    'workspace.title': 'Espacio de Trabajo',
    'workspace.subtitle': 'Cuadrícula modular de widgets con importación/exportación JSON',
  },
  fr: {
    'nav.servers': 'Serveurs',
    'nav.workspace': 'Espace de travail',
    'nav.themeEditor': 'Éditeur de Thème',
    'nav.addons': 'Catalogue d’Addons',
    'dashboard.title': 'Parc de Serveurs',
    'dashboard.subtitle': 'Gérez des conteneurs isolés sur vos nœuds',
    'dashboard.search': 'Rechercher serveurs, nœuds ou adresses...',
    'dashboard.allStatuses': 'Tous les statuts',
    'addons.title': 'Catalogue d’Addons',
    'addons.subtitle': '61 extensions modulaires dans 15 catégories (v1 & v2)',
    'editor.title': 'Éditeur Visuel de Thème',
    'editor.subtitle': 'Personnalisez les variables --seprator-* avec contrôle WCAG',
    'workspace.title': 'Espace de Travail',
    'workspace.subtitle': 'Grille de widgets modulaire avec import/export JSON',
  },
  de: {
    'nav.servers': 'Server',
    'nav.workspace': 'Arbeitsbereich',
    'nav.themeEditor': 'Theme-Editor',
    'nav.addons': 'Addon-Katalog',
    'dashboard.title': 'Server-Flotte',
    'dashboard.subtitle': 'Verwalte isolierte Container auf deinen Nodes',
    'dashboard.search': 'Server, Nodes oder Adressen suchen...',
    'dashboard.allStatuses': 'Alle Status',
    'addons.title': 'Addon-Katalog',
    'addons.subtitle': '61 modulare Erweiterungen in 15 Kategorien (v1 & v2)',
    'editor.title': 'Visueller Theme-Editor',
    'editor.subtitle': 'Passe --seprator-* Tokens mit Live-WCAG-Prüfung an',
    'workspace.title': 'Server-Arbeitsbereich',
    'workspace.subtitle': 'Modulares Widget-Raster mit JSON-Import & -Export',
  },
  ja: {
    'nav.servers': 'サーバー',
    'nav.workspace': 'ワークスペース',
    'nav.themeEditor': 'テーマエディタ',
    'nav.addons': 'アドオン一覧',
    'dashboard.title': 'サーバー一覧',
    'dashboard.subtitle': 'ノード上の分離コンテナを管理',
    'dashboard.search': 'サーバー・ノード・IPを検索...',
    'dashboard.allStatuses': 'すべて',
    'addons.title': 'アドオンカタログ',
    'addons.subtitle': '15カテゴリ・61個のモジュール拡張（v1/v2対応）',
    'editor.title': 'ビジュアルテーマエディタ',
    'editor.subtitle': 'WCAGコントラスト検証付き --seprator-* トークン編集',
    'workspace.title': 'サーバーワークスペース',
    'workspace.subtitle': 'JSONプリセット対応のモジュラーウィジェット',
  },
};

export function translate(locale: LocaleCode, key: string): string {
  return DICTIONARIES[locale]?.[key] ?? DICTIONARIES.en?.[key] ?? key;
}
