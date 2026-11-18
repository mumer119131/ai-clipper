"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  BadgeCheck,
  Bot,
  KeyRound,
  Loader2,
  Pencil,
  Plug,
  Plus,
  Route,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { PROVIDER_PRESETS, RECOMMENDED_OPENROUTER_MODEL, type ProviderKind } from "@/lib/ai/presets";
import type { OpenRouterFreeModel } from "@/lib/ai/openrouter-catalog";
import {
  deleteProvider,
  listOpenRouterFreeModels,
  saveProvider,
  setDefaultProvider,
  testProviderAction,
} from "./actions";

export type SafeProvider = {
  id: string;
  name: string;
  kind: string;
  model: string;
  baseUrl: string | null;
  isDefault: boolean;
  hasKey: boolean;
};

type FormState = {
  id?: string;
  name: string;
  kind: ProviderKind;
  model: string;
  baseUrl: string;
  apiKey: string;
  isDefault: boolean;
};

const emptyForm = (kind: ProviderKind = "anthropic"): FormState => ({
  name: "",
  kind,
  model: PROVIDER_PRESETS[kind].defaultModel,
  baseUrl: PROVIDER_PRESETS[kind].defaultBaseUrl ?? "",
  apiKey: "",
  isDefault: false,
});

const KIND_ICONS: Record<string, typeof Bot> = {
  anthropic: Sparkles,
  openai: Bot,
  openrouter: Route,
  ollama: Plug,
};

export function ProvidersManager({ providers }: { providers: SafeProvider[] }) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [saving, startSaving] = useTransition();
  const [testingId, setTestingId] = useState<string | null>(null);
  const [catalogRequest, setCatalogRequest] = useState(0);
  const [catalog, setCatalog] = useState<{ request: number; models: OpenRouterFreeModel[]; error?: string }>();
  const [, startTransition] = useTransition();

  const preset = PROVIDER_PRESETS[form.kind];
  const openRouter = form.kind === "openrouter";
  const activeCatalog = catalog?.request === catalogRequest ? catalog : undefined;
  const freeModels = openRouter ? activeCatalog?.models ?? [] : [];
  const modelChoices = [...new Set([...preset.models, ...freeModels.map((model) => model.id)])];
  const usingCustomModel = !modelChoices.includes(form.model);
  const editing = Boolean(form.id);
  const existingProvider = providers.find((p) => p.id === form.id);
  const canKeepKey = existingProvider?.kind === form.kind && existingProvider.hasKey;

  useEffect(() => {
    if (!dialogOpen || !openRouter) return;
    let active = true;
    void listOpenRouterFreeModels().then((result) => {
      if (!active) return;
      setCatalog(result.ok
        ? { request: catalogRequest, models: result.models }
        : { request: catalogRequest, models: [], error: result.message });
    }).catch(() => {
      if (active) setCatalog({ request: catalogRequest, models: [], error: "Couldn’t load OpenRouter’s free models." });
    });
    return () => { active = false; };
  }, [dialogOpen, openRouter, catalogRequest]);

  function openCreate() {
    setForm(emptyForm());
    setDialogOpen(true);
  }

  function openEdit(p: SafeProvider) {
    setForm({
      id: p.id,
      name: p.name,
      kind: p.kind as ProviderKind,
      model: p.model,
      baseUrl: p.baseUrl ?? "",
      apiKey: "",
      isDefault: p.isDefault,
    });
    setDialogOpen(true);
  }

  function onKindChange(kind: ProviderKind) {
    setForm((f) => ({
      ...f,
      kind,
      model: PROVIDER_PRESETS[kind].defaultModel,
      baseUrl: PROVIDER_PRESETS[kind].defaultBaseUrl ?? "",
      apiKey: "",
    }));
  }

  function submit() {
    startSaving(async () => {
      const result = await saveProvider({
        id: form.id,
        name: form.name,
        kind: form.kind,
        model: form.model,
        baseUrl: form.baseUrl || undefined,
        apiKey: form.apiKey || undefined,
        isDefault: form.isDefault,
      });
      if (result.ok) {
        toast.success(result.message);
        setDialogOpen(false);
      } else {
        toast.error(result.message);
      }
    });
  }

  function onTest(id: string) {
    setTestingId(id);
    startTransition(async () => {
      const result = await testProviderAction(id);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message, { duration: 8000 });
      setTestingId(null);
    });
  }

  function onDelete(id: string, name: string) {
    if (!window.confirm(`Delete provider "${name}"? This cannot be undone.`)) return;
    startTransition(async () => {
      const result = await deleteProvider(id);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  }

  function onMakeDefault(id: string) {
    startTransition(async () => {
      const result = await setDefaultProvider(id);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  }

  return (
    <Card id="ai-providers" className="scroll-mt-20 rounded-2xl border border-border ring-0 [--card-spacing:--spacing(5)]">
      <CardHeader className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">AI providers</h2>
          <CardDescription>
            Automatic clip discovery uses your default provider.
          </CardDescription>
        </div>
        <Button onClick={openCreate} className="min-h-11 shrink-0 px-4">
          <Plus className="size-4" aria-hidden />
          Add provider
        </Button>
      </CardHeader>
      <CardContent>
        {providers.length === 0 ? (
          <div className="flex items-center gap-3 rounded-xl border border-dashed border-border p-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-muted">
              <KeyRound className="size-5 text-muted-foreground" aria-hidden />
            </span>
            <div>
              <p className="font-medium">No AI provider yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Add a provider to find clips automatically.
              </p>
            </div>
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {providers.map((p) => {
              const Icon = KIND_ICONS[p.kind] ?? Bot;
              return (
                <li
                  key={p.id}
                  className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-muted/30 p-4 shadow-soft"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary">
                    <Icon className="size-5 text-secondary-foreground" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{p.name}</p>
                      {p.isDefault && (
                        <Badge className="bg-primary/15 text-primary hover:bg-primary/15">
                          <BadgeCheck className="size-3" aria-hidden />
                          Default
                        </Badge>
                      )}
                    </div>
                    <p className="truncate text-sm text-muted-foreground">
                      {PROVIDER_PRESETS[p.kind as ProviderKind]?.label ?? p.kind} · {p.model}
                      {p.baseUrl ? ` · ${p.baseUrl}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onTest(p.id)}
                      disabled={testingId === p.id}
                    >
                      {testingId === p.id ? (
                        <Loader2 className="size-4 animate-spin" aria-hidden />
                      ) : (
                        <Plug className="size-4" aria-hidden />
                      )}
                      Test
                    </Button>
                    {!p.isDefault && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onMakeDefault(p.id)}
                        title="Make default"
                      >
                        <Star className="size-4" aria-hidden />
                        <span className="sr-only">Make default</span>
                      </Button>
                    )}
                    <Button variant="ghost" size="sm" onClick={() => openEdit(p)} title={p.kind === "openrouter" ? "Change model" : "Edit"}>
                      <Pencil className="size-4" aria-hidden />
                      <span className={p.kind === "openrouter" ? "hidden sm:inline" : "sr-only"}>
                        {p.kind === "openrouter" ? "Change model" : "Edit"}
                      </span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onDelete(p.id, p.name)}
                      title="Delete"
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="size-4" aria-hidden />
                      <span className="sr-only">Delete</span>
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit provider" : "Add AI provider"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Update this provider's configuration."
                : "Connect a model that will pick the best moments from your videos."}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <div className="grid gap-2">
              <Label htmlFor="provider-kind">Provider</Label>
              <Select value={form.kind} onValueChange={(v) => onKindChange(v as ProviderKind)}>
                <SelectTrigger id="provider-kind" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(PROVIDER_PRESETS).map(([kind, meta]) => (
                    <SelectItem key={kind} value={kind}>
                      {meta.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="provider-name">Display name</Label>
              <Input
                id="provider-name"
                placeholder={`e.g. My ${preset.label.split(" ")[0]}`}
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="provider-model">Model</Label>
              <Select
                value={usingCustomModel ? "__custom__" : form.model}
                onValueChange={(v) =>
                  setForm((f) => ({ ...f, model: !v || v === "__custom__" ? "" : v }))
                }
              >
                <SelectTrigger id="provider-model" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {modelChoices.map((id) => {
                    const model = freeModels.find((option) => option.id === id);
                    return (
                      <SelectItem key={id} value={id}>
                        {id === "openrouter/free" ? "Free Models Router" :
                          id === RECOMMENDED_OPENROUTER_MODEL ? "ERNIE 5.5 Flash Preview · Recommended" :
                            model ? `${model.name}${model.structured ? " · JSON schema" : ""}` : id}
                      </SelectItem>
                    );
                  })}
                  <SelectItem value="__custom__">Custom model name…</SelectItem>
                </SelectContent>
              </Select>
              {usingCustomModel && (
                <Input
                  aria-label="Custom model name"
                  placeholder="Type the exact model name"
                  value={form.model}
                  onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))}
                />
              )}
              {openRouter && (
                <div className="space-y-1 text-xs text-muted-foreground">
                  {!activeCatalog && <p role="status">Loading free models…</p>}
                  {activeCatalog?.error && (
                    <p role="status">
                      {activeCatalog.error}{" "}
                      <button type="button" className="underline" onClick={() => setCatalogRequest((n) => n + 1)}>Retry</button>
                    </p>
                  )}
                  <p>Models marked JSON schema support structured clip selections. The Free Models Router picks a free model per request.</p>
                </div>
              )}
            </div>

            {preset.needsKey ? (
              <div className="grid gap-2">
                <Label htmlFor="provider-key">API key</Label>
                <Input
                  id="provider-key"
                  type="password"
                  autoComplete="off"
                  placeholder={canKeepKey ? "Leave blank to keep the current key" : "sk-…"}
                  value={form.apiKey}
                  onChange={(e) => setForm((f) => ({ ...f, apiKey: e.target.value }))}
                />
                <p className="text-xs text-muted-foreground">
                  {form.kind === "openrouter" && (
                    <>
                      <a className="underline" href="https://openrouter.ai/keys" target="_blank" rel="noreferrer">
                        Create an OpenRouter API key
                      </a>.{" "}
                    </>
                  )}
                  Stored encrypted on this machine.
                </p>
              </div>
            ) : (
              <div className="grid gap-2">
                <Label htmlFor="provider-url">Base URL</Label>
                <Input
                  id="provider-url"
                  placeholder="http://localhost:11434/v1"
                  value={form.baseUrl}
                  onChange={(e) => setForm((f) => ({ ...f, baseUrl: e.target.value }))}
                />
                <p className="text-xs text-muted-foreground">
                  Ollama&apos;s OpenAI-compatible endpoint (usually ends in /v1).
                </p>
              </div>
            )}

            <div className="flex items-center justify-between rounded-lg border border-border px-4 py-3">
              <div>
                <Label htmlFor="provider-default" className="font-medium">
                  Use as default
                </Label>
                <p className="text-xs text-muted-foreground">Used for new clip generations.</p>
              </div>
              <Switch
                id="provider-default"
                checked={form.isDefault}
                onCheckedChange={(v) => setForm((f) => ({ ...f, isDefault: v }))}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={saving}>
              {saving && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {editing ? "Save changes" : "Add provider"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
