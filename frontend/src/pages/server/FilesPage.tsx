import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'react-router-dom';
import {
  Archive,
  ArrowUp,
  ChevronRight,
  Copy,
  Download,
  FileArchive,
  FileCode2,
  FilePlus,
  Folder,
  FolderInput,
  FolderOutput,
  FolderPlus,
  Home,
  Pencil,
  Redo2,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Shield,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import type { CodeEditorHandle } from '../../components/CodeEditor';

const CodeEditor = lazy(() => import('../../components/CodeEditor'));
import {
  PteroFileObject,
  chmodFile,
  compressFiles,
  copyFile,
  createDirectory,
  decompressFile,
  deleteFiles,
  getDownloadUrl,
  getFileContents,
  getUploadUrl,
  listFiles,
  renameFile,
  writeFileContents,
} from '../../api/pterodactyl';
import { ConfirmModal } from '../../components/ConfirmModal';
import { ServerShell } from '../../components/ServerShell';

const BINARY_EXTENSIONS = new Set([
  'jar', 'zip', 'tar', 'gz', 'tgz', 'bz2', 'xz', '7z', 'rar',
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'bmp',
  'exe', 'dll', 'so', 'dylib', 'bin', 'class',
  'mca', 'dat', 'nbt', 'db', 'sqlite', 'sqlite3',
  'ogg', 'mp3', 'wav', 'mp4', 'webm', 'pdf', 'woff', 'woff2', 'ttf',
]);

const DRAG_MIME = 'application/x-seprator-files';

function normalizeDir(path: string): string {
  const cleaned = path.replace(/\/+/g, '/').replace(/\/+$/, '');
  return cleaned.startsWith('/') ? cleaned || '/' : `/${cleaned}`;
}

function parentDir(path: string): string {
  const norm = normalizeDir(path);
  if (norm === '/') return '/';
  const idx = norm.lastIndexOf('/');
  return idx <= 0 ? '/' : norm.slice(0, idx);
}

function stripLeadingSlash(path: string): string {
  return path.replace(/^\/+/, '');
}

const ARCHIVE_EXTENSIONS = new Set(['zip', 'tar', 'gz', 'tgz', 'bz2', 'xz', '7z', 'rar']);

const LANG_MAP: Record<string, string> = {
  json: 'JSON',
  yml: 'YAML',
  yaml: 'YAML',
  toml: 'TOML',
  properties: 'Properties',
  ini: 'INI',
  conf: 'Config',
  cfg: 'Config',
  sh: 'Shell',
  bash: 'Shell',
  js: 'JavaScript',
  ts: 'TypeScript',
  tsx: 'TSX',
  jsx: 'JSX',
  py: 'Python',
  md: 'Markdown',
  xml: 'XML',
  html: 'HTML',
  css: 'CSS',
  sql: 'SQL',
  log: 'Log',
  txt: 'Plain Text',
};

function getExt(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx > 0 ? name.slice(idx + 1).toLowerCase() : '';
}

function isBinaryFile(file: PteroFileObject): boolean {
  if (!file.is_file) return false;
  if (BINARY_EXTENSIONS.has(getExt(file.name))) return true;
  const mime = (file.mimetype || '').toLowerCase();
  if (mime.startsWith('image/') || mime.startsWith('audio/') || mime.startsWith('video/')) return true;
  if (mime === 'application/java-archive' || mime === 'application/zip' || mime === 'application/x-tar') return true;
  return false;
}

function isArchiveFile(name: string): boolean {
  if (name.toLowerCase().endsWith('.tar.gz')) return true;
  return ARCHIVE_EXTENSIONS.has(getExt(name));
}

function detectLanguage(path: string): string {
  const base = path.split('/').pop() || path;
  return LANG_MAP[getExt(base)] ?? 'Plain Text';
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function joinPath(dir: string, name: string): string {
  const cleanDir = dir === '/' ? '' : dir.replace(/\/+$/, '');
  return `${cleanDir}/${name}`;
}

function describeSelection(items: PteroFileObject[]): string {
  let folders = 0;
  let archives = 0;
  let otherFiles = 0;
  for (const item of items) {
    if (!item.is_file) folders += 1;
    else if (isArchiveFile(item.name)) archives += 1;
    else otherFiles += 1;
  }
  const parts: string[] = [];
  if (folders) parts.push(`${folders} ${folders === 1 ? 'folder' : 'folders'}`);
  if (archives) parts.push(`${archives} ${archives === 1 ? 'archive' : 'archives'}`);
  if (otherFiles) parts.push(`${otherFiles} ${otherFiles === 1 ? 'file' : 'files'}`);
  return parts.join(', ');
}

export const FilesPage: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const [directory, setDirectory] = useState('/');
  const [files, setFiles] = useState<PteroFileObject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());

  // Toolbar creation modal
  const [createMode, setCreateMode] = useState<'folder' | 'file' | null>(null);
  const [createName, setCreateName] = useState('');
  const [creating, setCreating] = useState(false);

  // Upload state
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  // Row modals (rename/move & chmod)
  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [chmodTarget, setChmodTarget] = useState<PteroFileObject | null>(null);
  const [chmodValue, setChmodValue] = useState('0644');
  const [actionBusy, setActionBusy] = useState(false);

  // Bulk / single delete confirm
  const [deleteTargets, setDeleteTargets] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);

  // Drag-and-drop move state
  const [draggingNames, setDraggingNames] = useState<string[]>([]);
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  // Smart Move modal
  const [moveTargets, setMoveTargets] = useState<string[]>([]);
  const [moveBrowseDir, setMoveBrowseDir] = useState('/');
  const [moveDestInput, setMoveDestInput] = useState('/');
  const [moveFolders, setMoveFolders] = useState<PteroFileObject[]>([]);
  const [loadingMoveFolders, setLoadingMoveFolders] = useState(false);
  const [moving, setMoving] = useState(false);

  // Code editor modal
  const [editingFile, setEditingFile] = useState<string | null>(null);
  const [editorFilenameDraft, setEditorFilenameDraft] = useState('');
  const [editingFilename, setEditingFilename] = useState(false);
  const [initialContent, setInitialContent] = useState('');
  const [fileContent, setFileContent] = useState('');
  const [loadingFile, setLoadingFile] = useState(false);
  const [savingFile, setSavingFile] = useState(false);
  const [editorFontSize, setEditorFontSize] = useState<number>(() => {
    const raw = Number(localStorage.getItem('seprator:editor-font-size'));
    return Number.isFinite(raw) && raw >= 11 && raw <= 22 ? raw : 14;
  });
  const [editorWordWrap, setEditorWordWrap] = useState<boolean>(
    () => localStorage.getItem('seprator:editor-word-wrap') === '1'
  );
  const editorRef = useRef<CodeEditorHandle>(null);

  const loadDirectory = useCallback(
    async (dir: string) => {
      if (!id) return;
      setLoading(true);
      setError(null);
      try {
        const items = await listFiles(id, dir);
        const sorted = [...items].sort((a, b) => {
          if (a.is_file !== b.is_file) return a.is_file ? 1 : -1;
          return a.name.localeCompare(b.name);
        });
        setFiles(sorted);
        setSelected(new Set());
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to list files');
      } finally {
        setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    loadDirectory(directory);
  }, [directory, loadDirectory]);

  const anyModalOpen = Boolean(
    editingFile || createMode || renameTarget || chmodTarget || moveTargets.length > 0
  );
  useEffect(() => {
    if (!anyModalOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [anyModalOpen]);

  const segments = useMemo(() => directory.split('/').filter(Boolean), [directory]);

  const filteredFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? files.filter((f) => f.name.toLowerCase().includes(q)) : files;
  }, [files, search]);

  const selectedItems = useMemo(
    () => files.filter((f) => selected.has(f.name)),
    [files, selected]
  );

  const singleSelected = selectedItems.length === 1 ? selectedItems[0] : null;
  const singleIsArchive = Boolean(singleSelected?.is_file && isArchiveFile(singleSelected.name));
  const singleIsFile = Boolean(singleSelected?.is_file);

  const allFilteredSelected =
    filteredFiles.length > 0 && filteredFiles.every((f) => selected.has(f.name));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filteredFiles.map((f) => f.name)));
    }
  };

  const toggleOne = (name: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const openEditor = async (targetPath: string, initialText?: string) => {
    const base = targetPath.split('/').pop() || targetPath;
    setEditingFile(targetPath);
    setEditorFilenameDraft(base);
    setEditingFilename(false);
    setError(null);
    if (initialText !== undefined) {
      setInitialContent(initialText);
      setFileContent(initialText);
      setLoadingFile(false);
      return;
    }
    setLoadingFile(true);
    try {
      const content = await getFileContents(id, targetPath);
      setInitialContent(content);
      setFileContent(content);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to read file');
      setEditingFile(null);
    } finally {
      setLoadingFile(false);
    }
  };

  const handleRowClick = async (item: PteroFileObject) => {
    if (!item.is_file) {
      setDirectory(joinPath(directory, item.name));
      return;
    }
    if (isBinaryFile(item)) return;
    await openEditor(joinPath(directory, item.name));
  };

  const handleSaveFile = useCallback(async (): Promise<boolean> => {
    if (!editingFile || savingFile || loadingFile) return false;
    setSavingFile(true);
    setError(null);
    try {
      let activePath = editingFile;
      if (fileContent !== initialContent || editorFilenameDraft.trim() === '') {
        await writeFileContents(id, activePath, fileContent);
      }
      const currentBase = activePath.split('/').pop() || '';
      const nextBase = editorFilenameDraft.trim();
      if (nextBase && nextBase !== currentBase) {
        const dirOfFile = parentDir(activePath);
        await renameFile(id, dirOfFile, currentBase, nextBase);
        activePath = joinPath(dirOfFile, nextBase);
        setEditingFile(activePath);
        setEditorFilenameDraft(nextBase);
      }
      setEditingFilename(false);
      setInitialContent(fileContent);
      await loadDirectory(directory);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save file');
      return false;
    } finally {
      setSavingFile(false);
    }
  }, [directory, editingFile, editorFilenameDraft, fileContent, id, initialContent, loadDirectory, loadingFile, savingFile]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = createName.trim();
    if (!trimmed || !createMode) return;
    setCreating(true);
    setError(null);
    try {
      if (createMode === 'folder') {
        await createDirectory(id, directory, trimmed);
        setCreateMode(null);
        setCreateName('');
        await loadDirectory(directory);
      } else {
        const targetPath = joinPath(directory, trimmed);
        await writeFileContents(id, targetPath, '');
        setCreateMode(null);
        setCreateName('');
        await loadDirectory(directory);
        await openEditor(targetPath, '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to create ${createMode}`);
    } finally {
      setCreating(false);
    }
  };

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      const baseUrl = await getUploadUrl(id);
      const sep = baseUrl.includes('?') ? '&' : '?';
      const uploadTarget = `${baseUrl}${sep}directory=${encodeURIComponent(directory)}`;
      const form = new FormData();
      Array.from(fileList).forEach((f) => form.append('files', f));
      const res = await fetch(uploadTarget, { method: 'POST', body: form });
      if (!res.ok) throw new Error(`Upload failed (HTTP ${res.status})`);
      await loadDirectory(directory);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload files');
    } finally {
      setUploading(false);
      if (uploadInputRef.current) uploadInputRef.current.value = '';
    }
  };

  const handleDownload = async (name: string) => {
    setError(null);
    try {
      const url = await getDownloadUrl(id, joinPath(directory, name));
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to get download URL');
    }
  };

  const handleCopy = async (name: string) => {
    setActionBusy(true);
    setError(null);
    try {
      await copyFile(id, joinPath(directory, name));
      await loadDirectory(directory);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to duplicate file');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCompress = async (names: string[]) => {
    if (names.length === 0) return;
    setActionBusy(true);
    setError(null);
    try {
      await compressFiles(id, directory, names);
      await loadDirectory(directory);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to compress files');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDecompress = async (name: string) => {
    setActionBusy(true);
    setError(null);
    try {
      await decompressFile(id, directory, name);
      await loadDirectory(directory);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to extract archive');
    } finally {
      setActionBusy(false);
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameValue.trim() || renameValue.trim() === renameTarget) {
      setRenameTarget(null);
      return;
    }
    setActionBusy(true);
    setError(null);
    try {
      await renameFile(id, directory, renameTarget, renameValue.trim());
      setRenameTarget(null);
      await loadDirectory(directory);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rename/move item');
    } finally {
      setActionBusy(false);
    }
  };

  const handleChmodSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chmodTarget || !chmodValue.trim()) return;
    setActionBusy(true);
    setError(null);
    try {
      await chmodFile(id, directory, chmodTarget.name, chmodValue.trim());
      setChmodTarget(null);
      await loadDirectory(directory);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update permissions');
    } finally {
      setActionBusy(false);
    }
  };

  const moveItems = useCallback(
    async (sourceDir: string, rawTargetDir: string, names: string[]) => {
      if (names.length === 0) return;
      const src = normalizeDir(sourceDir);
      const dst = normalizeDir(rawTargetDir);
      if (src === dst) return;

      for (const name of names) {
        const itemPath = normalizeDir(joinPath(src, name));
        if (dst === itemPath || dst.startsWith(`${itemPath}/`)) {
          setError(`Cannot move "${name}" into itself.`);
          return;
        }
      }

      setActionBusy(true);
      setMoving(true);
      setError(null);
      try {
        await Promise.all(
          names.map((name) =>
            renameFile(
              id,
              '/',
              stripLeadingSlash(joinPath(src, name)),
              stripLeadingSlash(joinPath(dst, name))
            )
          )
        );
        setMoveTargets([]);
        await loadDirectory(directory);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to move item(s)');
      } finally {
        setActionBusy(false);
        setMoving(false);
      }
    },
    [directory, id, loadDirectory]
  );

  const loadMoveFolders = useCallback(
    async (dir: string) => {
      if (!id) return;
      const norm = normalizeDir(dir);
      setLoadingMoveFolders(true);
      try {
        const items = await listFiles(id, norm);
        setMoveFolders(items.filter((i) => !i.is_file).sort((a, b) => a.name.localeCompare(b.name)));
      } catch {
        setMoveFolders([]);
      } finally {
        setLoadingMoveFolders(false);
      }
    },
    [id]
  );

  const openMoveModal = (names: string[]) => {
    if (names.length === 0) return;
    setMoveTargets(names);
    setMoveBrowseDir(directory);
    setMoveDestInput(directory);
    loadMoveFolders(directory);
  };

  const handleInternalDrop = (e: React.DragEvent, targetDir: string) => {
    if (!e.dataTransfer.types.includes(DRAG_MIME)) return;
    e.preventDefault();
    e.stopPropagation();
    setDropTarget(null);
    setDraggingNames([]);
    try {
      const raw = e.dataTransfer.getData(DRAG_MIME);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { root?: string; names?: string[] };
      if (parsed.root && Array.isArray(parsed.names) && parsed.names.length > 0) {
        moveItems(parsed.root, targetDir, parsed.names);
      }
    } catch {
      // Ignore malformed drag payload
    }
  };

  const handleConfirmDelete = async () => {
    if (deleteTargets.length === 0) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteFiles(id, directory, deleteTargets);
      setDeleteTargets([]);
      await loadDirectory(directory);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete item(s)');
    } finally {
      setDeleting(false);
    }
  };

  const updateEditorFontSize = (delta: number) => {
    setEditorFontSize((prev) => {
      const next = Math.min(22, Math.max(11, prev + delta));
      localStorage.setItem('seprator:editor-font-size', String(next));
      return next;
    });
  };

  const toggleEditorWordWrap = () => {
    setEditorWordWrap((prev) => {
      const next = !prev;
      localStorage.setItem('seprator:editor-word-wrap', next ? '1' : '0');
      return next;
    });
  };

  const currentEditorBase = editingFile ? editingFile.split('/').pop() || '' : '';
  const isFilenameDirty = Boolean(
    editingFile && editorFilenameDraft.trim() && editorFilenameDraft.trim() !== currentEditorBase
  );
  const isDirty = fileContent !== initialContent || isFilenameDirty;

  return (
    <ServerShell sectionTitle="Files">
      {() => (
        <div
          className="space-y-4 pb-20 seprator-fade-up"
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes(DRAG_MIME)) return;
            if (e.dataTransfer.types.includes('Files')) {
              e.preventDefault();
              setDragOver(true);
            }
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target) setDragOver(false);
          }}
          onDrop={(e) => {
            if (e.dataTransfer.types.includes(DRAG_MIME)) return;
            e.preventDefault();
            setDragOver(false);
            handleUploadFiles(e.dataTransfer.files);
          }}
        >
          {/* Toolbar */}
          <div className="seprator-glass space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setDirectory('/')}
                  onDragOver={(e) => {
                    if (!e.dataTransfer.types.includes(DRAG_MIME) || directory === '/') return;
                    e.preventDefault();
                    setDropTarget('breadcrumb:/');
                  }}
                  onDragLeave={() => setDropTarget((p) => (p === 'breadcrumb:/' ? null : p))}
                  onDrop={(e) => handleInternalDrop(e, '/')}
                  className={`seprator-btn inline-flex items-center gap-1 rounded-md border px-2 py-1 text-seprator-text transition-colors ${
                    dropTarget === 'breadcrumb:/'
                      ? 'border-seprator-primary bg-seprator-primary/20 ring-2 ring-seprator-primary/30'
                      : 'border-seprator-border bg-seprator-surface hover:border-seprator-primary'
                  }`}
                >
                  <Home className="h-3.5 w-3.5" />
                  <span>/home/container</span>
                </button>
                {segments.map((seg, idx) => {
                  const target = `/${segments.slice(0, idx + 1).join('/')}`;
                  const dropKey = `breadcrumb:${target}`;
                  const isCurrent = target === directory;
                  return (
                    <React.Fragment key={target}>
                      <ChevronRight className="h-3.5 w-3.5 text-seprator-subtle" />
                      <button
                        type="button"
                        onClick={() => setDirectory(target)}
                        onDragOver={(e) => {
                          if (!e.dataTransfer.types.includes(DRAG_MIME) || isCurrent) return;
                          e.preventDefault();
                          setDropTarget(dropKey);
                        }}
                        onDragLeave={() => setDropTarget((p) => (p === dropKey ? null : p))}
                        onDrop={(e) => handleInternalDrop(e, target)}
                        className={`seprator-btn rounded-md px-2 py-1 font-mono transition-colors ${
                          dropTarget === dropKey
                            ? 'bg-seprator-primary/25 text-seprator-text ring-2 ring-seprator-primary/40'
                            : 'text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text'
                        }`}
                      >
                        {seg}
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCreateMode('file');
                    setCreateName('');
                  }}
                  className="seprator-btn inline-flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface px-3 py-1.5 text-xs font-medium text-seprator-text hover:border-seprator-primary"
                >
                  <FilePlus className="h-3.5 w-3.5 text-seprator-primary" />
                  <span>New File</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreateMode('folder');
                    setCreateName('');
                  }}
                  className="seprator-btn inline-flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface px-3 py-1.5 text-xs font-medium text-seprator-text hover:border-seprator-primary"
                >
                  <FolderPlus className="h-3.5 w-3.5 text-seprator-cyan" />
                  <span>New Folder</span>
                </button>
                <input
                  ref={uploadInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => handleUploadFiles(e.target.files)}
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => uploadInputRef.current?.click()}
                  className="seprator-btn inline-flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface px-3 py-1.5 text-xs font-medium text-seprator-text hover:border-seprator-primary disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5 text-emerald-400" />
                  <span>{uploading ? 'Uploading...' : 'Upload'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => loadDirectory(directory)}
                  className="seprator-btn inline-flex items-center gap-1.5 rounded-lg bg-seprator-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-seprator-primary-hover"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            <div className="seprator-input flex items-center gap-2.5">
              <Search className="h-4 w-4 shrink-0 text-seprator-subtle" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter files and folders..."
                className="min-w-0 flex-1 bg-transparent text-inherit placeholder:text-seprator-subtle focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <div className="seprator-glass border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
              {error}
            </div>
          )}

          {/* File Table */}
          <div
            className={`seprator-glass overflow-hidden transition-colors ${
              dragOver ? 'border-seprator-primary ring-2 ring-seprator-primary/30' : ''
            }`}
          >
            {loading ? (
              <div className="divide-y divide-seprator-border">
                {Array.from({ length: 7 }, (_, i) => (
                  <div key={i} className="flex items-center gap-3 px-4 py-3 animate-pulse">
                    <div className="h-4 w-4 rounded bg-seprator-surface" />
                    <div className="h-4 w-4 rounded bg-seprator-surface" />
                    <div className="h-3.5 flex-1 max-w-[260px] rounded bg-seprator-surface" />
                    <div className="ml-auto hidden h-3 w-16 rounded bg-seprator-surface sm:block" />
                    <div className="hidden h-3 w-28 rounded bg-seprator-surface md:block" />
                  </div>
                ))}
              </div>
            ) : filteredFiles.length === 0 ? (
              <div className="p-10 text-center text-xs text-seprator-muted">
                {search ? 'No matching files or folders.' : 'This directory is empty. Drop files here to upload.'}
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-3 border-b border-seprator-border bg-seprator-surface/40 px-4 py-2 text-[11px] font-medium text-seprator-muted">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAll}
                    aria-label="Select all"
                    className="seprator-checkbox"
                  />
                  <span className="flex-1">Name & Capability</span>
                  <span className="hidden w-20 text-right sm:inline">Size</span>
                  <span className="hidden w-40 text-right md:inline">Modified</span>
                  <span className="w-40 text-right">Actions</span>
                </div>

                <div className="divide-y divide-seprator-border">
                  {directory !== '/' && draggingNames.length > 0 && (
                    <div
                      onDragOver={(e) => {
                        if (!e.dataTransfer.types.includes(DRAG_MIME)) return;
                        e.preventDefault();
                        setDropTarget('parent-up');
                      }}
                      onDragLeave={() => setDropTarget((p) => (p === 'parent-up' ? null : p))}
                      onDrop={(e) => handleInternalDrop(e, parentDir(directory))}
                      className={`flex items-center gap-2.5 px-4 py-2.5 text-xs font-medium transition-colors ${
                        dropTarget === 'parent-up'
                          ? 'bg-seprator-primary/20 text-seprator-text ring-1 ring-inset ring-seprator-primary'
                          : 'bg-seprator-surface/35 text-seprator-cyan'
                      }`}
                    >
                      <ArrowUp className="h-4 w-4 shrink-0" />
                      <span>Drop here to move up to {parentDir(directory)}</span>
                    </div>
                  )}
                  {filteredFiles.map((item) => {
                    const binary = isBinaryFile(item);
                    const archive = item.is_file && isArchiveFile(item.name);
                    const capabilityLabel = !item.is_file
                      ? 'Folder'
                      : archive
                        ? 'Archive • Extractable'
                        : binary
                          ? 'Binary • Read-only'
                          : 'Editable';
                    const folderDropKey = `folder:${item.name}`;
                    const canDropHere = !item.is_file && !draggingNames.includes(item.name);

                    return (
                      <div
                        key={item.name}
                        draggable
                        onDragStart={(e) => {
                          const names = selected.has(item.name) ? Array.from(selected) : [item.name];
                          setDraggingNames(names);
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData(DRAG_MIME, JSON.stringify({ root: directory, names }));
                        }}
                        onDragEnd={() => {
                          setDraggingNames([]);
                          setDropTarget(null);
                        }}
                        onDragOver={(e) => {
                          if (!canDropHere || !e.dataTransfer.types.includes(DRAG_MIME)) return;
                          e.preventDefault();
                          setDropTarget(folderDropKey);
                        }}
                        onDragLeave={() => setDropTarget((p) => (p === folderDropKey ? null : p))}
                        onDrop={(e) => {
                          if (!canDropHere) return;
                          handleInternalDrop(e, joinPath(directory, item.name));
                        }}
                        className={`group flex items-center gap-3 px-4 py-2.5 text-xs transition-colors ${
                          dropTarget === folderDropKey
                            ? 'bg-seprator-primary/20 ring-1 ring-inset ring-seprator-primary'
                            : 'hover:bg-seprator-surface/50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={selected.has(item.name)}
                          onChange={() => toggleOne(item.name)}
                          aria-label={`Select ${item.name}`}
                          className="seprator-checkbox"
                        />

                        <button
                          type="button"
                          onClick={() => handleRowClick(item)}
                          className={`flex min-w-0 flex-1 items-center gap-2.5 text-left ${
                            binary ? 'cursor-default' : 'cursor-pointer'
                          }`}
                        >
                          {!item.is_file ? (
                            <Folder className="h-4 w-4 shrink-0 text-seprator-cyan" />
                          ) : archive ? (
                            <FileArchive className="h-4 w-4 shrink-0 text-amber-400" />
                          ) : (
                            <FileCode2 className="h-4 w-4 shrink-0 text-seprator-muted" />
                          )}
                          <span className="truncate font-mono text-seprator-text">{item.name}</span>
                          <span
                            className={`hidden shrink-0 rounded border px-1.5 py-0.5 text-[10px] sm:inline-block ${
                              !item.is_file
                                ? 'border-cyan-400/25 bg-cyan-500/10 text-cyan-300'
                                : archive
                                  ? 'border-amber-400/25 bg-amber-500/10 text-amber-300'
                                  : binary
                                    ? 'border-seprator-border bg-seprator-surface text-seprator-subtle'
                                    : 'border-indigo-400/25 bg-indigo-500/10 text-indigo-300'
                            }`}
                          >
                            {capabilityLabel}
                          </span>
                        </button>

                        <span className="hidden w-20 text-right tabular-nums text-[11px] text-seprator-muted sm:inline">
                          {item.is_file ? formatBytes(item.size) : '—'}
                        </span>
                        <span className="hidden w-40 truncate text-right text-[11px] text-seprator-muted md:inline">
                          {item.modified_at ? new Date(item.modified_at).toLocaleString() : ''}
                        </span>

                        <div className="flex w-40 items-center justify-end gap-0.5 opacity-70 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                          {item.is_file && !binary && (
                            <button
                              type="button"
                              onClick={() => openEditor(joinPath(directory, item.name))}
                              title="Edit"
                              className="rounded p-1 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text"
                            >
                              <FileCode2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {archive && (
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() => handleDecompress(item.name)}
                              title="Extract"
                              className="rounded p-1 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-cyan"
                            >
                              <FolderOutput className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => handleCompress([item.name])}
                            title="Archive"
                            className="rounded p-1 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-cyan"
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openMoveModal([item.name])}
                            title="Move"
                            className="rounded p-1 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-cyan"
                          >
                            <FolderInput className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRenameTarget(item.name);
                              setRenameValue(item.name);
                            }}
                            title="Rename / Move"
                            className="rounded p-1 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {item.is_file && (
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() => handleCopy(item.name)}
                              title="Duplicate"
                              className="rounded p-1 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setChmodTarget(item);
                              setChmodValue(item.mode_bits || '0644');
                            }}
                            title="Permissions"
                            className="rounded p-1 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-text"
                          >
                            <Shield className="h-3.5 w-3.5" />
                          </button>
                          {item.is_file && (
                            <button
                              type="button"
                              onClick={() => handleDownload(item.name)}
                              title="Download"
                              className="rounded p-1 text-seprator-muted hover:bg-seprator-surface hover:text-seprator-cyan"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteTargets([item.name])}
                            title="Delete"
                            className="rounded p-1 text-seprator-muted hover:bg-red-500/15 hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Floating Selection Action Bar (Portal) */}
          {selectedItems.length > 0 &&
            createPortal(
              <div className="fixed bottom-5 left-1/2 z-40 w-[calc(100%-2rem)] max-w-4xl -translate-x-1/2">
                <div className="seprator-glass flex flex-wrap items-center justify-between gap-3 border-seprator-primary/40 px-4 py-3 shadow-2xl">
                  <div className="flex items-center gap-3 text-xs">
                    <span className="rounded-full bg-seprator-primary/20 px-2.5 py-0.5 font-semibold text-seprator-primary">
                      {selectedItems.length} selected
                    </span>
                    <span className="text-seprator-muted">{describeSelection(selectedItems)}</span>
                    <button
                      type="button"
                      onClick={() => setSelected(new Set())}
                      title="Clear selection"
                      className="text-[11px] font-medium text-seprator-subtle underline hover:text-seprator-text"
                    >
                      Clear
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {singleIsArchive && singleSelected && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleDecompress(singleSelected.name)}
                        title="Extract archive into current directory"
                        className="seprator-btn inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
                      >
                        <FolderOutput className="h-3.5 w-3.5" />
                        <span>Extract</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => openMoveModal(selectedItems.map((i) => i.name))}
                      title="Move selected item(s) to another folder"
                      className="seprator-btn inline-flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface px-2.5 py-1.5 text-xs font-medium text-seprator-text hover:border-seprator-primary disabled:opacity-50"
                    >
                      <FolderInput className="h-3.5 w-3.5 text-seprator-cyan" />
                      <span>Move</span>
                    </button>

                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleCompress(selectedItems.map((i) => i.name))}
                      title="Compress selected items into a .tar.gz archive"
                      className="seprator-btn inline-flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface px-2.5 py-1.5 text-xs font-medium text-seprator-text hover:border-seprator-primary disabled:opacity-50"
                    >
                      <Archive className="h-3.5 w-3.5 text-seprator-cyan" />
                      <span>Archive</span>
                    </button>

                    {singleSelected && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setRenameTarget(singleSelected.name);
                            setRenameValue(singleSelected.name);
                          }}
                          title="Rename or move to another path"
                          className="seprator-btn inline-flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface px-2.5 py-1.5 text-xs font-medium text-seprator-text hover:border-seprator-primary"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Rename / Move</span>
                        </button>

                        {singleIsFile && (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => handleCopy(singleSelected.name)}
                            title="Create a duplicate copy of this file"
                            className="seprator-btn inline-flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface px-2.5 py-1.5 text-xs font-medium text-seprator-text hover:border-seprator-primary disabled:opacity-50"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            <span>Duplicate</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setChmodTarget(singleSelected);
                            setChmodValue(singleSelected.mode_bits || '0644');
                          }}
                          title="Change UNIX file permissions (chmod)"
                          className="seprator-btn inline-flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface px-2.5 py-1.5 text-xs font-medium text-seprator-text hover:border-seprator-primary"
                        >
                          <Shield className="h-3.5 w-3.5" />
                          <span>Permissions</span>
                        </button>

                        {singleIsFile && (
                          <button
                            type="button"
                            onClick={() => handleDownload(singleSelected.name)}
                            title="Download this file"
                            className="seprator-btn inline-flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface px-2.5 py-1.5 text-xs font-medium text-seprator-text hover:border-seprator-primary"
                          >
                            <Download className="h-3.5 w-3.5 text-seprator-cyan" />
                            <span>Download</span>
                          </button>
                        )}
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => setDeleteTargets(selectedItems.map((i) => i.name))}
                      title="Delete selected item(s)"
                      className="seprator-btn inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/15 px-2.5 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/25"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </div>,
              document.body
            )}

          {/* New File / New Folder Modal (Portal) */}
          {createMode &&
            createPortal(
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
                <form
                  onSubmit={handleCreateSubmit}
                  className="seprator-glass w-[calc(100%-2rem)] max-w-md space-y-4 p-5"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-seprator-text">
                      {createMode === 'folder' ? 'Create New Folder' : 'Create New File'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setCreateMode(null)}
                      className="text-seprator-muted hover:text-seprator-text"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={createName}
                    onChange={(e) => setCreateName(e.target.value)}
                    placeholder={
                      createMode === 'folder' ? 'Folder name (e.g. plugins)' : 'File name (e.g. server.properties)'
                    }
                    className="seprator-input w-full font-mono"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setCreateMode(null)}
                      className="seprator-btn rounded-lg border border-seprator-border bg-seprator-surface px-3 py-2 text-xs text-seprator-muted"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={creating || !createName.trim()}
                      className="seprator-btn inline-flex items-center gap-1.5 rounded-lg bg-seprator-primary px-4 py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
                    >
                      <span>{creating ? 'Creating...' : createMode === 'folder' ? 'Create Folder' : 'Create & Edit'}</span>
                    </button>
                  </div>
                </form>
              </div>,
              document.body
            )}

          {/* Centered Code Editor Modal (Portal) */}
          {editingFile &&
            createPortal(
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
                <div className="seprator-glass flex h-[85vh] w-[calc(100%-2rem)] max-w-5xl flex-col overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-seprator-border px-4 py-3">
                    <div className="flex min-w-0 items-center gap-2">
                      {editingFilename ? (
                        <input
                          type="text"
                          autoFocus
                          value={editorFilenameDraft}
                          onChange={(e) => setEditorFilenameDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              setEditingFilename(false);
                            } else if (e.key === 'Escape') {
                              setEditorFilenameDraft(currentEditorBase);
                              setEditingFilename(false);
                            }
                          }}
                          onBlur={() => setEditingFilename(false)}
                          className="seprator-input min-w-[180px] py-0.5 font-mono text-xs"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => setEditingFilename(true)}
                          title="Click to rename file"
                          className="inline-flex min-w-0 items-center gap-1.5 rounded px-1.5 py-0.5 font-mono text-xs font-semibold text-seprator-text hover:bg-seprator-surface"
                        >
                          <span className="truncate">
                            {joinPath(parentDir(editingFile), editorFilenameDraft.trim() || currentEditorBase)}
                          </span>
                          <Pencil className="h-3 w-3 shrink-0 text-seprator-subtle" />
                        </button>
                      )}
                      <span className="rounded border border-seprator-border bg-seprator-surface px-2 py-0.5 font-mono text-[10px] text-seprator-cyan">
                        {detectLanguage(editorFilenameDraft.trim() || editingFile)}
                      </span>
                      {isDirty && (
                        <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                          Unsaved
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={loadingFile}
                        onClick={() => editorRef.current?.undo()}
                        title="Undo (Ctrl+Z)"
                        className="seprator-btn rounded-lg border border-seprator-border bg-seprator-surface p-1.5 text-seprator-muted hover:border-seprator-primary hover:text-seprator-text disabled:opacity-50"
                      >
                        <Undo2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={loadingFile}
                        onClick={() => editorRef.current?.redo()}
                        title="Redo (Ctrl+Y)"
                        className="seprator-btn rounded-lg border border-seprator-border bg-seprator-surface p-1.5 text-seprator-muted hover:border-seprator-primary hover:text-seprator-text disabled:opacity-50"
                      >
                        <Redo2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={loadingFile || !isDirty}
                        onClick={() => {
                          setFileContent(initialContent);
                          setEditorFilenameDraft(currentEditorBase);
                          setEditingFilename(false);
                        }}
                        title="Revert to last saved state"
                        className="seprator-btn inline-flex items-center gap-1 rounded-lg border border-seprator-border bg-seprator-surface px-2 py-1 text-[11px] font-medium text-seprator-muted hover:border-seprator-primary hover:text-seprator-text disabled:opacity-40"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Revert</span>
                      </button>
                      <div className="inline-flex items-center rounded-lg border border-seprator-border bg-seprator-surface text-[11px]">
                        <button
                          type="button"
                          onClick={() => updateEditorFontSize(-1)}
                          title="Decrease font size"
                          className="px-2 py-1 text-seprator-muted hover:text-seprator-text"
                        >
                          -
                        </button>
                        <span className="border-x border-seprator-border px-2 py-1 font-mono text-seprator-text tabular-nums">
                          {editorFontSize}px
                        </span>
                        <button
                          type="button"
                          onClick={() => updateEditorFontSize(1)}
                          title="Increase font size"
                          className="px-2 py-1 text-seprator-muted hover:text-seprator-text"
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={toggleEditorWordWrap}
                        title="Toggle word wrap"
                        className={`seprator-btn rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                          editorWordWrap
                            ? 'border-seprator-primary bg-seprator-primary/20 text-seprator-text'
                            : 'border-seprator-border bg-seprator-surface text-seprator-muted hover:text-seprator-text'
                        }`}
                      >
                        Wrap
                      </button>
                      <button
                        type="button"
                        disabled={loadingFile}
                        onClick={() => editorRef.current?.openSearch()}
                        title="Find & Replace (Ctrl+F / Ctrl+H)"
                        className="seprator-btn inline-flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface px-2.5 py-1 text-[11px] font-medium text-seprator-text hover:border-seprator-primary disabled:opacity-50"
                      >
                        <Search className="h-3 w-3 text-seprator-cyan" />
                        <span>Find &amp; Replace</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingFile(null)}
                        className="rounded-md p-1 text-seprator-muted hover:text-seprator-text"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="relative flex-1 overflow-hidden bg-seprator-surface/40">
                    {loadingFile ? (
                      <div className="space-y-3 p-5 animate-pulse">
                        {Array.from({ length: 12 }, (_, i) => (
                          <div key={i} className="h-3.5 rounded bg-seprator-surface" style={{ width: `${55 + ((i * 17) % 40)}%` }} />
                        ))}
                      </div>
                    ) : (
                      <Suspense
                        fallback={
                          <div className="space-y-3 p-5 animate-pulse">
                            {Array.from({ length: 12 }, (_, i) => (
                              <div key={i} className="h-3.5 rounded bg-seprator-surface" style={{ width: `${55 + ((i * 17) % 40)}%` }} />
                            ))}
                          </div>
                        }
                      >
                        <CodeEditor
                          ref={editorRef}
                          value={fileContent}
                          filename={editorFilenameDraft.trim() || editingFile}
                          fontSize={editorFontSize}
                          wordWrap={editorWordWrap}
                          onChange={setFileContent}
                          onSave={handleSaveFile}
                        />
                      </Suspense>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-seprator-border px-4 py-3">
                    <span className="text-[11px] text-seprator-subtle">
                      Ctrl+S to save · Ctrl+F / Ctrl+H to find &amp; replace
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingFile(null)}
                        className="seprator-btn rounded-lg border border-seprator-border bg-seprator-surface px-3 py-1.5 text-xs text-seprator-muted hover:text-seprator-text"
                      >
                        Close
                      </button>
                      <button
                        type="button"
                        disabled={loadingFile || savingFile}
                        onClick={async () => {
                          const ok = await handleSaveFile();
                          if (ok) setEditingFile(null);
                        }}
                        className="seprator-btn inline-flex items-center gap-1.5 rounded-lg border border-seprator-border bg-seprator-surface px-3 py-1.5 text-xs font-medium text-seprator-text hover:border-seprator-primary disabled:opacity-50"
                      >
                        <span>Save &amp; Close</span>
                      </button>
                      <button
                        type="button"
                        disabled={loadingFile || savingFile}
                        onClick={handleSaveFile}
                        className="seprator-btn inline-flex items-center gap-1.5 rounded-lg bg-seprator-primary px-4 py-1.5 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>{savingFile ? 'Saving...' : 'Save & Continue'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>,
              document.body
            )}

          {/* Rename / Move Modal (Portal) */}
          {renameTarget &&
            createPortal(
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
                <form
                  onSubmit={handleRenameSubmit}
                  className="seprator-glass w-[calc(100%-2rem)] max-w-md space-y-4 p-5"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-seprator-text">Rename / Move</h2>
                    <button
                      type="button"
                      onClick={() => setRenameTarget(null)}
                      className="text-seprator-muted hover:text-seprator-text"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="text-[11px] text-seprator-muted">
                    Enter a new name or relative path (e.g. <code className="text-seprator-cyan">../backup/{renameTarget}</code>).
                  </p>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    className="seprator-input w-full font-mono"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setRenameTarget(null)}
                      className="seprator-btn rounded-lg border border-seprator-border bg-seprator-surface px-3 py-2 text-xs text-seprator-muted"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={actionBusy}
                      className="seprator-btn rounded-lg bg-seprator-primary px-4 py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
                    >
                      Apply
                    </button>
                  </div>
                </form>
              </div>,
              document.body
            )}

          {/* Chmod Modal (Portal) */}
          {chmodTarget &&
            createPortal(
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
                <form
                  onSubmit={handleChmodSubmit}
                  className="seprator-glass w-[calc(100%-2rem)] max-w-sm space-y-4 p-5"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-seprator-text">Permissions (chmod)</h2>
                    <button
                      type="button"
                      onClick={() => setChmodTarget(null)}
                      className="text-seprator-muted hover:text-seprator-text"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="truncate font-mono text-xs text-seprator-muted">{chmodTarget.name}</p>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={chmodValue}
                    onChange={(e) => setChmodValue(e.target.value)}
                    placeholder="0644 or 0755"
                    className="seprator-input w-full font-mono"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setChmodTarget(null)}
                      className="seprator-btn rounded-lg border border-seprator-border bg-seprator-surface px-3 py-2 text-xs text-seprator-muted"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={actionBusy}
                      className="seprator-btn rounded-lg bg-seprator-primary px-4 py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
                    >
                      Update Mode
                    </button>
                  </div>
                </form>
              </div>,
              document.body
            )}

          {/* Smart Move Modal (Portal) */}
          {moveTargets.length > 0 &&
            createPortal(
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    moveItems(directory, moveDestInput, moveTargets);
                  }}
                  className="seprator-glass flex max-h-[85vh] w-[calc(100%-2rem)] max-w-lg flex-col overflow-hidden"
                >
                  <div className="flex items-center justify-between border-b border-seprator-border px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <FolderInput className="h-4 w-4 text-seprator-cyan" />
                      <h2 className="font-display text-sm font-bold text-seprator-text">
                        Move {moveTargets.length} {moveTargets.length === 1 ? 'Item' : 'Items'}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMoveTargets([])}
                      className="text-seprator-muted hover:text-seprator-text"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="space-y-3 p-5 overflow-y-auto seprator-terminal-scroll">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-seprator-muted">Destination Folder</label>
                      <input
                        type="text"
                        required
                        value={moveDestInput}
                        onChange={(e) => setMoveDestInput(e.target.value)}
                        placeholder="/plugins/backup"
                        className="seprator-input w-full font-mono"
                      />
                    </div>

                    <div className="rounded-lg border border-seprator-border bg-seprator-surface/40 overflow-hidden">
                      <div className="flex items-center justify-between border-b border-seprator-border px-3 py-2 text-[11px] text-seprator-muted">
                        <span className="truncate font-mono">{moveBrowseDir}</span>
                        {moveBrowseDir !== '/' && (
                          <button
                            type="button"
                            onClick={() => {
                              const up = parentDir(moveBrowseDir);
                              setMoveBrowseDir(up);
                              setMoveDestInput(up);
                              loadMoveFolders(up);
                            }}
                            className="inline-flex items-center gap-1 text-seprator-cyan hover:underline"
                          >
                            <ArrowUp className="h-3 w-3" /> Up
                          </button>
                        )}
                      </div>
                      {loadingMoveFolders ? (
                        <div className="space-y-2 p-3 animate-pulse">
                          <div className="h-4 w-1/2 rounded bg-seprator-surface" />
                          <div className="h-4 w-2/3 rounded bg-seprator-surface" />
                        </div>
                      ) : moveFolders.length === 0 ? (
                        <div className="p-3 text-[11px] text-seprator-subtle">No subfolders here.</div>
                      ) : (
                        <div className="max-h-40 divide-y divide-seprator-border overflow-y-auto seprator-terminal-scroll">
                          {moveFolders.map((f) => {
                            const nextPath = joinPath(moveBrowseDir, f.name);
                            const blocked = moveTargets.some(
                              (t) => normalizeDir(joinPath(directory, t)) === normalizeDir(nextPath)
                            );
                            return (
                              <button
                                key={f.name}
                                type="button"
                                disabled={blocked}
                                onClick={() => {
                                  setMoveBrowseDir(nextPath);
                                  setMoveDestInput(nextPath);
                                  loadMoveFolders(nextPath);
                                }}
                                className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-seprator-text hover:bg-seprator-surface disabled:opacity-40"
                              >
                                <Folder className="h-3.5 w-3.5 text-seprator-cyan" />
                                <span className="truncate font-mono">{f.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="space-y-1 rounded-lg border border-seprator-border bg-seprator-surface/30 p-3 text-[11px]">
                      <div className="font-semibold text-seprator-muted">Preview</div>
                      {moveTargets.slice(0, 4).map((name) => (
                        <div key={name} className="truncate font-mono text-seprator-subtle">
                          {joinPath(directory, name)} →{' '}
                          <span className="text-seprator-cyan">
                            {joinPath(normalizeDir(moveDestInput), name)}
                          </span>
                        </div>
                      ))}
                      {moveTargets.length > 4 && (
                        <div className="text-seprator-subtle">+{moveTargets.length - 4} more</div>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 border-t border-seprator-border px-5 py-3">
                    <button
                      type="button"
                      onClick={() => setMoveTargets([])}
                      className="seprator-btn rounded-lg border border-seprator-border bg-seprator-surface px-3 py-2 text-xs text-seprator-muted"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={moving || normalizeDir(moveDestInput) === normalizeDir(directory)}
                      className="seprator-btn rounded-lg bg-seprator-primary px-4 py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
                    >
                      {moving ? 'Moving...' : 'Move Here'}
                    </button>
                  </div>
                </form>
              </div>,
              document.body
            )}

          <ConfirmModal
            open={deleteTargets.length > 0}
            title={deleteTargets.length > 1 ? `Delete ${deleteTargets.length} Items` : 'Delete Item'}
            description={
              deleteTargets.length > 1
                ? `Are you sure you want to delete ${deleteTargets.length} selected items? This action cannot be undone.`
                : `Are you sure you want to delete "${deleteTargets[0] ?? ''}"? This action cannot be undone.`
            }
            confirmLabel="Delete"
            variant="danger"
            loading={deleting}
            onConfirm={handleConfirmDelete}
            onCancel={() => !deleting && setDeleteTargets([])}
          />
        </div>
      )}
    </ServerShell>
  );
};

export default FilesPage;
