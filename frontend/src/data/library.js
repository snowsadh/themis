import archiveBriefs from "./archiveBriefs.json";

export function caseFile(item) {
  return archiveBriefs[item.id] || {
    headline: item.subtitle || item.issues[0] || item.title,
    brief: item.facts,
  };
}

const storageKey = "themis.customCases";

export function readCustomCases() {
  try {
    const legacy = JSON.parse(localStorage.getItem(storageKey) || "[]");
    const items = Object.keys(localStorage)
      .filter((key) => key.startsWith("themis.case."))
      .map((key) => JSON.parse(localStorage.getItem(key)))
      .sort((a, b) => b.savedAt - a.savedAt);
    const valid = [...items, ...(Array.isArray(legacy) ? legacy : [])].filter(
      (item) =>
        typeof item?.id === "string" &&
        item.category === "Your moot" &&
        typeof item.title === "string" &&
        typeof item.facts === "string" &&
        [item.issues, item.precedents].every(
          (list) =>
            Array.isArray(list) &&
            list.every((value) => typeof value === "string"),
        ),
    );
    const unique = new Map();
    for (const item of valid) if (!unique.has(item.id)) unique.set(item.id, item);
    return [...unique.values()];
  } catch {
    return [];
  }
}

export function writeCustomCase(item) {
  try {
    localStorage.setItem(
      "themis.case." + item.id,
      JSON.stringify({ ...item, savedAt: Date.now() }),
    );
    return true;
  } catch {
    return false;
  }
}

export function filterCases(items, query, category) {
  const words = query.trim().toLowerCase().split(/\s+/);
  return items.filter((item) => {
    if (category && item.category !== category) return false;
    const searchable = [
      item.title,
      caseFile(item).brief,
      caseFile(item).headline,
      item.category,
      item.subtitle,
      ...item.issues,
      ...item.precedents,
      item.petitioner_stand,
      item.respondent_stand,
    ]
      .join(" ")
      .toLowerCase();
    return words.every((word) => searchable.includes(word));
  });
}

export function caseOverview(facts, maxLength = 480) {
  if (facts.length <= maxLength) return facts;
  const end = facts.lastIndexOf(" ", maxLength);
  return `${facts.slice(0, end > 0 ? end : maxLength).trimEnd()}…`;
}

const setupKey = "themis.setup.v1";

export function readSetupDraft() {
  try {
    return JSON.parse(sessionStorage.getItem(setupKey));
  } catch {
    return null;
  }
}

export function saveSetupDraft(draft) {
  try {
    if (draft) sessionStorage.setItem(setupKey, JSON.stringify(draft));
    else sessionStorage.removeItem(setupKey);
  } catch {
    // The setup form still works when this tab cannot save a draft.
  }
}
