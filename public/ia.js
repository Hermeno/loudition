// Os modelos de IA correm no navegador de quem usa: não há servidor de IA para pagar.
import {
  env,
  pipeline,
  AutoProcessor,
  AutoModelForImageTextToText,
  RawImage,
  TextStreamer,
  InterruptableStoppingCriteria,
} from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';

// ISNet geral: com placa gráfica, a versão de 88 MB; sem ela, a de 44 MB, mais lenta.
// O BiRefNet é melhor, mas falha em placas que só aceitam 10 buffers por shader (Intel nos Mac, muitos Android).
const MODELO_FUNDO = { webgpu: ['imgly/isnet-general-onnx', 'fp16'], wasm: ['xrds/isnet-general-onnx-int8', 'q8'] };
// LFM2.5-VL 450M: escreve português e pesa cerca de 315 MB nesta versão. O Qwen3.5 0.8B pesava 854 MB.
const MODELO_ANUNCIO = 'onnx-community/LFM2.5-VL-450M-ONNX';

// A ligação pode cair a meio de um ficheiro grande: retoma do byte onde parou, em vez de recomeçar do zero.
env.fetch = async (url, opcoes = {}) => {
  const cabecalhos = new Headers(opcoes.headers);
  const resposta = await fetch(url, opcoes);
  const total = Number(resposta.headers.get('content-length'));
  const inteiro = resposta.status === 200 && resposta.body && total && !resposta.headers.get('content-encoding');
  if (cabecalhos.has('Range') || !inteiro) return resposta;
  let leitor = resposta.body.getReader();
  let recebidos = 0;
  const corpo = new ReadableStream({
    async pull(saida) {
      for (let falhas = 0; ;) {
        try {
          const { done, value } = await leitor.read();
          if (!done) {
            recebidos += value.length;
            return saida.enqueue(value);
          }
          if (recebidos >= total) return saida.close();
          throw new Error('a ligação fechou a meio do ficheiro');
        } catch (erro) {
          if (++falhas > 8) return saida.error(erro);
          await new Promise((pronto) => setTimeout(pronto, 1000 * falhas));
          cabecalhos.set('Range', `bytes=${recebidos}-`);
          const resto = await fetch(url, { ...opcoes, headers: cabecalhos }).catch(() => null);
          if (resto?.status === 206) leitor = resto.body.getReader();
        }
      }
    },
  });
  return new Response(corpo, { status: 200, statusText: resposta.statusText, headers: resposta.headers });
};
const PEDIDO = [
  'Este produto vai ser vendido na internet. Escreve o anúncio em português.',
  'Na primeira linha, só o nome do produto.',
  'Na segunda linha, duas frases que o descrevem, só com o que se vê na foto.',
].join('\n');

const gpu = navigator.gpu ? navigator.gpu.requestAdapter().then(Boolean, () => false) : Promise.resolve(false);
export const temGPU = () => gpu;

let ouvinte = () => {};
export const aoDescarregar = (funcao) => { ouvinte = funcao; };
const progresso = (modelo) => (p) => p.status === 'progress_total' && ouvinte(modelo, p.loaded, p.total);

// A ligação pode cair a meio de um ficheiro grande: tenta outra vez antes de desistir.
// Os ficheiros que já acabaram de descarregar ficam guardados no navegador.
async function tentar(carregar, vezes = 3) {
  for (let i = 1; ; i++) {
    try {
      return await carregar();
    } catch (erro) {
      if (i === vezes) throw erro;
    }
  }
}

let fundo;
function carregarFundo() {
  fundo ??= tentar(async () => {
    const device = (await gpu) ? 'webgpu' : 'wasm';
    const [modelo, dtype] = MODELO_FUNDO[device];
    return pipeline('background-removal', modelo, { device, dtype, progress_callback: progresso('fundo') });
  }).catch((erro) => { fundo = null; throw erro; });
  return fundo;
}

let anuncio;
function carregarAnuncio() {
  anuncio ??= tentar(async () => {
    const [processador, modelo] = await Promise.all([
      AutoProcessor.from_pretrained(MODELO_ANUNCIO),
      AutoModelForImageTextToText.from_pretrained(MODELO_ANUNCIO, {
        device: 'webgpu',
        dtype: { embed_tokens: 'q4f16', vision_encoder: 'q4f16', decoder_model_merged: 'q4f16' },
        progress_callback: progresso('anuncio'),
      }),
    ]);
    processador.image_processor.do_image_splitting = false; // a foto já é pequena e quadrada: mais rápido
    return [processador, modelo];
  }).catch((erro) => { anuncio = null; throw erro; });
  return anuncio;
}

// Começa a descarregar enquanto a pessoa aponta a câmera: primeiro o modelo pequeno, depois o grande.
export function preparar() {
  carregarFundo().then(temGPU).then((comGPU) => comGPU && carregarAnuncio()).catch(() => {});
}

// Um modelo de cada vez: a mesma sessão não aceita dois trabalhos ao mesmo tempo.
let fila = Promise.resolve();
function naFila(tarefa) {
  const vez = fila.then(tarefa);
  fila = vez.catch(() => {});
  return vez;
}

// Devolve uma tela quadrada com o produto centrado em fundo branco, ou null se o produto não sair bem separado.
export async function tirarFundo(foto) {
  const removedor = await carregarFundo();
  const recorte = await naFila(() => removedor(RawImage.fromCanvas(foto)));
  const { data, width, height } = recorte;
  let x0 = width, y0 = height, x1 = -1, y1 = -1, borda = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Contraste na transparência: apaga os restos ténues do fundo e deixa o produto opaco.
      const i = (y * width + x) * 4 + 3;
      data[i] = Math.min(255, Math.max(0, ((data[i] - 80) * 255) / 120));
      if (data[i] > 0) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
      if (data[i] > 128 && (x === 0 || y === 0 || x === width - 1 || y === height - 1)) borda++;
    }
  }
  const largura = x1 - x0 + 1;
  const altura = y1 - y0 + 1;
  // Sem produto, ou com a borda coberta (o produto não cabe no quadrado, ou ficou uma pessoa): o recorte sai partido.
  if (x1 < 0 || largura * altura < width * height * 0.01 || borda > (width + height) * 0.5) return null;

  const lado = Math.round(Math.max(largura, altura) * 1.2);
  const tela = document.createElement('canvas');
  tela.width = tela.height = lado;
  const ctx = tela.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, lado, lado);
  ctx.drawImage(recorte.toCanvas(), x0, y0, largura, altura, (lado - largura) / 2, (lado - altura) / 2, largura, altura);
  return tela;
}

let parar = new InterruptableStoppingCriteria();
export const pararAnuncio = () => parar.interrupt();

// Escreve o anúncio aos bocados: aoEscrever recebe o texto todo até ao momento.
export async function escreverAnuncio(tela, aoEscrever) {
  const [processador, modelo] = await carregarAnuncio();
  parar.interrupt();
  const meu = (parar = new InterruptableStoppingCriteria());
  return naFila(async () => {
    const imagem = await RawImage.fromCanvas(tela).resize(448, 448);
    const conversa = [{ role: 'user', content: [{ type: 'image' }, { type: 'text', text: PEDIDO }] }];
    const pedido = processador.apply_chat_template(conversa, { add_generation_prompt: true });
    const entradas = await processador(imagem, pedido, { add_special_tokens: false });
    let texto = '';
    await modelo.generate({
      ...entradas,
      max_new_tokens: 160,
      stopping_criteria: meu,
      streamer: new TextStreamer(processador.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (parte) => aoEscrever((texto += parte)),
      }),
    });
    return texto;
  });
}
