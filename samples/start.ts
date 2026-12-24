import { cpSync, readdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createServer } from 'vite'

const project = resolve(import.meta.dirname, '..')
const demo = join(project, '.demo')
const notes = join(demo, 'notes') // a folder named notes is left out of Git and live updates

rmSync(demo, { recursive: true, force: true })
for (const course of readdirSync(import.meta.dirname, { withFileTypes: true })) {
  if (course.isDirectory()) cpSync(join(import.meta.dirname, course.name), join(notes, course.name), { recursive: true })
}
process.env.NOTES_DIR = notes
process.env.PORT ??= '4322' // your own notes stay on 4321

const server = await createServer({ root: project, configFile: join(project, 'vite.config.ts'), cacheDir: join(project, 'node_modules/.vite-demo') })
await server.listen()
console.log('Sample notes. Changes are discarded the next time you run this.')
server.printUrls()
