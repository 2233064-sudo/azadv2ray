const API = "https://api.github.com";
const RAW = "https://raw.githubusercontent.com";
const ALLOWED_REPOS = new Set([
  "aradava/proxy-atlas",
  "AzadNetCH/Clash",
  "panel-zeus/Z-E-U-S"
]);
const DATA_EXTENSIONS = /\.(txt|json|csv|yaml|yml|conf|list)$/i;

export interface GithubFile {
  path: string;
  type: string;
  size: number;
  sha: string;
  download_url: string | null;
}

function safeRepo(repo: string): string {
  if (!ALLOWED_REPOS.has(repo)) throw new Error("Repository is not allowlisted");
  return repo;
}

export async function listRepositoryDataFiles(repo: string, branch = "main", token?: string): Promise<GithubFile[]> {
  safeRepo(repo);
  if (!/^[A-Za-z0-9._/-]{1,100}$/.test(branch) || branch.includes("..")) throw new Error("Invalid branch");
  const headers: Record<string, string> = {
    "Accept": "application/vnd.github+json",
    "User-Agent": "AZADV2RAY-Source-Manager",
    "X-GitHub-Api-Version": "2022-11-28"
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${API}/repos/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`, {
    headers,
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error(`GitHub tree request failed: ${response.status}`);
  const data = await response.json() as { tree?: GithubFile[]; truncated?: boolean };
  if (data.truncated) throw new Error("Repository tree truncated; refusing incomplete inventory");
  return (data.tree ?? []).filter(f => f.type === "blob" && DATA_EXTENSIONS.test(f.path))
    .map(f => ({
      ...f,
      download_url: `${RAW}/${repo}/${encodeURIComponent(branch)}/${f.path.split("/").map(encodeURIComponent).join("/")}`
    }));
}
