import {createHash} from 'node:crypto'
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'

const base = join(process.env.LOCALAPPDATA, 'DoisCoracoesDev')
mkdirSync(base, {recursive:true})
const url = 'https://raw.githubusercontent.com/ElginDeveloperCommunity/PDV_Android_Elgin/0b524f1b70ddc904c6c7e7f11ac557beeb82f423/Exemplos/App_eXperience_Java/Elgin_AppExperience_Java-font/app/libs/'
const libs = {
  'e1-V02.26.01-release.aar': '74E9E47E942EF0334D62134346CA31EEBF78836A92B5BC071671E67EEFE1353C',
  'minipdvm8-v01.00.00-release.aar': '18DD1E4B216A8B84D906BD69F9D49981E353715B7DD599BDACA5941D68D2DEA7'
}
for (const [name, hash] of Object.entries(libs)) {
  const path = join(base, name)
  const local = existsSync(path)
  const data = local ? readFileSync(path) : Buffer.from(await (await fetch(url+name)).arrayBuffer())
  if (createHash('sha256').update(data).digest('hex').toUpperCase() !== hash) throw Error('SHA256 incorreto em '+name)
  if (!local) writeFileSync(path,data,{flag:'wx'})
  console.log(name,'OK')
}
