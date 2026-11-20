import { DiscordSettings } from "./discord-settings";
import { RuntimeSettings } from "./runtime-settings";
import { getRuntimeSettings, MAX_RENDERERS } from "@/lib/runtime-settings";
import { PageHeader } from "@/components/page-header";
import { db } from "@/lib/db";
import { runSystemChecks } from "@/lib/syscheck";
import { getConnectedAccount, isYoutubeConfigured } from "@/lib/youtube";
import {
  getConnectedAccount as getTiktokAccount,
  isTiktokConfigured,
} from "@/lib/tiktok";
import { ProvidersManager } from "./providers-manager";
import { YoutubeConnect } from "./youtube-connect";
import { TiktokConnect } from "./tiktok-connect";
import { AudioLines, CheckCircle2, MonitorPlay, XCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCreatorChannels } from "@/lib/creator-channels";
import { ChannelSettings } from "./channel-settings";
import { isMetaConfigured, metaConnection } from "@/lib/meta";
import { MetaConnect } from "./meta-connect";

export const dynamic = "force-dynamic";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ youtube?: string; tiktok?: string; meta?: string }> }) {
  const { active, channels } = await getCreatorChannels();
  const [discord, routes] = await Promise.all([db.discordSettings.findUnique({ where: { id: "default" } }), db.reuploadRoute.findMany({ orderBy: { name: "asc" } })]);
  const safeDiscord = discord ? { applicationId: discord.applicationId, guildId: discord.guildId, allowedUsers: discord.allowedUsers, enabled: discord.enabled, status: discord.status, error: discord.error, hasToken: Boolean(discord.token) } : null;
  const [providers, checks, ytAccount, ttAccount, query, meta, runtime] = await Promise.all([
    db.aiProvider.findMany({ orderBy: { createdAt: "asc" } }),
    runSystemChecks(),
    getConnectedAccount(active.id),
    getTiktokAccount(active.id),
    searchParams,
    metaConnection(active.id),
    getRuntimeSettings(),
  ]);
  const ytConfigured = isYoutubeConfigured();
  const ttConfigured = isTiktokConfigured();

  // Never send encrypted keys to the client — only whether one exists
  const safeProviders = providers.map(({ apiKey, ...p }) => ({ ...p, hasKey: Boolean(apiKey) }));
  const oauthStatus = query.youtube ?? query.tiktok ?? query.meta;

  return (
    <div className="workspace-page">
      <PageHeader eyebrow={`${active.name} / Studio`} title="Make this studio yours." description="Manage your channel, connect publishing accounts, and choose the tools behind your workflow." />
      <nav aria-label="Settings sections" className="mb-8 flex flex-wrap gap-2">
        {[["channel-profile", "Channel profile"], ["publishing-settings", "Publishing"], ["ai-providers", "AI providers"], ["discord-settings", "Discord"], ["system-tools", "System tools"]].map(([id, label]) => <a key={id} href={`#${id}`} className="section-tab rounded-lg border border-border bg-card hover:border-input">{label}</a>)}
      </nav>
      <div id="channel-profile" className="settings-anchor"><ChannelSettings key={active.id} channel={active} /></div>

      <section aria-labelledby="publishing-settings" className="mt-8 space-y-4">
        <h2 id="publishing-settings" className="settings-anchor text-xl font-semibold tracking-tight">Publishing for {active.name}</h2>
        {oauthStatus === "already-linked" && <p role="alert" className="text-sm text-destructive">This account is connected to another creator channel.</p>}
        {oauthStatus && !["connected", "already-linked"].includes(oauthStatus) && (
          <p role="status" className="text-sm text-muted-foreground">{query.meta === "failed"
            ? "Meta could not complete the connection. Check the login configuration permissions, your app role, and access to create content on the selected Page, then reconnect."
            : "The connection wasn’t completed. Start again from this channel."}</p>
        )}
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="rounded-2xl border border-border ring-0 [--card-spacing:--spacing(5)]">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MonitorPlay className="size-4 text-destructive" aria-hidden /> YouTube
              </CardTitle>
              <CardDescription>Upload or schedule clips on a connected channel.</CardDescription>
            </CardHeader>
            <CardContent>
              <YoutubeConnect
                creatorChannelId={active.id}
                configured={ytConfigured}
                connected={Boolean(ytAccount)}
                channelTitle={ytAccount?.channelTitle ?? null}
              />
            </CardContent>
          </Card>
          <Card className="rounded-2xl border border-border ring-0 [--card-spacing:--spacing(5)]">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AudioLines className="size-4 text-primary" aria-hidden /> TikTok
              </CardTitle>
              <CardDescription>Send clips directly to a connected account.</CardDescription>
            </CardHeader>
            <CardContent>
              <TiktokConnect
                creatorChannelId={active.id}
                configured={ttConfigured}
                connected={Boolean(ttAccount)}
                displayName={ttAccount?.displayName ?? null}
              />
            </CardContent>
          </Card>
        </div>
        <Card className="rounded-2xl border border-border ring-0 [--card-spacing:--spacing(5)]">
          <CardHeader>
            <CardTitle>Facebook & Instagram Reels</CardTitle>
            <CardDescription>Connect through Meta, then upload or schedule finished exports from a project.</CardDescription>
          </CardHeader>
          <CardContent>
            <MetaConnect key={`${active.id}-${meta.account?.pageId ?? "none"}`} channelId={active.id} configured={isMetaConfigured()} account={meta.account} pages={meta.pages} />
          </CardContent>
        </Card>
      </section>

      <div id="ai-providers" className="settings-anchor mt-8"><ProvidersManager providers={safeProviders} /></div>

      <DiscordSettings initial={safeDiscord} routes={routes} channels={channels} activeId={active.id} />

      <RuntimeSettings initial={runtime} maxRenderers={MAX_RENDERERS} />

      <Card id="system-tools" className="settings-anchor mt-8 rounded-2xl border border-border ring-0 [--card-spacing:--spacing(5)]">
        <CardHeader>
          <h2 className="text-lg font-semibold tracking-tight">System dependencies</h2>
          <CardDescription>Tools the pipeline needs on this machine.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {checks.map((check) => (
            <div
              key={check.name}
              className="flex items-center gap-3 rounded-lg border border-border bg-muted/40 px-4 py-3"
            >
              {check.ok ? (
                <CheckCircle2 className="size-4.5 shrink-0 text-success" aria-hidden />
              ) : (
                <XCircle className="size-4.5 shrink-0 text-destructive" aria-hidden />
              )}
              <div className="min-w-0">
                <p className="text-sm font-medium">{check.name}</p>
                <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{check.detail}</p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
