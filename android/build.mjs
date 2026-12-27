// Run from the repository root with Node 24, JDK 17+ and Android SDK 36.
import {mkdirSync, mkdtempSync, existsSync, readFileSync, writeFileSync, readdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {stage,verifyContents} from './assets.mjs'

const env=process.env
const platform=join(env.RF_PLATFORM||join(env.ANDROID_HOME,'platforms','android-36'),'android.jar')
const tools=env.RF_BUILD_TOOLS||join(env.ANDROID_HOME,'build-tools','36.0.0')
const j=exe=>join(env.JAVA_HOME,'bin',exe)
const tool=exe=>join(tools,exe)
function run(command,...args){
  execFileSync(command,args,{stdio:'inherit',windowsHide:true})
}
mkdirSync('build',{recursive:true})
const tmp=mkdtempSync(resolve('build','apk-'))
const dir=name=>{const p=join(tmp,name);mkdirSync(p);return p}
const assets=dir('assets'),classes=dir('classes'),dex=dir('dex')
const res=join(tmp,'res.zip'),base=join(tmp,'base.apk'),aligned=join(tmp,'aligned.apk')
stage(assets)
run(tool('aapt2'),'compile','--dir','android/res','-o',res)
run(tool('aapt2'),'link','--manifest','android/AndroidManifest.xml','-I',platform,'-A',assets,'-o',base,res)
run(j('javac'),'-encoding','UTF-8','--release','8','-classpath',platform,'-d',classes,
  ...readdirSync('android').filter(f=>f.endsWith('.java')).map(f=>join('android',f)))
const jar=join(tmp,'classes.jar')
run(j('jar'),'cf',jar,'-C',classes,'.')
run(j('java'),'-cp',tool('lib/d8.jar'),'com.android.tools.r8.D8','--min-api','29','--lib',platform,'--output',dex,jar)
run(j('jar'),'uf',base,'-C',dex,'classes.dex')
run(tool('zipalign'),'-f','4',base,aligned)

// This key is local to the test installation. Never use for production releases.
mkdirSync('.local',{recursive:true})
const key='.local/rockfield-test.p12', pw='.local/signing-pass'
if(!existsSync(key)){
  writeFileSync(pw,randomBytes(32).toString('hex'),{mode:0o600,flag:'wx'})
  run(j('keytool'),'-genkeypair','-keystore',key,'-alias','test','-keyalg','RSA','-keysize','3072',
    '-validity','3650','-storepass:file',pw,'-dname','CN=ROCKFIELD local test')
}
const out='build/ROCKFIELD-test.apk'
run(j('java'),'-jar',tool('lib/apksigner.jar'),'sign','--ks',key,'--ks-pass','file:'+pw,'--out',out,aligned)
verifyContents(execFileSync(j('jar'),['tf',out],{encoding:'utf8'}).trim().split(/\r?\n/))
run(process.execPath,'--test','tests/apk.mjs')
