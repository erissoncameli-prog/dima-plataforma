// Leitura dos códigos do CAR nos arquivos (js/produtos-car.js), sem navegador:  node tests/produtos-car/extrair.js
// Casos reais de relatório: hífen tipográfico do Word, código quebrado na célula da tabela (inclusive logo depois
// de "AC-1200179-"), formato antigo com pontos, minúsculas, hífen de quebra e tabela gravada intercalada no PDF.
const fs = require('fs'), vm = require('vm'), path = require('path')
const ctx = { window: {}, console, esc: s => s }; vm.createContext(ctx)
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../js/produtos-car.js'), 'utf8') + ';this.CarEnt=CarEnt', ctx)
const C = ctx.CarEnt, H = '6B1A62D1D8A64A6DA6C2C4E7D4A7E0F2', H2 = '31F60A1B2C3D4E5F60718293A4B5C6D7'
let falhas = 0
const ok = (n, c) => { console.log((c ? 'ok    ' : 'FALHOU') + ' ' + n); if (!c) falhas++ }
ok('simples', C.extrair('AC-1200179-' + H).length === 1)
ok('hífen U+2010 e minúscula', C.extrair('ac‐1200179‐' + H.toLowerCase())[0] === 'AC-1200179-' + H)
ok('travessão U+2013', C.extrair('AC–1200179–' + H).length === 1)
ok('quebra logo após o hífen', C.extrair('AC-1200179-\n' + H).length === 1)
ok('espaços e quebra no meio', C.extrair('AC - 1200179 - ' + H.slice(0, 10) + '\n' + H.slice(10)).length === 1)
ok('formato com pontos', C.extrair('AC-1200179-6B1A.62D1.D8A6.4A6D.A6C2.C4E7.D4A7.E0F2')[0] === 'AC-1200179-' + H)
ok('pontos partidos em linhas', C.extrair('AC-1200179-6B1A. 62D1.D8A6.4A6D.\nA6C2.C4E7.D4A7.E0F2').length === 1)
ok('dois códigos colados', C.extrair('AC-1200179-' + H + 'AC-1200401-' + H2).length === 2)
ok('hífen de quebra e espaço invisível', C.extrair('AC-1200179-' + H.slice(0, 8) + '­​' + H.slice(8)).length === 1)
ok('código cortado não vira código', C.extrair('AC-1200179-' + H.slice(0, 20) + '… Capixaba').length === 0)
ok('código cortado conta como incompleto', C.parciais('AC-1200179-' + H.slice(0, 20) + '… Capixaba', []) === 1)
ok('código inteiro não é incompleto', C.parciais('AC-1200179-' + H, ['AC-1200179-' + H]) === 0)
const it = (s, x, y) => ({ str: s, transform: [1, 0, 0, 1, x, y] })
const tabela = [it('1', 40, 700), it('AC-1200179-' + H.slice(0, 16), 60, 700), it('Capixaba', 300, 700), it('12,5', 400, 700), it(H.slice(16), 60, 690),
  it('2', 40, 670), it('AC-1200401-' + H2.slice(0, 16), 60, 670), it('Rio Branco', 300, 670), it('8,0', 400, 670), it(H2.slice(16), 60, 660)]
ok('tabela do PDF gravada intercalada', C.extrair(C.textoDosItens(tabela)).length === 2)
console.log(falhas ? falhas + ' falha(s)' : 'Tudo certo.'); process.exitCode = falhas ? 1 : 0
