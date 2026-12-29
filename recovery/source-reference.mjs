// Isolated test reference reconstructed from the staging bundle.
 // This is not the original TypeScript source and is not imported by the Worker.

const ALLOWED_REPOS = new Set([
  "aradava/proxy-atlas",
  "AzadNetCH/Clash",
  "panel-zeus/Z-E-U-S"
]);
const DATA_EXTENSIONS = /\.(txt|json|csv|yaml|yml|conf|list)$/i;
const MAX_FILES_PER_SYNC = 50;

export function safeRepo(repo) {
  if (!ALLOWED_REPOS.has(repo)) throw new Error("Repository is not allowlisted");
  return repo;
}

export function isDataFilePath(path) {
  return DATA_EXTENSIONS.test(path);
}

export function countryCodeFromSourcePath(path) {
  const match = /^results\/countries\/([A-Z]{2})\//.exec(path) ?? /^(?:proxy|proxy_vip)\/([A-Z]{2})\.txt$/.exec(path);
  const code = match?.[1];
  if (!code) return "ZZ";
  const name = new Intl.DisplayNames(["fa"], { type: "region" }).of(code);
  return name && name !== code ? code : "ZZ";
}

export function selectFilesForSync(files, history, limit = MAX_FILES_PER_SYNC) {
  const previous = new Map(history.map((item) => [item.path, item]));
  return [...files].sort((a, b) => {
    const oldA = previous.get(a.path);
    const oldB = previous.get(b.path);
    const priority = (file, old) => {
      if (!old) return 0;
      if (old.status !== "fetched" || !old.last_fetched_at) return 1;
      if (file.sha && old.content_sha && file.sha !== old.content_sha) return 0;
      return 2;
    };
    const rankA = priority(a, oldA);
    const rankB = priority(b, oldB);
    if (rankA !== rankB) return rankA - rankB;
    const ageA = oldA?.last_fetched_at ? Date.parse(oldA.last_fetched_at) || 0 : 0;
    const ageB = oldB?.last_fetched_at ? Date.parse(oldB.last_fetched_at) || 0 : 0;
    return ageA - ageB || a.path.localeCompare(b.path);
  }).slice(0, limit);
}
