import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Check, Container, PlayCircle, Save, Terminal } from 'lucide-react';
import {
  PteroStartupVariable,
  getStartup,
  updateDockerImage,
  updateStartupVariable,
} from '../../api/pterodactyl';
import { ServerShell } from '../../components/ServerShell';

export const StartupPage: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const [startupCommand, setStartupCommand] = useState('');
  const [dockerImages, setDockerImages] = useState<Record<string, string>>({});
  const [selectedImage, setSelectedImage] = useState('');
  const [savingImage, setSavingImage] = useState(false);
  const [savedImage, setSavedImage] = useState(false);

  const [variables, setVariables] = useState<PteroStartupVariable[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [savedKey, setSavedKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getStartup(id);
      setStartupCommand(data.startupCommand);
      setDockerImages(data.dockerImages);
      setVariables(data.variables);
      const nextDrafts: Record<string, string> = {};
      data.variables.forEach((v) => {
        nextDrafts[v.env_variable] = v.server_value ?? v.default_value ?? '';
      });
      setDrafts(nextDrafts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load startup configuration');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (v: PteroStartupVariable) => {
    if (!v.is_editable) return;
    setSavingKey(v.env_variable);
    setError(null);
    try {
      await updateStartupVariable(id, v.env_variable, drafts[v.env_variable] ?? '');
      setSavedKey(v.env_variable);
      setTimeout(() => setSavedKey((prev) => (prev === v.env_variable ? null : prev)), 1800);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to update ${v.env_variable}`);
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveDockerImage = async (image: string, reloadServer: () => void) => {
    setSelectedImage(image);
    setSavingImage(true);
    setError(null);
    try {
      await updateDockerImage(id, image);
      setSavedImage(true);
      setTimeout(() => setSavedImage(false), 1800);
      reloadServer();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update Docker image');
    } finally {
      setSavingImage(false);
    }
  };

  const imageEntries = Object.entries(dockerImages);

  return (
    <ServerShell sectionTitle="Startup">
      {({ server, reload }) => {
        const activeImage = selectedImage || server?.docker_image || '';
        return (
          <div className="space-y-4 seprator-fade-up">
            <div className="grid gap-4 lg:grid-cols-3">
              <div className="seprator-glass min-w-0 space-y-2 p-4 lg:col-span-2">
                <div className="flex items-center gap-2">
                  <Terminal className="h-4 w-4 shrink-0 text-seprator-cyan" />
                  <h2 className="font-display text-sm font-bold text-seprator-text">Startup Command</h2>
                </div>
                <pre className="min-w-0 overflow-x-auto rounded-lg border border-seprator-border bg-seprator-surface/70 p-3 font-mono text-xs text-seprator-text">
                  {loading ? (
                    <span className="inline-block h-3.5 w-3/4 animate-pulse rounded bg-seprator-surface" />
                  ) : (
                    startupCommand || server?.invocation || '—'
                  )}
                </pre>
              </div>

              <div className="seprator-glass min-w-0 space-y-2 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Container className="h-4 w-4 text-seprator-primary" />
                    <h2 className="font-display text-sm font-bold text-seprator-text">Docker Image</h2>
                  </div>
                  {savedImage && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                      <Check className="h-3 w-3" /> Saved
                    </span>
                  )}
                </div>
                {imageEntries.length > 0 ? (
                  <select
                    disabled={savingImage}
                    value={activeImage}
                    onChange={(e) => handleSaveDockerImage(e.target.value, reload)}
                    className="seprator-input w-full font-mono text-xs disabled:opacity-50"
                  >
                    {imageEntries.map(([label, img]) => (
                      <option key={img} value={img}>
                        {label} ({img})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="min-w-0 break-all rounded-lg border border-seprator-border bg-seprator-surface/50 px-3 py-2 font-mono text-xs text-seprator-muted">
                    {activeImage || 'Default'}
                  </div>
                )}
              </div>
            </div>

            {error && (
              <div className="seprator-glass border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
                {error}
              </div>
            )}

            {loading ? (
              <div className="grid gap-3 md:grid-cols-2">
                {Array.from({ length: 4 }, (_, i) => (
                  <div key={i} className="seprator-glass space-y-3 p-4 animate-pulse">
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-3.5 w-32 rounded bg-seprator-surface" />
                      <div className="h-4 w-20 rounded bg-seprator-surface" />
                    </div>
                    <div className="h-3 w-full rounded bg-seprator-surface" />
                    <div className="h-9 w-full rounded-lg bg-seprator-surface" />
                  </div>
                ))}
              </div>
            ) : variables.length === 0 ? (
              <div className="seprator-glass p-10 text-center text-xs text-seprator-muted">
                No startup variables defined for this egg.
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {variables.map((v) => (
                  <div key={v.env_variable} className="seprator-glass flex min-w-0 flex-col justify-between space-y-3 p-4">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="min-w-0 break-words text-xs font-semibold text-seprator-text">{v.name}</h3>
                        <span className="max-w-full truncate rounded border border-seprator-border bg-seprator-surface px-1.5 py-0.5 font-mono text-[10px] text-seprator-cyan">
                          {v.env_variable}
                        </span>
                      </div>
                      <p className="break-words text-[11px] text-seprator-muted">{v.description}</p>
                    </div>

                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          disabled={!v.is_editable}
                          value={drafts[v.env_variable] ?? ''}
                          onChange={(e) =>
                            setDrafts((prev) => ({ ...prev, [v.env_variable]: e.target.value }))
                          }
                          className="seprator-input min-w-0 flex-1 font-mono disabled:opacity-60"
                        />
                        {v.is_editable && (
                          <button
                            type="button"
                            disabled={savingKey === v.env_variable}
                            onClick={() => handleSave(v)}
                            className="seprator-btn inline-flex shrink-0 items-center gap-1 rounded-lg bg-seprator-primary px-3 py-2 text-xs font-semibold text-white hover:bg-seprator-primary-hover disabled:opacity-50"
                          >
                            {savedKey === v.env_variable ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              <Save className="h-3.5 w-3.5" />
                            )}
                            <span>
                              {savingKey === v.env_variable
                                ? 'Saving...'
                                : savedKey === v.env_variable
                                  ? 'Saved'
                                  : 'Save'}
                            </span>
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-seprator-subtle">
                        <span className="inline-flex shrink-0 items-center gap-1">
                          <PlayCircle className="h-3 w-3" />
                          {v.is_editable ? 'Editable' : 'Read-only'}
                        </span>
                        <span className="min-w-0 break-all font-mono">{v.rules}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      }}
    </ServerShell>
  );
};

export default StartupPage;
