import { aoDescarregar, preparar, temGPU, tirarFundo, escreverAnuncio, pararAnuncio } from './ia.js';

const GUIA = 0.8; // lado do quadrado, em fração do lado menor do visor; igual ao 80cqmin do CSS

const corpo = document.body;
const titulo = document.getElementById('titulo');
const video = document.getElementById('video');
const guia = document.getElementById('guia');
const foto = document.getElementById('foto');
const anuncio = document.getElementById('anuncio');
const nome = document.getElementById('nome');
const descricao = document.getElementById('descricao');
const aviso = document.getElementById('aviso');
const acao = document.getElementById('acao');
const secundarias = document.getElementById('secundarias');
const copiar = document.getElementById('copiar');
const outra = document.getElementById('outra');

const ROTULO = { inicio: 'Abrir câmera', camera: 'Capturar', resultado: 'Baixar foto' };
const PASSO = { fundo: 'A tirar o fundo…', anuncio: 'A escrever o anúncio…' };

const ERRO = {
  NotAllowedError: 'A câmera está bloqueada. Permita o acesso nas definições do navegador e tente de novo.',
  NotFoundError: 'Não encontrei nenhuma câmera neste aparelho.',
  NotReadableError: 'A câmera está a ser usada por outro aplicativo. Feche-o e tente de novo.',
  TypeError: 'Este navegador não dá acesso à câmera. Abra a página no Chrome ou no Safari.',
};

function mostrar(estado, mensagem = '') {
  corpo.dataset.estado = estado;
  titulo.hidden = estado !== 'inicio';
  video.hidden = guia.hidden = estado !== 'camera';
  foto.hidden = anuncio.hidden = secundarias.hidden = estado !== 'resultado';
  acao.textContent = ROTULO[estado];
  aviso.textContent = mensagem;
}

// passo: fundo, anuncio, pronto ou erro. O teste também o lê.
function passo(nomeDoPasso, mensagem = PASSO[nomeDoPasso] ?? '') {
  corpo.dataset.passo = nomeDoPasso;
  aviso.textContent = mensagem;
}

aoDescarregar((modelo, feito, total) => {
  if (corpo.dataset.estado !== 'resultado' || corpo.dataset.passo !== modelo) return;
  const mb = (bytes) => Math.round(bytes / 1e6);
  aviso.textContent = feito < total
    ? `A preparar a IA, só da primeira vez: ${mb(feito)} de ${mb(total)} MB`
    : PASSO[modelo];
});

function fecharCamera() {
  video.srcObject?.getTracks().forEach((faixa) => faixa.stop());
  video.srcObject = null;
}

async function abrirCamera() {
  acao.disabled = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
    video.srcObject = stream;
    // Câmera virada para a pessoa: espelha-se só a pré-visualização; a foto sai direita.
    video.classList.toggle('espelho', stream.getVideoTracks()[0].getSettings().facingMode !== 'environment');
    await video.play();
    mostrar('camera', 'Ponha o produto dentro do quadrado.');
    preparar();
  } catch (erro) {
    fecharCamera();
    mostrar('inicio', ERRO[erro.name] || 'Não consegui abrir a câmera. Tente de novo.');
  } finally {
    acao.disabled = false;
  }
}

// Recorta da imagem da câmera só o que está dentro do quadrado.
function capturar() {
  const caixa = video.getBoundingClientRect();
  const escala = Math.max(caixa.width / video.videoWidth, caixa.height / video.videoHeight);
  const lado = Math.round((Math.min(caixa.width, caixa.height) * GUIA) / escala);
  const tela = document.createElement('canvas');
  tela.width = tela.height = lado;
  tela.getContext('2d').drawImage(video, (video.videoWidth - lado) / 2, (video.videoHeight - lado) / 2, lado, lado, 0, 0, lado, lado);
  fecharCamera();
  trabalhar(tela);
}

// Primeira linha: o nome. O resto: a descrição. Tira rótulos e marcas que o modelo às vezes põe.
function preencher(texto) {
  const linhas = texto
    .split('\n')
    .map((linha) => linha.replace(/\*\*/g, '').replace(/^[\s#>*-]*((nome( do produto)?|t[íi]tulo|descri[çc][ãa]o)\s*:)?\s*/i, '').trim())
    .filter(Boolean);
  nome.textContent = linhas[0] ?? '';
  descricao.textContent = linhas.slice(1).join(' ');
}

let rodada = 0;
let pronta = null;

async function trabalhar(tela) {
  const vez = ++rodada;
  const atual = () => vez === rodada;
  pronta = null;
  foto.src = tela.toDataURL('image/jpeg', 0.9);
  foto.classList.add('a-trabalhar');
  nome.textContent = descricao.textContent = '';
  acao.disabled = copiar.disabled = true;
  mostrar('resultado');
  passo('fundo');

  let limpa;
  try {
    limpa = await tirarFundo(tela);
  } catch (erro) {
    console.error(erro);
    if (atual()) passo('erro', 'Não consegui tirar o fundo. Verifique a internet e tire outra.');
    return;
  }
  if (!atual()) return;
  // Se o fundo não sai bem, segue com a foto como está: o anúncio continua a valer.
  const dica = limpa ? '' : 'Para a foto sair limpa, ponha o produto inteiro dentro do quadrado, à frente de um fundo liso.';
  pronta = limpa ?? tela;
  foto.classList.remove('a-trabalhar');
  foto.src = pronta.toDataURL('image/jpeg', 0.92);
  acao.disabled = false;

  if (!(await temGPU())) return passo('erro', 'Este navegador não consegue escrever o anúncio. Abra a página no Chrome.');
  passo('anuncio');
  try {
    const texto = await escreverAnuncio(pronta, (parcial) => atual() && preencher(parcial));
    if (!atual()) return;
    preencher(texto);
    copiar.disabled = !nome.textContent;
    passo('pronto', dica);
  } catch (erro) {
    console.error(erro);
    if (atual()) passo('erro', 'Não consegui escrever o anúncio. Verifique a internet e tire outra; o que já descarregou fica guardado.');
  }
}

function baixar() {
  pronta.toBlob((blob) => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${(nome.textContent || 'produto').replace(/[\\/:*?"<>|]/g, '').slice(0, 60)}.jpg`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }, 'image/jpeg', 0.92);
}

async function copiarAnuncio() {
  try {
    await navigator.clipboard.writeText(`${nome.textContent}\n\n${descricao.textContent}`);
    copiar.textContent = 'Copiado';
    setTimeout(() => (copiar.textContent = 'Copiar anúncio'), 2000);
  } catch {
    aviso.textContent = 'Não consegui copiar. Selecione o texto e copie à mão.';
  }
}

acao.addEventListener('click', () => {
  const estado = corpo.dataset.estado;
  if (estado === 'inicio') abrirCamera();
  else if (estado === 'camera') capturar();
  else baixar();
});
copiar.addEventListener('click', copiarAnuncio);
outra.addEventListener('click', () => {
  rodada++;
  pararAnuncio();
  abrirCamera();
});
