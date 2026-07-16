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
import { CheckCircle2, XCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const [providers, checks, ytAccount, ttAccount] = await Promise.all([
    db.aiProvider.findMany({ orderBy: { createdAt: "asc" } }),
    runSystemChecks(),
    getConnectedAccount(),
    getTiktokAccount(),
  ]);
  const ytConfigured = isYoutubeConfigured();
  const ttConfigured = isTiktokConfigured();

  // Never send encrypted keys to the client — only whether one exists
  const safeProviders = providers.map(({ apiKey, ...p }) => ({ ...p, hasKey: Boolean(apiKey) }));

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 md:px-8 md:py-12">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Configure the AI models that find your highlights, and check system dependencies.
        </p>
      </header>

      <ProvidersManager providers={safeProviders} />

      <Card className="mt-8">
        <CardHeader>
          <CardTitle>YouTube publishing</CardTitle>
          <CardDescription>Connect a channel to publish rendered clips directly.</CardDescription>
        </CardHeader>
        <CardContent>
          <YoutubeConnect
            configured={ytConfigured}
            connected={Boolean(ytAccount)}
            channelTitle={ytAccount?.channelTitle ?? null}
          />
        </CardContent>
      </Card>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle>TikTok publishing</CardTitle>
          <CardDescription>Connect an account to post rendered clips directly.</CardDescription>
        </CardHeader>
        <CardContent>
          <TiktokConnect
            configured={ttConfigured}
            connected={Boolean(ttAccount)}
            displayName={ttAccount?.displayName ?? null}
          />
        </CardContent>
      </Card>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle>System dependencies</CardTitle>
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
                <p className="truncate text-xs text-muted-foreground">{check.detail}</p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
