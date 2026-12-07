// Small helper functions shared by the pages.

export const VERSION_STATUSES = ['Planned', 'In Progress', 'Testing', 'Released'];
export const SCENARIO_STATUSES = ['Not Run', 'Passed', 'Failed', 'Blocked'];
export const FIX_STATUSES = ['Open', 'In Progress', 'Done', "Won't Fix"];
export const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
export const APP_COLORS = ['#4f7cff', '#16a34a', '#e11d48', '#f59e0b', '#8b5cf6', '#0891b2', '#db2777', '#64748b'];

export function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function timeAgo(iso) {
  if (!iso) return '';
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + ' min ago';
  if (s < 86400) return Math.floor(s / 3600) + ' h ago';
  if (s < 86400 * 30) return Math.floor(s / 86400) + ' d ago';
  return formatDate(iso);
}

export function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Splits "1.4.2" (or "v1.4.2-beta") into numbers. */
export function parseVersion(v) {
  const m = String(v || '').match(/(\d+)(?:\.(\d+))?(?:\.(\d+))?/);
  if (!m) return [0, 0, 0];
  return [Number(m[1] || 0), Number(m[2] || 0), Number(m[3] || 0)];
}

export function compareVersions(a, b) {
  const x = parseVersion(a);
  const y = parseVersion(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

export function bumpVersion(v, part) {
  const [ma, mi, pa] = parseVersion(v);
  if (part === 'major') return `${ma + 1}.0.0`;
  if (part === 'minor') return `${ma}.${mi + 1}.0`;
  return `${ma}.${mi}.${pa + 1}`;
}

/** Newest version record of an app (by version number). */
export function latestVersion(versions, projectId) {
  const list = versions.filter((v) => v.projectId === projectId);
  if (!list.length) return null;
  return list.slice().sort((a, b) => compareVersions(b.version, a.version))[0];
}

/** Turns git@github.com:me/app.git into https://github.com/me/app */
export function normalizeRepoUrl(url) {
  if (!url) return '';
  let u = url.trim();
  const ssh = u.match(/^git@([^:]+):(.+)$/);
  if (ssh) u = `https://${ssh[1]}/${ssh[2]}`;
  return u.replace(/\.git$/, '').replace(/\/$/, '');
}

export function commitUrl(repoUrl, hash) {
  const base = normalizeRepoUrl(repoUrl);
  if (!base || !hash || !/^https?:\/\//.test(base)) return '';
  if (base.includes('bitbucket.org')) return `${base}/commits/${hash}`;
  if (base.includes('gitlab')) return `${base}/-/commit/${hash}`;
  return `${base}/commit/${hash}`;
}

export function branchUrl(repoUrl, branch) {
  const base = normalizeRepoUrl(repoUrl);
  if (!base || !branch || !/^https?:\/\//.test(base)) return '';
  if (base.includes('bitbucket.org')) return `${base}/src/${branch}`;
  if (base.includes('gitlab')) return `${base}/-/tree/${branch}`;
  return `${base}/tree/${branch}`;
}

export function isUrl(s) {
  return /^https?:\/\//i.test(String(s || '').trim());
}

/** Shows a path relative to the app folder when it is inside it. */
export function shortPath(path, root) {
  if (!path) return '';
  if (root) {
    const p = path.replace(/\\/g, '/').toLowerCase();
    const r = root.replace(/\\/g, '/').replace(/\/$/, '').toLowerCase();
    if (p.startsWith(r + '/')) return '…' + path.slice(r.length);
  }
  return path;
}

export function matches(obj, query, fields) {
  if (!query) return true;
  const q = query.toLowerCase();
  return fields.some((f) => String(obj[f] || '').toLowerCase().includes(q));
}

/** MUI colour name for a status chip. */
export function statusColor(status) {
  switch (status) {
    case 'Passed': case 'Released': case 'Done': case 'Applied': return 'success';
    case 'Failed': return 'error';
    case 'Blocked': case 'Not applied': case 'Testing': return 'warning';
    case 'In Progress': case 'Open': return 'info';
    default: return 'default';
  }
}
