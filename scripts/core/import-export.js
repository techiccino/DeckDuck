import { createDefaultState, normalizeState } from "./defaults.js";
import { canonicalizeUrl, normalizeUrl, splitTags, uid } from "./utils.js";

export function buildBackupPayload(state) {
  const normalized = normalizeState(state);
  const backup = structuredClone(normalized);
  backup.managed.cache = createDefaultState().managed.cache;

  return {
    format: "deckduck-backup/v1",
    exportedAt: new Date().toISOString(),
    data: backup
  };
}

export function parseBackupPayload(text) {
  const parsed = JSON.parse(text);
  const candidate = parsed?.data ?? parsed;
  return normalizeState(candidate);
}

export function mergeImportedState(currentState, importedState) {
  const nextState = structuredClone(normalizeState(currentState));
  const imported = structuredClone(normalizeState(importedState));
  const groupIdMap = new Map();
  const existingGroupIds = new Set(nextState.groups.map((group) => group.id));
  const existingCardIds = new Set(nextState.cards.map((card) => card.id));

  imported.groups.forEach((group) => {
    let groupId = group.id;
    if (existingGroupIds.has(groupId)) {
      groupId = uid("grp");
    }

    existingGroupIds.add(groupId);
    groupIdMap.set(group.id, groupId);
    nextState.groups.push({
      ...group,
      id: groupId,
      order: nextState.groups.length,
      updatedAt: new Date().toISOString()
    });
  });

  imported.cards.forEach((card) => {
    let cardId = card.id;
    if (existingCardIds.has(cardId)) {
      cardId = uid("card");
    }

    existingCardIds.add(cardId);
    const nextGroupId = groupIdMap.get(card.groupId) ?? card.groupId;
    nextState.cards.push({
      ...card,
      id: cardId,
      groupId: nextGroupId,
      order: nextState.cards.filter((item) => item.groupId === nextGroupId).length,
      updatedAt: new Date().toISOString()
    });
  });

  nextState.preferences = imported.preferences;
  nextState.meta.lastImportAt = new Date().toISOString();
  return normalizeState(nextState);
}

function flattenBookmarkTree(node, parents = [], entries = [], folders = []) {
  const title = node.title?.trim() || (node.id === "0" ? "Bookmarks" : "Untitled folder");
  const nextParents = node.id === "0" ? parents : [...parents, title];

  if (node.url) {
    entries.push({
      title: node.title?.trim() || node.url,
      url: node.url,
      path: parents.join(" / ")
    });
    return { entries, folders };
  }

  folders.push({
    id: node.id,
    title,
    path: nextParents.join(" / ")
  });

  (node.children ?? []).forEach((child) => flattenBookmarkTree(child, nextParents, entries, folders));
  return { entries, folders };
}

export async function listBookmarkFolders() {
  const tree = await chrome.bookmarks.getTree();
  const root = tree?.[0];
  if (!root) {
    return [];
  }

  const { folders } = flattenBookmarkTree(root);
  return folders;
}

function findNodeById(node, id) {
  if (node.id === id) {
    return node;
  }

  for (const child of node.children ?? []) {
    const match = findNodeById(child, id);
    if (match) {
      return match;
    }
  }

  return null;
}

export async function importBookmarkFolderIntoState(currentState, options) {
  const state = structuredClone(normalizeState(currentState));
  const tree = await chrome.bookmarks.getTree();
  const root = tree?.[0];
  const folderNode = root ? findNodeById(root, options.folderId) : null;

  if (!folderNode) {
    throw new Error("The selected bookmark folder could not be found.");
  }

  const { entries } = flattenBookmarkTree(folderNode, []);
  if (!entries.length) {
    throw new Error("The selected folder does not contain bookmark URLs.");
  }

  let targetGroupId = options.targetGroupId;
  if (options.createGroup || !targetGroupId) {
    targetGroupId = uid("grp");
    state.groups.push({
      id: targetGroupId,
      title: folderNode.title?.trim() || "Imported bookmarks",
      order: state.groups.length,
      pinned: false,
      source: "personal",
      locked: false,
      workspaceId: "workspace-personal",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
  }

  const existingCanonical = new Set(state.cards.map((card) => canonicalizeUrl(card.url)));
  let order = state.cards.filter((card) => card.groupId === targetGroupId).length;

  entries.forEach((entry) => {
    const normalizedUrl = normalizeUrl(entry.url);
    const canonicalUrl = canonicalizeUrl(normalizedUrl);

    state.cards.push({
      id: uid("card"),
      groupId: targetGroupId,
      title: entry.title,
      url: normalizedUrl,
      note: existingCanonical.has(canonicalUrl)
        ? `Imported duplicate from ${entry.path || "browser bookmarks"}`
        : entry.path || "",
      tags: splitTags("imported, bookmark"),
      accent: "#5f8571",
      order,
      pinned: false,
      openInNewTab: false,
      thumbnail: {
        mode: "none",
        value: ""
      },
      source: "personal",
      locked: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastOpenedAt: null
    });

    existingCanonical.add(canonicalUrl);
    order += 1;
  });

  return {
    state: normalizeState(state),
    importedCount: entries.length
  };
}
