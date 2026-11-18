import type { CSSProperties, ReactNode } from "react";
import { FACECAM_SHARE, gameplayRegion, type CropRegion, type SplitScreen } from "../lib/split-screen";

function Panel({ region, sourceAspect, share, cover, renderSource }: {
  region: CropRegion;
  sourceAspect: number;
  share: number;
  cover: boolean;
  renderSource: (style: CSSProperties) => ReactNode;
}) {
  const panelAspect = (9 / 16) / share;
  const regionAspect = sourceAspect * region.width / region.height;
  const ratio = regionAspect / panelAspect;
  const wide = cover ? ratio >= 1 : ratio < 1;
  const width = wide ? ratio : 1;
  const height = wide ? 1 : 1 / ratio;
  return (
    <div style={{ position: "relative", width: "100%", height: `${share * 100}%`, overflow: "hidden" }}>
      <div style={{ position: "absolute", overflow: "hidden",
        left: `${(1 - width) * 50}%`, top: `${(1 - height) * 50}%`,
        width: `${width * 100}%`, height: `${height * 100}%` }}>
        {renderSource({
          position: "absolute", maxWidth: "none", maxHeight: "none",
          left: `${-region.x / region.width * 100}%`, top: `${-region.y / region.height * 100}%`,
          width: `${100 / region.width}%`, height: `${100 / region.height}%`,
        })}
      </div>
    </div>
  );
}

export function SplitScreenLayout({ layout, renderSource }: {
  layout: SplitScreen;
  renderSource: (style: CSSProperties, pane: "facecam" | "gameplay") => ReactNode;
}) {
  return (
    <div style={{ position: "absolute", inset: 0, display: "flex",
      flexDirection: layout.gameplayOnTop ? "column-reverse" : "column", background: "black" }}>
      <Panel region={layout.facecam} sourceAspect={layout.sourceAspect} share={FACECAM_SHARE} cover
        renderSource={(style) => renderSource(style, "facecam")} />
      <Panel region={gameplayRegion(layout)} sourceAspect={layout.sourceAspect} share={1 - FACECAM_SHARE}
        cover={layout.fillGameplay} renderSource={(style) => renderSource(style, "gameplay")} />
    </div>
  );
}
