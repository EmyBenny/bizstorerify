/**
 * Pure UTM campaign URL builder and official social share link generators.
 * Safe for client or server rendering.
 */

export function buildUtmUrl(params: {
  baseUrl: string;
  source: string;
  medium: string;
  campaign: string;
  content?: string;
}): string {
  try {
    const url = new URL(params.baseUrl);
    if (params.source.trim()) url.searchParams.set("utm_source", params.source.trim().toLowerCase().slice(0, 64));
    if (params.medium.trim()) url.searchParams.set("utm_medium", params.medium.trim().toLowerCase().slice(0, 64));
    if (params.campaign.trim()) url.searchParams.set("utm_campaign", params.campaign.trim().toLowerCase().slice(0, 80));
    if (params.content?.trim()) url.searchParams.set("utm_content", params.content.trim().slice(0, 80));
    return url.toString();
  } catch {
    return params.baseUrl;
  }
}

export function buildSocialShareLinks(params: {
  url: string;
  title: string;
}): {
  whatsapp: string;
  x: string;
  facebook: string;
  linkedin: string;
} {
  const text = `${params.title} — ${params.url}`;
  return {
    whatsapp: `https://wa.me/?text=${encodeURIComponent(text)}`,
    x: `https://twitter.com/intent/tweet?text=${encodeURIComponent(params.title)}&url=${encodeURIComponent(params.url)}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(params.url)}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(params.url)}`,
  };
}
