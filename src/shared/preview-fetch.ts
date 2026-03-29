import { normalizeUrl } from "./utils";

export interface UrlPreviewResult {
  resolvedUrl: string;
  title?: string;
  description?: string;
  thumbnailDataUrl?: string;
  imageSourceUrl?: string;
}

function getOriginPattern(url: URL): string {
  return `${url.origin}/*`;
}

async function ensureOriginPermission(url: URL): Promise<boolean> {
  const origins = [getOriginPattern(url)];
  const hasPermission = await chrome.permissions.contains({ origins });

  if (hasPermission) {
    return true;
  }

  return chrome.permissions.request({ origins });
}

function readMeta(doc: Document, selectors: string[]): string | undefined {
  for (const selector of selectors) {
    const value =
      doc.querySelector<HTMLMetaElement | HTMLLinkElement>(selector)?.getAttribute("content") ||
      doc.querySelector<HTMLMetaElement | HTMLLinkElement>(selector)?.getAttribute("href");

    if (value?.trim()) {
      return value.trim();
    }
  }

  return undefined;
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Unable to read preview image."));
    reader.onload = () => resolve(String(reader.result || ""));
    reader.readAsDataURL(blob);
  });
}

async function loadImageElement(blob: Blob): Promise<{ image: HTMLImageElement; objectUrl: string }> {
  const objectUrl = URL.createObjectURL(blob);
  const image = new Image();
  image.decoding = "async";

  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("Preview image could not be decoded."));
    image.src = objectUrl;
  });

  return {
    image,
    objectUrl
  };
}

async function optimizeImageBlob(blob: Blob): Promise<string> {
  const { image, objectUrl } = await loadImageElement(blob);
  const isSvg = blob.type.toLowerCase() === "image/svg+xml";

  try {
    const maxWidth = 1280;
    const maxHeight = 720;
    const scale = Math.min(1, maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");

    if (!context) {
      if (isSvg) {
        throw new Error("SVG thumbnails could not be rasterized. Use PNG, JPG, WEBP, or upload a local image instead.");
      }

      return blobToDataUrl(blob);
    }

    context.drawImage(image, 0, 0, width, height);
    return canvas.toDataURL("image/webp", 0.82);
  } catch (error) {
    if (isSvg) {
      throw new Error("SVG thumbnails are not supported for remote import. Use PNG, JPG, WEBP, or upload a local image instead.");
    }

    throw error;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function fetchPreviewImageDataUrl(imageUrl: URL): Promise<string | undefined> {
  if (imageUrl.protocol !== "https:") {
    return undefined;
  }

  const allowed = await ensureOriginPermission(imageUrl);

  if (!allowed) {
    return undefined;
  }

  const response = await fetch(imageUrl.toString(), {
    cache: "no-store",
    credentials: "omit",
    redirect: "follow"
  });

  if (!response.ok) {
    throw new Error(`Preview image request failed with ${response.status}.`);
  }

  const blob = await response.blob();
  return optimizeImageBlob(blob);
}

export async function importImageUrlAsDataUrl(rawUrl: string): Promise<string> {
  const normalized = normalizeUrl(rawUrl);
  const imageUrl = new URL(normalized);

  if (imageUrl.protocol !== "https:") {
    throw new Error("Manual image import works for HTTPS images only.");
  }

  const dataUrl = await fetchPreviewImageDataUrl(imageUrl);

  if (!dataUrl) {
    throw new Error(`Site access for ${imageUrl.origin} was not granted.`);
  }

  return dataUrl;
}

export async function fetchUrlPreview(rawUrl: string): Promise<UrlPreviewResult> {
  const normalized = normalizeUrl(rawUrl);
  const pageUrl = new URL(normalized);

  if (pageUrl.protocol !== "https:") {
    throw new Error("Preview fetch works for HTTPS pages only.");
  }

  const allowed = await ensureOriginPermission(pageUrl);

  if (!allowed) {
    throw new Error(`Site access for ${pageUrl.origin} was not granted.`);
  }

  const response = await fetch(pageUrl.toString(), {
    cache: "no-store",
    credentials: "omit",
    redirect: "follow",
    headers: {
      accept: "text/html,application/xhtml+xml"
    }
  });

  if (!response.ok) {
    throw new Error(`Preview request failed with ${response.status}.`);
  }

  const html = await response.text();
  const resolvedUrl = response.url || pageUrl.toString();
  const resolvedPageUrl = new URL(resolvedUrl);
  const doc = new DOMParser().parseFromString(html, "text/html");
  const imageCandidate = readMeta(doc, [
    'meta[property="og:image:secure_url"]',
    'meta[property="og:image"]',
    'meta[name="twitter:image"]',
    'link[rel="apple-touch-icon"]',
    'link[rel="icon"]'
  ]);

  let thumbnailDataUrl: string | undefined;
  let imageSourceUrl: string | undefined;

  if (imageCandidate) {
    try {
      const resolvedImageUrl = new URL(imageCandidate, resolvedPageUrl.toString());
      imageSourceUrl = resolvedImageUrl.toString();
      thumbnailDataUrl = await fetchPreviewImageDataUrl(resolvedImageUrl);
    } catch {
      thumbnailDataUrl = undefined;
    }
  }

  return {
    resolvedUrl: resolvedPageUrl.toString(),
    title:
      readMeta(doc, ['meta[property="og:title"]', 'meta[name="twitter:title"]']) ||
      doc.querySelector("title")?.textContent?.trim() ||
      undefined,
    description:
      readMeta(doc, ['meta[property="og:description"]', 'meta[name="description"]', 'meta[name="twitter:description"]']) ||
      undefined,
    thumbnailDataUrl,
    imageSourceUrl
  };
}
