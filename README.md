# loudition

Mostre o produto à câmera e ele fica pronto para vender.

É para quem vende e não tem tempo nem equipamento. A pessoa segura o produto em frente ao celular ou ao computador, e a plataforma devolve a foto limpa, o texto do anúncio e uma vista que o comprador pode rodar.

## Princípios

- **Começar pequeno.** Cada passo vai para o ar antes de começar o seguinte.
- **Custo zero.** Os modelos de IA são abertos, já treinados, e correm no navegador de quem usa. Não há servidor de IA para pagar.
- **Melhorar o que já existe**, em vez de criar do zero.

## Como funciona hoje

1. A pessoa abre a câmera e põe o produto dentro do quadrado.
2. Ao capturar, a página tira o fundo e põe o produto centrado em fundo branco, pronto a baixar.
3. A seguir escreve o anúncio em português: o nome e uma descrição, que se copiam com um toque.

Os modelos descarregam uma só vez, enquanto a pessoa aponta a câmera, e ficam guardados no navegador:

- cerca de 88 MB para tirar o fundo;
- cerca de 320 MB para escrever o anúncio.

Se a ligação cair a meio, a transferência retoma do ponto onde parou.

## Passos

| Passo | O que faz | Estado |
|---|---|---|
| 1 | A câmera capta a foto do produto, dentro de um quadrado | Feito |
| 2 | Foto limpa: o produto centrado em fundo branco | Feito |
| 3 | Escreve o anúncio: nome e descrição | Feito; o texto ainda está por afinar |
| 4 | O comprador roda o produto: cerca de 24 fotos enquanto o vendedor o vira; sem modelo | Por fazer |
| 5 | Página do produto para partilhar | Por fazer; pede servidor e base de dados |

A cópia 3D verdadeira fica para depois: os modelos são abertos (TripoSR, TRELLIS), mas pedem placa gráfica no servidor, e isso custa dinheiro.

## Modelos em uso

| Para quê | Modelo | Licença |
|---|---|---|
| Correr os modelos no navegador | [transformers.js](https://github.com/huggingface/transformers.js) 4.3.2 | Apache-2.0 |
| Tirar o fundo, com placa gráfica | [ISNet geral](https://huggingface.co/imgly/isnet-general-onnx), fp16 | MIT |
| Tirar o fundo, sem placa gráfica (mais lento) | [ISNet geral int8](https://huggingface.co/xrds/isnet-general-onnx-int8) | MIT |
| Escrever o anúncio (só com placa gráfica) | [LFM2.5-VL 450M](https://huggingface.co/onnx-community/LFM2.5-VL-450M-ONNX), q4f16 | LFM Open License 1.0: uso comercial grátis até 10 milhões de dólares de receita anual |

## Testado e posto de parte

Testes feitos a 17/12/2026 num MacBook com placa Intel:

| Modelo | Porquê |
|---|---|
| BiRefNet lite | Melhor recorte, mas falha em placas que só aceitam 10 buffers por shader, como as Intel dos Mac e muitos Android |
| BEN2 | Falha na mesma placa |
| ormbg | Feito para pessoas: estraga produtos em fundos cheios |
| Qwen3.5 0.8B | Bom em português, mas são 854 MB a descarregar |
| `imgly/background-removal-js` e ISNet-ONNX | Licença AGPL, que obriga a abrir o nosso código |
| RMBG da BRIA | Uso comercial pago |

## Correr no computador

```
python3 -m http.server 8791 -d public
```

Abrir http://localhost:8791. A câmera só funciona em `localhost` ou em HTTPS.

Para testar, com o Chrome e o Node instalados:

```
sh teste/correr.sh
```

O teste abre a página num Chrome sem janela, com uma foto de produto a fazer de câmera, e percorre o fluxo todo até ao anúncio. Com um endereço à frente, testa o site no ar.

- `FOTO=caminho.jpg` escolhe a foto.
- `PERFIL=pasta` reutiliza um perfil do Chrome, para não descarregar os modelos outra vez.

## No ar

Site estático na Render, pasta `public`, sem build: https://loudition.onrender.com

## Para mais tarde

O nome vem de outra ideia: duas pessoas falam ao telefone em frente a uma tela só a mexer a boca, sem voz. Já existe; fica por ver o que dá para melhorar.
