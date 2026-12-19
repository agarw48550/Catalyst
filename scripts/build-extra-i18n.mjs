import fs from 'node:fs'
import path from 'node:path'

const en = JSON.parse(fs.readFileSync('/tmp/en-full.json', 'utf8'))

function writeLang(code, dict) {
  const missing = Object.keys(en).filter((key) => !(key in dict))
  const extra = Object.keys(dict).filter((key) => !(key in en))
  const identical = Object.keys(en).filter((key) => dict[key] === en[key] && key !== 'builder.linkedin' && key !== 'resume.pdfButton')
  if (missing.length || extra.length || identical.length) {
    console.error(code, { missing, extra, identical })
    process.exitCode = 1
  }
  fs.writeFileSync(path.join('lib/i18n/extra', `${code}.json`), `${JSON.stringify(dict, null, 2)}\n`)
  console.log('wrote', code, Object.keys(dict).length)
}

export { en, writeLang }
