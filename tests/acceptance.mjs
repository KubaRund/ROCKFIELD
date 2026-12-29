import {execFileSync} from 'node:child_process'
import {readdirSync} from 'node:fs'
import {join} from 'node:path'

if(!process.env.RF_PLAYWRIGHT)throw Error('Set RF_PLAYWRIGHT first. Browser tests are required.')
const folders=['server','mobile','admin','data-quality/tests','tests','tools']
const tests=folders.flatMap(d=>readdirSync(d).filter(n=>n.endsWith('.test.mjs')).map(n=>join(d,n)))
const run=(...args)=>execFileSync(process.execPath,args,{stdio:'inherit',windowsHide:true})
run('--test','--test-concurrency=1',...tests)
run('data-quality/tests/integration.mjs')
run('android/build.mjs')
