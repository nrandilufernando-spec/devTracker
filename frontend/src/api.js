// All calls from the UI to the Java backend go through this file.

const params = new URLSearchParams(window.location.search);
const TOKEN = params.get('token') || 'dev';

async function request(method, path, body) {
  const res = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Token': TOKEN },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch (e) {
    data = { error: text };
  }
  if (!res.ok) throw new Error((data && data.error) || res.statusText || 'Request failed');
  return data;
}

export const api = {
  // ---- data
  db: (activity) => request('GET', '/db' + (activity ? `?activity=${activity}` : '')),
  activity: () => request('GET', '/activity'),
  create: (collection, obj) => request('POST', `/${collection}`, obj),
  update: (collection, id, obj) => request('PUT', `/${collection}/${id}`, obj),
  remove: (collection, id) => request('DELETE', `/${collection}/${id}`),
  addNote: (fixId, text) => request('POST', `/fixes/${fixId}/notes`, { text }),
  deleteNote: (fixId, noteId) => request('DELETE', `/fixes/${fixId}/notes/${noteId}`),
  clearActivity: () => request('DELETE', '/activity'),

  // ---- backups / files
  backup: () => request('POST', '/backup'),
  restore: (name) => request('POST', '/backup/restore', { name }),
  exportData: () => request('POST', '/export'),
  importData: () => request('POST', '/import'),

  // ---- operating system
  ping: () => request('GET', '/system/ping'),
  info: () => request('GET', '/system/info'),
  checkPaths: (paths) => request('POST', '/system/check-paths', { paths }),
  openFolder: (path) => request('POST', '/system/open-folder', { path }),
  openFile: (path) => request('POST', '/system/open-file', { path }),
  openVsCode: (path) => request('POST', '/system/open-vscode', { path }),
  openUrl: (url) => request('POST', '/system/open-url', { url }),
  gitInfo: (path) => request('POST', '/system/git-info', { path }),
  chooseFolder: (title, start) => request('POST', '/system/choose-folder', { title, start }),
  chooseFile: (title, start) => request('POST', '/system/choose-file', { title, start }),
  openDataFolder: () => request('POST', '/system/open-data-folder'),
  copy: async (text) => {
    try {
      await request('POST', '/system/copy', { text });
    } catch (e) {
      // browser mode: fall back to the web clipboard
      await navigator.clipboard.writeText(text);
    }
  },
};
