import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {brand} from '../src/brand.js'

const archive=brand.pluginId+'-'+brand.version+'-macOS.zip'
const command='安装并打开.command'
const inspect=dir=>JSON.parse(execFileSync('orca',['plugin','inspect',dir,'--json'])).result
const original=inspect('release/plugin')
assert.equal(original.plugin.pluginKey,'local.'+brand.pluginId)
assert.equal(original.plugin.version,brand.version)
assert.ok(fs.readFileSync('release/'+command,'utf8').includes(original.contentHash))
fs.mkdirSync('.tmp',{recursive:true})
const tmp=fs.mkdtempSync(path.resolve('.tmp/pack-'))
try{
 const packed=path.join(tmp,archive)
 // Mark the Chinese installer name as UTF-8 even for readers without macOS locale defaults.
 execFileSync('python3',['-c',`
from pathlib import Path
import sys, zipfile
with zipfile.ZipFile(sys.argv[1], 'w', zipfile.ZIP_DEFLATED) as archive:
    for file in [*sorted(Path('plugin').rglob('*')), Path(sys.argv[2])]:
        if file.is_file():
            archive.write(file)
`,packed,command],{cwd:'release'})
 execFileSync('unzip',['-q',packed,'-d',tmp])
 fs.accessSync(path.join(tmp,command),fs.constants.X_OK)
 assert.equal(inspect(path.join(tmp,'plugin')).contentHash,original.contentHash)
 const files=[command,...fs.readdirSync('release/plugin',{recursive:true}).map(f=>'plugin/'+f).filter(f=>fs.statSync('release/'+f).isFile())].sort()
 const extracted=fs.readdirSync(tmp,{recursive:true}).filter(f=>f!==archive&&fs.statSync(path.join(tmp,f)).isFile()).sort()
 assert.deepEqual(extracted,files)
 const sha256=bytes=>createHash('sha256').update(bytes).digest('hex')
 const hashes={}
 for(const file of files){
  const bytes=fs.readFileSync(path.join(tmp,file))
  assert.ok(bytes.equals(fs.readFileSync('release/'+file)),file)
  hashes[file]=sha256(bytes)
 }
 fs.renameSync(packed,'release/'+archive)
 const offline=brand.pluginId+'-'+brand.version+'-offline.html'
 fs.copyFileSync('release/index.html','release/'+offline)
 const offlineSha256=sha256(fs.readFileSync('release/'+offline))
 const report={offline,offlineSha256,archive,sha256:sha256(fs.readFileSync('release/'+archive)),contentHash:original.contentHash,executable:true,files:hashes}
 fs.writeFileSync('proof/archive.json',JSON.stringify(report,null,2)+'\n')
 console.log(files.length+' files verified',report.sha256)
 console.log(archive,original.contentHash)
}finally{fs.rmSync(tmp,{recursive:true})}
