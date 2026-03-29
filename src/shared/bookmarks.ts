import type { BrowserBookmarkFolder, CardRecord } from "./types";
import { createId, normalizeUrl, nowIso } from "./utils";

function countBookmarkUrls(node: chrome.bookmarks.BookmarkTreeNode): number {
  if (node.url) {
    return 1;
  }

  return (node.children || []).reduce((total, child) => total + countBookmarkUrls(child), 0);
}

function walkFolders(
  nodes: chrome.bookmarks.BookmarkTreeNode[],
  path: string[],
  folders: BrowserBookmarkFolder[]
): void {
  for (const node of nodes) {
    if (!node.children?.length) {
      continue;
    }

    const nextPath = [...path, node.title || "Bookmarks"];
    const itemCount = countBookmarkUrls(node);

    if (itemCount > 0 && node.id) {
      folders.push({
        id: node.id,
        title: node.title || "Bookmarks",
        itemCount,
        path: nextPath.join(" / ")
      });
    }

    walkFolders(node.children, nextPath, folders);
  }
}

function flattenBookmarks(
  nodes: chrome.bookmarks.BookmarkTreeNode[],
  targetGroupId: string,
  result: CardRecord[],
  path: string[]
): void {
  for (const node of nodes) {
    if (node.url) {
      try {
        const url = normalizeUrl(node.url);
        const stamp = nowIso();

        result.push({
          id: createId("card"),
          groupId: targetGroupId,
          title: node.title || new URL(url).hostname,
          url,
          note: path.length ? `Imported from ${path.join(" / ")}` : undefined,
          tag: "Imported",
          accentColor: undefined,
          thumbnailMode: "none",
          pinned: false,
          order: result.length,
          createdAt: stamp,
          updatedAt: stamp,
          usageCount: 0,
          source: "personal",
          openMode: "current"
        });
      } catch {
        continue;
      }

      continue;
    }

    if (node.children?.length) {
      flattenBookmarks(node.children, targetGroupId, result, [...path, node.title || "Folder"]);
    }
  }
}

export async function listBookmarkFolders(): Promise<BrowserBookmarkFolder[]> {
  const tree = await chrome.bookmarks.getTree();
  const folders: BrowserBookmarkFolder[] = [];
  walkFolders(tree, [], folders);

  return folders.sort((left, right) => left.path.localeCompare(right.path));
}

export async function importBookmarkFolderToCards(folderId: string, targetGroupId: string): Promise<CardRecord[]> {
  const tree = await chrome.bookmarks.getSubTree(folderId);
  const cards: CardRecord[] = [];
  flattenBookmarks(tree, targetGroupId, cards, []);
  return cards;
}
