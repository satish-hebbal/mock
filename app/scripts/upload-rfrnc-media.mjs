/**
 * Upload the rfrnc videos to github.com/satish-hebbal/rfrnc-media one file
 * per request through GitHub's API, instead of git push. The connection here
 * drops now and then, which kills a push's single long upload; a drop here
 * costs one small request, retried at once.
 *
 *   GH_TOKEN=... node scripts/upload-rfrnc-media.mjs
 *
 * Files already on GitHub are skipped, so it is safe to rerun.
 */
import fs from 'node:fs'
import path from 'node:path'

const REPO = 'satish-hebbal/rfrnc-media'
const dir = path.resolve(import.meta.dirname, '../assets-src/rfrnc-media')
const token = process.env.GH_TOKEN
if (!token) throw new Error('set GH_TOKEN')
const api = async (p, init = {}) => {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(`https://api.github.com/repos/${REPO}${p}`, {
        ...init,
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(120_000),
      })
      if (r.ok) return await r.json()
      // a 400 page in HTML (not GitHub's JSON) is a request cut short by a dropped connection: retry it
      const body = await r.text()
      const cut = r.status === 400 && body.trimStart().startsWith('<')
      if (r.status < 500 && r.status !== 408 && r.status !== 429 && !cut) throw Object.assign(new Error(`${r.status} ${body.slice(0, 200)}`), { fatal: true })
      throw new Error(`HTTP ${r.status}`)
    } catch (e) {
      if (e.fatal || i === 30) throw e
      await new Promise((ok) => setTimeout(ok, Math.min(30, 3 * i) * 1000))
    }
  }
}

const head = await api('/git/ref/heads/main')
let parent = head.object.sha
const baseTree = (await api(`/git/commits/${parent}`)).tree.sha
const have = new Set((await api(`/git/trees/${baseTree}?recursive=1`)).tree.map((t) => t.path))
const todo = fs.readdirSync(dir).filter((f) => f.endsWith('.mp4') && !f.endsWith('.part.mp4') && !have.has(f)).sort()
console.log(`${have.size} files on GitHub, ${todo.length} to upload`)

let tree = baseTree
let done = 0
const queue = [...todo]
const pending = []
const commit = async () => {
  if (!pending.length) return
  const batch = pending.splice(0)
  tree = (await api('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: tree, tree: batch }) })).sha
  parent = (await api('/git/commits', { method: 'POST', body: JSON.stringify({ message: `Add ${batch.length} recordings`, tree, parents: [parent] }) })).sha
  await api('/git/refs/heads/main', { method: 'PATCH', body: JSON.stringify({ sha: parent }) })
  console.log(`${done}/${todo.length} up`)
}
let committing = Promise.resolve()
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let f; (f = queue.shift()); ) {
      const content = fs.readFileSync(path.join(dir, f)).toString('base64')
      const blob = await api('/git/blobs', { method: 'POST', body: JSON.stringify({ content, encoding: 'base64' }) })
      pending.push({ path: f, mode: '100644', type: 'blob', sha: blob.sha })
      done++
      if (pending.length >= 50) committing = committing.then(commit)
    }
  }),
)
await committing.then(commit)
console.log(`done: ${have.size + done} files on GitHub`)
