// Fails if the built app contains anything that looks like a server secret
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const files = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name)
  return statSync(path).isDirectory() ? files(path) : [path]
})
try {
  process.loadEnvFile('.env.local')
} catch {
  // No local secrets to look for
}
const literal = ['SUPABASE_SECRET_KEY', 'ANTHROPIC_API_KEY', 'SEED_SUPER_ADMIN_PASSWORD', 'SEED_ADMIN_PASSWORD', 'SEED_DRIVER_PASSWORD']
  .map((name) => process.env[name]).filter((v): v is string => !!v && v.length >= 12)
const patterns = [/sb_secret_[A-Za-z0-9_-]{10,}/, /sk-ant-[A-Za-z0-9_-]{10,}/, /eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]*c2VydmljZV9yb2xl/]

const found = files('dist').filter((path) => {
  const text = readFileSync(path, 'latin1')
  return patterns.some((p) => p.test(text)) || literal.some((v) => text.includes(v))
})
if (found.length) {
  console.error(`Possible secret in: ${found.join(', ')}`)
  process.exit(1)
}
console.log(`No secrets found in ${files('dist').length} built files.`)
