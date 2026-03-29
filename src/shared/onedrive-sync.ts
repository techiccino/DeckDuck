import type { PersonalSyncSnapshot, SyncPlaceholderState } from "./types";
import { hashPersonalSyncSnapshot, parsePersonalSyncSnapshot, serializePersonalSyncSnapshot } from "./personal-sync";
import { getResolvedOneDriveConfig } from "./sync-config";
import type { SyncConnectResult, SyncPushResult, SyncRemoteSnapshot, SyncProvider } from "./sync-provider";

const MICROSOFT_LOGIN_ORIGIN = "https://login.microsoftonline.com/*";
const MICROSOFT_GRAPH_ORIGIN = "https://graph.microsoft.com/*";
const ONEDRIVE_SYNC_FILE_NAME = "deckduck-personal.json";
const ONEDRIVE_SCOPES = ["offline_access", "openid", "profile", "User.Read", "Files.ReadWrite.AppFolder"];

interface TokenResult {
  access_token: string;
  refresh_token?: string;
}

function ensureClientId(sync: SyncPlaceholderState): string {
  const clientId = getResolvedOneDriveConfig(sync).clientId;

  if (!clientId) {
    throw new Error("This DeckDuck build does not have a bundled Microsoft app registration yet. Use the advanced sync override or configure the built-in app ID before signing in.");
  }

  return clientId;
}

function getTenant(sync: SyncPlaceholderState): string {
  return getResolvedOneDriveConfig(sync).tenant;
}

async function ensureOneDrivePermissions(): Promise<void> {
  const origins = [MICROSOFT_LOGIN_ORIGIN, MICROSOFT_GRAPH_ORIGIN];
  const hasPermission = await chrome.permissions.contains({ origins });

  if (hasPermission) {
    return;
  }

  const granted = await chrome.permissions.request({ origins });

  if (!granted) {
    throw new Error("OneDrive sync needs permission to contact Microsoft sign-in and Graph endpoints.");
  }
}

function randomString(length = 64): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
}

function base64UrlEncode(bytes: Uint8Array): string {
  const raw = Array.from(bytes, (value) => String.fromCharCode(value)).join("");
  return btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function createPkcePair(): Promise<{ verifier: string; challenge: string }> {
  const verifier = randomString(48);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return {
    verifier,
    challenge: base64UrlEncode(new Uint8Array(digest))
  };
}

function getAuthorizeUrl(sync: SyncPlaceholderState, challenge: string, redirectUri: string): string {
  const clientId = ensureClientId(sync);
  const tenant = getTenant(sync);
  const url = new URL(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`);

  url.searchParams.set("client_id", clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_mode", "query");
  url.searchParams.set("scope", ONEDRIVE_SCOPES.join(" "));
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

async function postTokenRequest(sync: SyncPlaceholderState, params: URLSearchParams): Promise<TokenResult> {
  const tenant = getTenant(sync);
  const response = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded"
    },
    body: params.toString()
  });

  if (!response.ok) {
    let detail = "";

    try {
      const errorPayload = await response.json() as { error_description?: string; error?: string };
      detail = errorPayload.error_description || errorPayload.error || "";
    } catch {
      detail = "";
    }

    throw new Error(detail ? `Microsoft token exchange failed. ${detail}` : `Microsoft token exchange failed with ${response.status}.`);
  }

  return response.json() as Promise<TokenResult>;
}

async function exchangeAuthCode(sync: SyncPlaceholderState, code: string, verifier: string, redirectUri: string): Promise<TokenResult> {
  const params = new URLSearchParams();
  params.set("client_id", ensureClientId(sync));
  params.set("grant_type", "authorization_code");
  params.set("code", code);
  params.set("redirect_uri", redirectUri);
  params.set("code_verifier", verifier);
  params.set("scope", ONEDRIVE_SCOPES.join(" "));
  return postTokenRequest(sync, params);
}

async function refreshAccessToken(sync: SyncPlaceholderState): Promise<TokenResult> {
  const refreshToken = sync.onedrive.refreshToken;

  if (!refreshToken) {
    throw new Error("Sign in to OneDrive again before syncing.");
  }

  const params = new URLSearchParams();
  params.set("client_id", ensureClientId(sync));
  params.set("grant_type", "refresh_token");
  params.set("refresh_token", refreshToken);
  params.set("scope", ONEDRIVE_SCOPES.join(" "));
  return postTokenRequest(sync, params);
}

async function graphRequest(accessToken: string, path: string, init?: RequestInit): Promise<Response> {
  return fetch(`https://graph.microsoft.com/v1.0${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${accessToken}`,
      accept: "application/json",
      ...(init?.headers || {})
    }
  });
}

async function getGraphErrorDetail(response: Response): Promise<string> {
  try {
    const payload = await response.json() as {
      error?: {
        code?: string;
        message?: string;
      };
    };
    const code = payload.error?.code?.trim();
    const message = payload.error?.message?.trim();

    if (code && message) {
      return `${code}: ${message}`;
    }

    return code || message || "";
  } catch {
    return "";
  }
}

async function ensureAppFolder(accessToken: string): Promise<void> {
  // Microsoft creates the app folder lazily. Touch it first so the initial sync
  // can create/read the snapshot file reliably.
  const response = await graphRequest(accessToken, "/me/drive/special/approot");

  if (response.ok) {
    return;
  }

  const detail = await getGraphErrorDetail(response);
  throw new Error(detail ? `OneDrive app folder setup failed. ${detail}` : `OneDrive app folder setup failed with ${response.status}.`);
}

async function getProfile(accessToken: string): Promise<{ id: string; label: string; email?: string }> {
  const response = await graphRequest(accessToken, "/me?$select=id,displayName,userPrincipalName,mail");

  if (!response.ok) {
    throw new Error(`Microsoft profile request failed with ${response.status}.`);
  }

  const json = await response.json() as {
    id?: string;
    displayName?: string;
    userPrincipalName?: string;
    mail?: string;
  };
  const email = json.userPrincipalName || json.mail || undefined;
  return {
    id: json.id || "",
    label: json.displayName || email || "Microsoft account",
    email
  };
}

export function getOneDriveRedirectUrl(): string {
  return chrome.identity.getRedirectURL("onedrive-sync");
}

export class OneDriveSyncProvider implements SyncProvider {
  readonly id = "onedrive" as const;

  constructor(private readonly sync: SyncPlaceholderState) {}

  getRedirectUrl(): string {
    return getOneDriveRedirectUrl();
  }

  async connectInteractive(): Promise<SyncConnectResult> {
    await ensureOneDrivePermissions();
    const redirectUri = this.getRedirectUrl();
    const { verifier, challenge } = await createPkcePair();
    const resultUrl = await chrome.identity.launchWebAuthFlow({
      url: getAuthorizeUrl(this.sync, challenge, redirectUri),
      interactive: true
    });

    if (!resultUrl) {
      throw new Error("Microsoft sign-in did not return a redirect URL.");
    }

    const redirected = new URL(resultUrl);
    const error = redirected.searchParams.get("error");

    if (error) {
      const detail = redirected.searchParams.get("error_description") || error;
      throw new Error(`Microsoft sign-in was not completed. ${detail}`);
    }

    const code = redirected.searchParams.get("code");

    if (!code) {
      throw new Error("Microsoft sign-in did not return an authorization code.");
    }

    const tokens = await exchangeAuthCode(this.sync, code, verifier, redirectUri);

    if (!tokens.refresh_token) {
      throw new Error("Microsoft did not return a refresh token. Check the app registration scopes and redirect URI.");
    }

    const profile = await getProfile(tokens.access_token);
    return {
      accountId: profile.id,
      accountLabel: profile.label,
      accountEmail: profile.email,
      refreshToken: tokens.refresh_token
    };
  }

  async fetchRemoteSnapshot(): Promise<SyncRemoteSnapshot | null> {
    await ensureOneDrivePermissions();
    const tokenResult = await refreshAccessToken(this.sync);
    const accessToken = tokenResult.access_token;
    const remoteItemPath = `/me/drive/special/approot:/${encodeURIComponent(ONEDRIVE_SYNC_FILE_NAME)}`;

    await ensureAppFolder(accessToken);

    const metadataResponse = await graphRequest(
      accessToken,
      `${remoteItemPath}:`
    );

    if (metadataResponse.status === 404) {
      return null;
    }

    if (!metadataResponse.ok) {
      const detail = await getGraphErrorDetail(metadataResponse);
      throw new Error(detail ? `OneDrive metadata request failed. ${detail}` : `OneDrive metadata request failed with ${metadataResponse.status}.`);
    }

    const metadata = await metadataResponse.json() as {
      id?: string;
      name?: string;
      eTag?: string;
      webUrl?: string;
      lastModifiedDateTime?: string;
    };

    const contentResponse = await graphRequest(
      accessToken,
      `${remoteItemPath}:/content`,
      {
        headers: {
          accept: "application/json"
        }
      }
    );

    if (!contentResponse.ok) {
      const detail = await getGraphErrorDetail(contentResponse);
      throw new Error(detail ? `OneDrive content request failed. ${detail}` : `OneDrive content request failed with ${contentResponse.status}.`);
    }

    const snapshot = parsePersonalSyncSnapshot(await contentResponse.text());
    return {
      snapshot,
      hash: await hashPersonalSyncSnapshot(snapshot),
      fileId: metadata.id || "",
      fileName: metadata.name || ONEDRIVE_SYNC_FILE_NAME,
      webUrl: metadata.webUrl,
      eTag: metadata.eTag,
      updatedAt: metadata.lastModifiedDateTime,
      nextRefreshToken: tokenResult.refresh_token || this.sync.onedrive.refreshToken
    };
  }

  async pushSnapshot(snapshot: PersonalSyncSnapshot): Promise<SyncPushResult> {
    await ensureOneDrivePermissions();
    const tokenResult = await refreshAccessToken(this.sync);
    const accessToken = tokenResult.access_token;
    const serialized = serializePersonalSyncSnapshot(snapshot);
    const size = new Blob([serialized]).size;
    const remoteItemPath = `/me/drive/special/approot:/${encodeURIComponent(ONEDRIVE_SYNC_FILE_NAME)}`;

    await ensureAppFolder(accessToken);

    if (size > 3_900_000) {
      throw new Error("This DeckDuck sync snapshot is too large for the current OneDrive sync path. Reduce large wallpapers or thumbnails before syncing again.");
    }

    const response = await graphRequest(
      accessToken,
      `${remoteItemPath}:/content`,
      {
        method: "PUT",
        headers: {
          "content-type": "application/json"
        },
        body: serialized
      }
    );

    if (!response.ok) {
      const detail = await getGraphErrorDetail(response);
      throw new Error(detail ? `OneDrive upload failed. ${detail}` : `OneDrive upload failed with ${response.status}.`);
    }

    const metadata = await response.json() as {
      id?: string;
      name?: string;
      eTag?: string;
      webUrl?: string;
      lastModifiedDateTime?: string;
    };

    return {
      fileId: metadata.id || "",
      fileName: metadata.name || ONEDRIVE_SYNC_FILE_NAME,
      webUrl: metadata.webUrl,
      eTag: metadata.eTag,
      updatedAt: metadata.lastModifiedDateTime,
      nextRefreshToken: tokenResult.refresh_token || this.sync.onedrive.refreshToken
    };
  }

  async disconnect(): Promise<void> {
    return;
  }
}
