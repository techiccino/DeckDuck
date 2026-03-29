import type { AppState, CardRecord, GroupRecord, PaletteItem, SearchResult } from "./types";
import { compactUrlLabel, compareText, getEffectiveManagedSettings, isCompanyMode } from "./utils";

function scoreTextMatch(haystack: string, query: string): number {
  const normalizedHaystack = haystack.toLowerCase();
  const normalizedQuery = query.toLowerCase();

  if (!normalizedQuery) {
    return 0;
  }

  if (normalizedHaystack === normalizedQuery) {
    return 150;
  }

  if (normalizedHaystack.startsWith(normalizedQuery)) {
    return 90;
  }

  if (normalizedHaystack.includes(normalizedQuery)) {
    return 60;
  }

  return 0;
}

export function searchCards(state: AppState, query: string, groups: GroupRecord[], cards: CardRecord[]): SearchResult[] {
  const normalizedQuery = query.trim().toLowerCase();

  if (!normalizedQuery) {
    return [];
  }

  const groupById = new Map(groups.map((group) => [group.id, group]));
  const recentOrder = new Map(state.recent.cardIds.map((cardId, index) => [cardId, index]));
  const activeGroupId = state.personal.preferences.lastActiveGroupId;

  return cards
    .map((card) => {
      const group = groupById.get(card.groupId);
      const titleScore = scoreTextMatch(card.title, normalizedQuery);
      const noteScore = scoreTextMatch(card.note || "", normalizedQuery);
      const tagScore = scoreTextMatch(card.tag || "", normalizedQuery);
      const urlScore = scoreTextMatch(card.url, normalizedQuery);
      const hostScore = scoreTextMatch(compactUrlLabel(card.url), normalizedQuery);
      const groupScore = scoreTextMatch(group?.name || "", normalizedQuery);
      const recentScore = recentOrder.has(card.id) ? Math.max(0, 18 - recentOrder.get(card.id)!) : 0;
      const contextualScore =
        (card.groupId === activeGroupId ? 22 : 0) +
        (card.pinned ? 12 : 0) +
        recentScore +
        Math.min(card.usageCount, 8);
      const score =
        titleScore * 2 +
        noteScore +
        tagScore +
        urlScore +
        hostScore +
        groupScore +
        contextualScore;

      if (!score) {
        return null;
      }

      let reason = "Matched title";
      if (!titleScore && noteScore) {
        reason = "Matched note";
      } else if (!titleScore && tagScore) {
        reason = "Matched tag";
      } else if (!titleScore && (hostScore || urlScore)) {
        reason = "Matched link";
      } else if (!titleScore && groupScore) {
        reason = "Matched group";
      }

      return {
        card,
        group,
        score,
        reason
      } satisfies SearchResult;
    })
    .filter(Boolean)
    .sort((left, right) => {
      if (left!.score !== right!.score) {
        return right!.score - left!.score;
      }

      if ((left!.group?.id === activeGroupId) !== (right!.group?.id === activeGroupId)) {
        return left!.group?.id === activeGroupId ? -1 : 1;
      }

      return compareText(left!.card.title, right!.card.title);
    }) as SearchResult[];
}

export function buildCommandPaletteItems(
  state: AppState,
  groups: GroupRecord[],
  cards: CardRecord[],
  activeGroupId?: string
): PaletteItem[] {
  const recentOrder = new Map(state.recent.cardIds.map((cardId, index) => [cardId, index]));
  const groupById = new Map(groups.map((group) => [group.id, group]));

  const sortedCards = [...cards].sort((left, right) => {
    const leftRecent = recentOrder.has(left.id) ? recentOrder.get(left.id)! : Number.MAX_SAFE_INTEGER;
    const rightRecent = recentOrder.has(right.id) ? recentOrder.get(right.id)! : Number.MAX_SAFE_INTEGER;

    if (leftRecent !== rightRecent) {
      return leftRecent - rightRecent;
    }

    const leftCurrent = left.groupId === activeGroupId;
    const rightCurrent = right.groupId === activeGroupId;

    if (leftCurrent !== rightCurrent) {
      return leftCurrent ? -1 : 1;
    }

    if (left.pinned !== right.pinned) {
      return left.pinned ? -1 : 1;
    }

    return compareText(left.title, right.title);
  });

  const bookmarkItems = sortedCards.map((card) => {
    const group = groupById.get(card.groupId);
    const host = compactUrlLabel(card.url);
    const recentPosition = recentOrder.get(card.id);
    const priority =
      (recentPosition !== undefined ? Math.max(0, 48 - recentPosition * 4) : 0) +
      (card.groupId === activeGroupId ? 26 : 0) +
      (card.pinned ? 10 : 0) +
      Math.min(card.usageCount, 10);

    return {
      id: `bookmark-${card.id}`,
      type: "bookmark",
      title: card.title,
      subtitle: `${group?.name || "Group"} - ${host}`,
      keywords: [card.note || "", card.tag || "", group?.name || "", host, card.url].filter(Boolean),
      defaultVisible: recentOrder.has(card.id),
      priority,
      cardId: card.id,
      groupId: card.groupId
    } satisfies PaletteItem;
  });

  const groupItems = groups.map((group) => ({
    id: `group-${group.id}`,
    type: "group",
    title: group.name,
    subtitle: group.id === activeGroupId ? "Current group" : group.source === "managed" ? "Managed group" : "Group",
    keywords: [group.pinned ? "pinned" : "", group.source === "managed" ? "company managed" : ""].filter(Boolean),
    defaultVisible: true,
    priority: (group.id === activeGroupId ? 30 : 0) + (group.pinned ? 12 : 0),
    groupId: group.id
  })) satisfies PaletteItem[];

  const actionItems: PaletteItem[] = [
    {
      id: "action-new-card",
      type: "action",
      title: "Add bookmark",
      subtitle: "Create a new card in the current group",
      defaultVisible: true,
      priority: 18,
      keywords: ["new", "bookmark", "card", "create"],
      actionId: "new-card"
    },
    {
      id: "action-new-card-clipboard",
      type: "action",
      title: "Paste bookmark from clipboard",
      subtitle: "Open quick add and prefill a URL from your clipboard when possible",
      defaultVisible: true,
      priority: 16,
      keywords: ["paste", "clipboard", "quick add", "url"],
      actionId: "new-card-clipboard"
    },
    {
      id: "action-new-group",
      type: "action",
      title: "Add group",
      subtitle: "Create a new top tab",
      defaultVisible: true,
      priority: 16,
      keywords: ["new", "group", "tab"],
      actionId: "new-group"
    },
    {
      id: "action-import-bookmarks",
      type: "action",
      title: "Import browser bookmarks",
      subtitle: "Jump straight to the Data section in settings",
      defaultVisible: true,
      priority: 12,
      keywords: ["import", "browser", "bookmarks", "settings"],
      actionId: "open-settings-section",
      actionValue: "data"
    },
    {
      id: "action-open-onboarding",
      type: "action",
      title: "Open tutorial",
      subtitle: "Revisit the DeckDuck onboarding walkthrough",
      defaultVisible: true,
      priority: 10,
      keywords: ["tutorial", "onboarding", "help", "guide"],
      actionId: "open-onboarding"
    },
    {
      id: "action-open-settings",
      type: "action",
      title: "Open settings",
      subtitle: isCompanyMode(state)
        ? "Adjust theme, layout, data, and company controls"
        : "Adjust theme, layout, and data controls",
      defaultVisible: true,
      priority: 12,
      keywords: ["settings", "preferences", "options", "theme", "layout"],
      actionId: "open-settings"
    },
    {
      id: "action-focus-mode",
      type: "action",
      title: state.personal.preferences.focusMode ? "Exit focus mode" : "Enter focus mode",
      subtitle: "Reduce chrome for a calmer workspace",
      defaultVisible: true,
      priority: 14,
      keywords: ["focus", "calm", "minimal"],
      actionId: "toggle-focus"
    }
  ];

  const managedSettings = getEffectiveManagedSettings(state);
  if (isCompanyMode(state) && managedSettings.endpointUrl) {
    actionItems.push({
      id: "action-refresh-managed",
      type: "action",
      title: "Refresh company content",
      subtitle: "Reload approved company groups and branding",
      defaultVisible: true,
      priority: 18,
      keywords: ["refresh", "company", "managed", "reload"],
      actionId: "refresh-managed"
    });
  }

  return [...bookmarkItems, ...groupItems, ...actionItems];
}

export function filterPaletteItems(items: PaletteItem[], query: string): PaletteItem[] {
  const normalizedQuery = query.trim().toLowerCase();

  if (!normalizedQuery) {
    return items.filter((item) => item.defaultVisible !== false);
  }

  return items
    .map((item) => {
      const haystacks = [
        item.title,
        item.subtitle || "",
        ...(item.keywords || [])
      ];
      const score = haystacks.reduce((total, current) => total + scoreTextMatch(current, normalizedQuery), 0);

      if (!score) {
        return null;
      }

      return {
        item,
        score: score + (item.priority || 0)
      };
    })
    .filter(Boolean)
    .sort((left, right) => right!.score - left!.score || compareText(left!.item.title, right!.item.title))
    .map((entry) => entry!.item);
}
