import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {verifyContents} from '../android/assets.mjs'

test('signed test APK has a launcher, no background location and only client assets',()=>{
  const apk='build/ROCKFIELD-test.apk'
  assert.ok(existsSync(apk),'Build the APK before acceptance')
  const j=name=>join(process.env.JAVA_HOME,'bin',name)
  const tool=name=>join(process.env.RF_BUILD_TOOLS||join(process.env.ANDROID_HOME,'build-tools','36.0.0'),name)
  const run=(cmd,...args)=>execFileSync(cmd,args,{encoding:'utf8'}).trim()
  verifyContents(run(j('jar'),'tf',apk).split(/\r?\n/))
  const meta=run(tool('aapt'),'dump','badging',apk)
  assert.match(meta,/launchable-activity: name='cz.rockfield.guide.MainActivity'/)
  assert.doesNotMatch(meta,/ACCESS_BACKGROUND_LOCATION|READ_EXTERNAL_STORAGE|INSTALL_PACKAGES|application-debuggable/)
  assert.match(run(j('java'),'-jar',tool('lib/apksigner.jar'),'verify','--verbose',apk),/Verified using v3 scheme .*true/)
})
