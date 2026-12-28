import type { SubscribeAnimation } from "@/lib/subscribe-animation";
/** Shared vector artwork for the preset preview and browser renderer. */
export function SubscribeArtwork({ style, handle, color, tapped = false, standalone = false }: { style: Exclude<SubscribeAnimation, "none">; handle: string; color: string; tapped?: boolean; standalone?: boolean }) {
  const subtitle = handle.trim() || "MORE MOMENTS LIKE THIS";
  const invitation = standalone
    ? <><tspan fill="#FF6262">SUBSCRIBE</tspan> + <tspan fill={color}>FOLLOW</tspan></>
    : "SUBSCRIBE + FOLLOW";
  return <svg viewBox={standalone && style !== "pill" ? "0 -14 920 180" : "0 0 920 180"} width="100%" height="100%" aria-hidden="true" style={{overflow:"visible",fontFamily:'"Clip Inter", Inter, sans-serif'}}>
    {style === "pill" ? <>
      <rect x="28" y="24" width="864" height="132" rx="40" fill="#101816" stroke={color} strokeOpacity=".6" strokeWidth="2" />
      <circle cx="104" cy="90" r="33" fill={color} /><path d="m95 74 25 16-25 16Z" fill="#101816" />
      <text x="166" y={standalone ? 103 : 84} fontSize="37" fontWeight="800" fill="white">{invitation}</text>
      {!standalone && <text x="167" y="119" fontSize="22" fill="#C6D2CC">{subtitle}</text>}
    </> : style === "buttons" ? <>
      <rect x="28" y="20" width="414" height="112" rx="28" fill={standalone ? "#DC1717" : "#F0F4F2"} /><rect x="478" y="20" width="414" height="112" rx="28" fill={color} />
      <text x="235" y="87" textAnchor="middle" fontSize="31" fontWeight="800" fill={standalone ? "white" : "#101816"}>{tapped ? "SUBSCRIBED" : "SUBSCRIBE"}</text>
      <text x="685" y="87" textAnchor="middle" fontSize="31" fontWeight="800" fill="#101816">{tapped ? "FOLLOWING" : "+ FOLLOW"}</text>
      {tapped && <circle cx="685" cy="76" r="64" fill="none" stroke="white" strokeWidth="4" opacity=".45" />}
      {!standalone && <text x="460" y="169" textAnchor="middle" fontSize="22" fontWeight="600" fill="white">{subtitle}</text>}
    </> : <>
      <text x="460" y="78" textAnchor="middle" fontSize="40" fontWeight="800" fill="white">{invitation}</text>
      <rect x="250" y="101" width={tapped ? 420 : 280} height="5" rx="2.5" fill={color} />
      {!standalone && <text x="460" y="148" textAnchor="middle" fontSize="22" fill="#D6E0DB">{subtitle}</text>}
    </>}
  </svg>;
}
