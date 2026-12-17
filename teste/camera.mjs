// Percorre a página num Chrome sem janela, com uma foto a fazer de câmera, e confere cada passo.
// Quem o lança é o teste/correr.sh. Uso direto: node teste/camera.mjs <pasta-das-capturas> <url>
import fs from 'node:fs';
import assert from 'node:assert/strict';

const [saida, URL_APP] = process.argv.slice(2);
const LIMITE = 20 * 60 * 1000; // da primeira vez descarrega perto de 1 GB de modelos
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

const alvo = await (await fetch(`http://127.0.0.1:9333/json/new?${URL_APP}`, { method: 'PUT' })).json();
const ws = new WebSocket(alvo.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));

let id = 0;
const pendentes = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pendentes.has(m.id)) { pendentes.get(m.id)(m); pendentes.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') console.log('ERRO NA PÁGINA:', m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') console.log('CONSOLA:', m.params.args.map((a) => a.value ?? a.description).join(' '));
});
const cdp = (method, params = {}) => new Promise((r) => { const i = ++id; pendentes.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const avaliar = async (expressao) => {
  const r = await cdp('Runtime.evaluate', { expression: expressao, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
  return r.result?.result?.value;
};
const captura = async (nome) => {
  const r = await cdp('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(`${saida}/${nome}`, Buffer.from(r.result.data, 'base64'));
};
const ateEstado = async (estado) => {
  for (let i = 0; i < 50; i++) {
    if ((await avaliar('document.body.dataset.estado')) === estado) return;
    await esperar(100);
  }
  throw new Error(`não chegou ao estado ${estado}; aviso: ${await avaliar("document.getElementById('aviso').textContent")}`);
};
const clicar = (botao = 'acao') => avaliar(`document.getElementById('${botao}').click()`);
const texto = (elemento) => avaliar(`document.getElementById('${elemento}').textContent`);

await cdp('Runtime.enable');
await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await cdp('Page.enable');
await cdp('Page.navigate', { url: URL_APP });
await esperar(1500);

// 1. Início
assert.equal(await avaliar('document.title'), 'loudition', 'a página carregada não é a do loudition');
assert.equal(await avaliar('document.body.dataset.estado'), 'inicio');
assert.equal(await texto('acao'), 'Abrir câmera');
await captura('1-inicio.png');

// 2. Câmera aberta, com o quadrado
await clicar();
await ateEstado('camera');
await esperar(800);
assert.ok((await avaliar("document.getElementById('video').videoWidth")) > 0, 'vídeo sem imagem');
assert.equal(await avaliar("document.getElementById('guia').hidden"), false, 'falta o quadrado');
assert.equal(await texto('acao'), 'Capturar');
await captura('2-camera.png');

// 3. Capturar: a foto fica, a câmera desliga e o trabalho começa
await clicar();
await ateEstado('resultado');
assert.equal(await avaliar("document.getElementById('video').srcObject"), null, 'câmera ficou ligada');
await esperar(800);
await captura('3-a-trabalhar.png');

// 4. Acompanhar até ao fim, a dizer o que a página mostra
const inicio = Date.now();
const segundos = () => Math.round((Date.now() - inicio) / 1000);
let ultimo = '';
let ultimoProgresso = 0;
let fotoLimpa = false;
let passo;
while (Date.now() - inicio < LIMITE) {
  passo = await avaliar('document.body.dataset.passo');
  const aviso = await texto('aviso');
  const ehProgresso = aviso.startsWith('A preparar');
  if (aviso !== ultimo && (!ehProgresso || Date.now() - ultimoProgresso > 15000)) {
    console.log(`${String(segundos()).padStart(4)} s  ${aviso || '(sem aviso)'}`);
    ultimo = aviso;
    if (ehProgresso) ultimoProgresso = Date.now();
  }
  if (passo === 'anuncio' && !fotoLimpa) {
    fotoLimpa = true;
    console.log(`${String(segundos()).padStart(4)} s  foto limpa à vista`);
    await captura('4-foto-limpa.png');
  }
  if (passo === 'pronto' || passo === 'erro') break;
  await esperar(500);
}
await captura('5-resultado.png');
const nome = await texto('nome');
const descricao = await texto('descricao');
console.log(`${String(segundos()).padStart(4)} s  fim (${passo})\n  nome: ${nome}\n  descrição: ${descricao}`);

assert.equal(passo, 'pronto', `acabou em "${passo}": ${await texto('aviso')}`);
assert.match(await avaliar("document.getElementById('foto').src"), /^data:image\/jpeg/);
assert.ok(nome.length > 2, 'anúncio sem nome');
assert.ok(descricao.length > 10, 'anúncio sem descrição');
assert.equal(await texto('acao'), 'Baixar foto');
assert.equal(await avaliar("document.getElementById('acao').disabled"), false);
assert.equal(await avaliar("document.getElementById('copiar').disabled"), false);

// 5. Tirar outra volta à câmera
await clicar('outra');
await ateEstado('camera');

// 6. Câmera recusada: mensagem clara e volta ao início
await cdp('Page.navigate', { url: URL_APP });
await esperar(1500);
await avaliar("navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('recusado', 'NotAllowedError'))");
await clicar();
await esperar(300);
assert.equal(await avaliar('document.body.dataset.estado'), 'inicio');
assert.match(await texto('aviso'), /bloqueada/);
assert.equal(await avaliar("document.getElementById('acao').disabled"), false);

console.log('OK: início, câmera com quadrado, foto limpa, anúncio, tirar outra, câmera recusada');
ws.close();
