# loudition

Mostre o produto à câmera e ele fica pronto para vender.

É para quem vende e não tem tempo nem equipamento. A pessoa segura o produto em frente ao celular ou ao computador, e a plataforma devolve a foto limpa, o texto do anúncio e uma vista que o comprador pode rodar.

## Princípios

- **Começar pequeno.** Cada passo vai para o ar antes de começar o seguinte.
- **Custo zero.** Os modelos de IA são abertos, já treinados, e correm no navegador de quem usa. Não há servidor de IA para pagar.
- **Melhorar o que já existe**, em vez de criar do zero.

## Passos

| Passo | O que faz | Com quê | Estado |
|---|---|---|---|
| 1 | A câmera capta a foto do produto | Só o navegador | Feito |
| 2 | Foto limpa, sem o fundo | transformers.js com ormbg (44 MB) ou BiRefNet lite (115 MB) | A seguir |
| 3 | Identifica o produto e escreve o anúncio | SmolVLM-256M ou Florence-2, no navegador | Por testar |
| 4 | O comprador roda o produto | Cerca de 24 fotos enquanto o vendedor vira o produto; sem modelo | Por fazer |
| 5 | Página do produto para partilhar | Pede servidor e base de dados | Por fazer |

A cópia 3D verdadeira fica para depois: os modelos são abertos (TripoSR, TRELLIS), mas pedem placa gráfica, e isso custa dinheiro.

## Modelos grátis

Licenças e tamanhos conferidos no GitHub e no Hugging Face a 16/12/2026.

| Para quê | Modelo | Licença |
|---|---|---|
| Correr modelos no navegador | [transformers.js](https://github.com/huggingface/transformers.js) | Apache-2.0 |
| Tirar o fundo | [ormbg](https://huggingface.co/onnx-community/ormbg-ONNX), [BiRefNet](https://github.com/ZhengPeng7/BiRefNet) | Apache-2.0, MIT |
| Descrever a imagem | [SmolVLM](https://github.com/huggingface/smollm), [Florence-2](https://huggingface.co/onnx-community/Florence-2-base-ft) | Apache-2.0, MIT |
| Profundidade (19 MB) | [Depth Anything V2 small](https://github.com/DepthAnything/Depth-Anything-V2) | Apache-2.0 |
| Foto para 3D, com placa gráfica | [TripoSR](https://github.com/VAST-AI-Research/TripoSR), [TRELLIS](https://github.com/microsoft/TRELLIS) | MIT |

A evitar: `imgly/background-removal-js` e ISNet-ONNX (AGPL, obriga a abrir o nosso código) e o RMBG da BRIA (uso comercial pago).

## Correr no computador

```
python3 -m http.server 8791 -d public
```

Abrir http://localhost:8791. A câmera só funciona em `localhost` ou em HTTPS.

Para testar, com o Chrome e o Node instalados:

```
sh teste/correr.sh
```

O teste abre a página num Chrome sem janela, com uma câmera falsa, e confere cada estado. Com um endereço à frente, testa o site no ar.

## No ar

Site estático na Render, pasta `public`, sem build: https://loudition.onrender.com

## Para mais tarde

O nome vem de outra ideia: duas pessoas falam ao telefone em frente a uma tela só a mexer a boca, sem voz. Já existe; fica por ver o que dá para melhorar.
