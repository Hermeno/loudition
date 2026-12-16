const corpo = document.body;
const titulo = document.getElementById('titulo');
const video = document.getElementById('video');
const foto = document.getElementById('foto');
const aviso = document.getElementById('aviso');
const acao = document.getElementById('acao');

const ROTULO = { inicio: 'Abrir câmera', camera: 'Capturar', foto: 'Tirar outra' };

const ERRO = {
  NotAllowedError: 'A câmera está bloqueada. Permita o acesso nas definições do navegador e tente de novo.',
  NotFoundError: 'Não encontrei nenhuma câmera neste aparelho.',
  NotReadableError: 'A câmera está a ser usada por outro aplicativo. Feche-o e tente de novo.',
  TypeError: 'Este navegador não dá acesso à câmera. Abra a página no Chrome ou no Safari.',
};

function mostrar(estado, mensagem = '') {
  corpo.dataset.estado = estado;
  titulo.hidden = estado !== 'inicio';
  video.hidden = estado !== 'camera';
  foto.hidden = estado !== 'foto';
  acao.textContent = ROTULO[estado];
  aviso.textContent = mensagem;
}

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
    mostrar('camera');
  } catch (erro) {
    fecharCamera();
    mostrar('inicio', ERRO[erro.name] || 'Não consegui abrir a câmera. Tente de novo.');
  } finally {
    acao.disabled = false;
  }
}

function capturar() {
  const tela = document.createElement('canvas');
  tela.width = video.videoWidth;
  tela.height = video.videoHeight;
  tela.getContext('2d').drawImage(video, 0, 0);
  foto.src = tela.toDataURL('image/jpeg', 0.9);
  fecharCamera();
  mostrar('foto');
}

acao.addEventListener('click', () => (corpo.dataset.estado === 'camera' ? capturar() : abrirCamera()));
