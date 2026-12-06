/** 영상 주소 → 썸네일 그림 주소 (YouTube만 · Vimeo · 모르는 주소면 null) */
export function thumbUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\.|^m\./, "");
    let id: string | null = null;
    if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
    else if (host === "youtube.com" || host === "youtube-nocookie.com") id = u.searchParams.get("v") ?? u.pathname.match(/^\/(shorts|embed|live)\/([^/?]+)/)?.[2] ?? null;
    if (id && /^[A-Za-z0-9_-]{6,}$/.test(id)) return `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
  } catch {
    return null;
  }
  return null;
}

/** 썸네일이 없을 때 보일 이름 */
export function videoHost(url: string): string {
  return /vimeo\.com/.test(url) ? "Vimeo" : "영상";
}
