import {htmlParaEscPos} from '../../frontend/src/lib/rawbt.ts'
import {execFileSync} from 'node:child_process'
const html = '<h1>DOIS CORAÇÕES</h1><div>À Moda, não fiscal</div><div class="qr" data-qr="https://example.org/cardapio"></div>'
const casos = [{},{compativel:true},{simples:true},{espacado:true}].map(
  ajustes => Buffer.from(htmlParaEscPos(html,32,true,ajustes)).toString('base64')
)
execFileSync('javac',['-encoding','UTF-8','-d','android/build/test','android/app/src/main/java/com/doiscoracoes/app/Cupom.java','android/test/CupomTest.java'])
execFileSync('java',['-cp','android/build/test','com.doiscoracoes.app.CupomTest',...casos],{stdio:'inherit'})
