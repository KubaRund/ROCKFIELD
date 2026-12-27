import {createInterface} from 'node:readline/promises'
import {Writable} from 'node:stream'

// Never accept a passphrase in program arguments or emit it into logs.
export async function hidden(prompt){
  if(!process.stdin.isTTY||!process.stderr.isTTY)throw Error('Spusťte v soukromé interaktivní konzoli.')
  const silent=new Writable({write(_chunk,_encoding,done){done()}})
  const reader=createInterface({input:process.stdin,output:silent,terminal:true,historySize:0})
  process.stderr.write(prompt+' ')
  try{return await reader.question('')}
  finally{reader.close();process.stderr.write('\n')}
}
