// github.js: the app's only connection to your data.
//
// Your words live in words.json inside your PRIVATE GitHub repo. This file
// reads and writes that JSON file using GitHub's "contents" API, with the
// personal token you pasted on the Setup screen (it is stored only on this phone).

const API = "https://api.github.com";

export function getConfig() {
  return {
    owner: localStorage.getItem("lw_owner") || "Surendra676",
    repo: localStorage.getItem("lw_repo") || "learnword-words",
    token: localStorage.getItem("lw_token") || "",
  };
}

export function saveConfig({ owner, repo, token }) {
  localStorage.setItem("lw_owner", owner.trim());
  localStorage.setItem("lw_repo", repo.trim());
  localStorage.setItem("lw_token", token.trim());
}

export function isConfigured() {
  return Boolean(getConfig().token);
}

function headers() {
  return {
    Authorization: `Bearer ${getConfig().token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

// GitHub sends file contents as base64. These two helpers convert safely,
// including emoji and non-English letters (UTF-8).
function decode(b64) {
  const bytes = Uint8Array.from(atob(b64.replace(/\n/g, "")), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
function encode(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

// Read a JSON file. Returns { data, sha }. The "sha" is the file's version id;
// GitHub needs it when we save, so we never overwrite a newer version by accident.
export async function readJson(path, fallback) {
  const { owner, repo } = getConfig();
  const res = await fetch(`${API}/repos/${owner}/${repo}/contents/${path}?t=${Date.now()}`, {
    headers: headers(),
    cache: "no-store",
  });
  if (res.status === 404) return { data: fallback, sha: null };
  if (!res.ok) throw new Error(`GitHub said ${res.status} while reading ${path}`);
  const json = await res.json();
  return { data: JSON.parse(decode(json.content)), sha: json.sha };
}

async function writeJson(path, data, sha, message) {
  const { owner, repo } = getConfig();
  const body = { message, content: encode(JSON.stringify(data, null, 2) + "\n") };
  if (sha) body.sha = sha;
  const res = await fetch(`${API}/repos/${owner}/${repo}/contents/${path}`, {
    method: "PUT",
    headers: { ...headers(), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (res.status === 409 || res.status === 422) return null; // someone else saved first
  if (!res.ok) throw new Error(`GitHub said ${res.status} while saving ${path}`);
  return res.json();
}

// Change a file safely: read the newest version, apply `change`, save.
// If `change` returns false, nothing is saved.
// If the GitHub robot saved at the same moment, try again with its version.
export async function updateJson(path, fallback, change, message) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data, sha } = await readJson(path, fallback);
    const result = change(data);
    if (result === false) return { data, result }; // nothing to change, skip saving
    if (await writeJson(path, data, sha, message)) return { data, result };
  }
  throw new Error("Could not save: the file kept changing. Try again.");
}

// Quick check used by the Setup screen.
export async function testConnection() {
  const { owner, repo } = getConfig();
  const res = await fetch(`${API}/repos/${owner}/${repo}`, { headers: headers() });
  if (res.status === 401) throw new Error("The token is wrong or expired.");
  if (res.status === 404) throw new Error("Repo not found, or the token can't see it.");
  if (!res.ok) throw new Error(`GitHub said ${res.status}`);
  const info = await res.json();
  if (!info.private) throw new Error("Careful: this repo is PUBLIC. Make it private first.");
  return info;
}
