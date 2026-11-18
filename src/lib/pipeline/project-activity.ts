// The routes and actions can be bundled separately but share the app process.
const runtime = globalThis as typeof globalThis & {
  aiClipperManualYoutubeUploads?: Set<string>;
  aiClipperSchedulingYoutubeClips?: Set<string>;
  aiClipperDeletingProjects?: Set<string>;
};

export const manualYoutubeUploads = runtime.aiClipperManualYoutubeUploads ??= new Set<string>();
export const schedulingYoutubeClips = runtime.aiClipperSchedulingYoutubeClips ??= new Set<string>();
export const deletingProjects = runtime.aiClipperDeletingProjects ??= new Set<string>();
