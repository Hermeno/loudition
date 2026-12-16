// Percorre a página num Chrome sem janela, com câmera falsa, e confere cada estado.
// Quem o lança é o teste/correr.sh. Uso direto: node teste/camera.mjs <pasta-das-capturas> <url>
import fs from 'node:fs';
import assert from 'node:assert/strict';

const [saida, URL_APP] = process.argv.slice(2);
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

const alvo = await (await fetch(`http://127.0.0.1:9333/json/new?${URL_APP}`, { method: 'PUT' })).json();
const ws = new WebSocket(alvo.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));

let id = 0;
const pendentes = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pendentes.has(m.id)) { pendentes.get(m.id)(m); pendentes.delete(m.id); }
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
const clicar = () => avaliar("document.getElementById('acao').click()");

await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await cdp('Page.enable');
await cdp('Page.navigate', { url: URL_APP });
await esperar(1500);

// 1. Início
assert.equal(await avaliar('document.title'), 'loudition', 'a página carregada não é a do loudition');
assert.equal(await avaliar('document.body.dataset.estado'), 'inicio');
assert.equal(await avaliar("document.getElementById('acao').textContent"), 'Abrir câmera');
await captura('1-inicio.png');

// 2. Câmera aberta
await clicar();
await ateEstado('camera');
await esperar(500);
assert.ok((await avaliar("document.getElementById('video').videoWidth")) > 0, 'vídeo sem imagem');
assert.equal(await avaliar("document.getElementById('acao').textContent"), 'Capturar');
await captura('2-camera.png');

// 3. Foto captada, câmera desligada
await clicar();
await ateEstado('foto');
await esperar(300);
const largura = await avaliar("document.getElementById('foto').naturalWidth");
assert.ok(largura > 0, 'foto vazia');
assert.equal(await avaliar("document.getElementById('video').srcObject"), null, 'câmera ficou ligada');
assert.equal(await avaliar("document.getElementById('acao').textContent"), 'Tirar outra');
await captura('3-foto.png');

// 4. Tirar outra volta à câmera
await clicar();
await ateEstado('camera');

// 5. Câmera recusada: mensagem clara e volta ao início
await cdp('Page.navigate', { url: URL_APP });
await esperar(1500);
await avaliar("navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('recusado', 'NotAllowedError'))");
await clicar();
await esperar(300);
assert.equal(await avaliar('document.body.dataset.estado'), 'inicio');
assert.match(await avaliar("document.getElementById('aviso').textContent"), /bloqueada/);
assert.equal(await avaliar("document.getElementById('acao').disabled"), false);
await captura('4-recusada.png');

console.log(`OK: início, câmera, foto (${largura}px de largura), tirar outra, câmera recusada`);
ws.close();
