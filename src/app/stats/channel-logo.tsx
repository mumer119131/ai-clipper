import { useState } from "react";
import { ImagePlus } from "lucide-react";

async function prepareLogo(file: File) {
  if (file.size > 10000000 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw Error();
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const side = Math.min(image.width, image.height);
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
    const src = canvas.toDataURL("image/webp", .93);
    if (src.length > 180000) throw Error();
    return src;
  } finally { image.close(); }
}

export function ChannelLogo({ logo, change, setBusy }: { setBusy: (busy: boolean) => void; logo?: string; change: (logo?: string) => void }) {
  const [error, setError] = useState(false);
  return <div>
    <div className="flex flex-wrap items-center gap-3">
      {logo ?
        // eslint-disable-next-line @next/next/no-img-element
        <img alt="Channel logo" className="size-12 rounded-full border border-border" src={logo} /> :
        <ImagePlus className="size-12 rounded-full border border-dashed border-border p-3 text-muted-foreground" />}
      <label className="rounded-lg bg-muted px-3 py-2 font-medium">
        {logo ? "Replace logo" : "Add channel logo"}
        <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp"
          onChange={async event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            setError(false);
            setBusy(true);
            try { change(await prepareLogo(file)); }
            catch { setError(true); }
            finally { setBusy(false); }
          }} />
      </label>
      {logo && <button type="button" onClick={() => { change(); setError(false); }}>Remove logo</button>}
    </div>
    <p className="mt-2 text-xs text-muted-foreground">PNG, JPEG or WebP up to 10 MB. Cropped to a circle beside the name and on the end screen.</p>
    {error && <p role="alert" className="mt-2 text-xs text-destructive">Couldn’t load that logo. Try a smaller square image.</p>}
  </div>;
}
