// QA APO-515 R4: compila la web igual que dev sin cambiar de rama; los archivos del cliente que difieren de QA_SHA se leen de Git.
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import base from '../../../../apps/client/vite.config.ts'
const R = path.resolve(import.meta.dirname, '../../../..').replaceAll('\\', '/'), SHA = process.env.QA_SHA, git = (...a) => execFileSync('git', ['-C', R, ...a], { encoding: 'utf8', maxBuffer: 1e8 })
const difieren = git('diff', '--name-only', SHA, '--', 'apps/client/src', 'packages').trim().split('\n').filter(Boolean)
console.log('tomados de', SHA, ':', difieren.join(', ') || 'ninguno')
const plugin = { name: 'qa-dev', enforce: 'pre', load(id) { const f = difieren.find((x) => id.replaceAll('\\', '/') === `${R}/${x}`); return f ? git('show', `${SHA}:${f}`) : null } }
export default async (env) => { const c = typeof base === 'function' ? await base(env) : base; return { ...c, root: R + '/apps/client', plugins: [plugin, ...(c.plugins ?? [])] } }
