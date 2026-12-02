# Biota · Laboratório de campo

Simulador de criaturas em português, com mapa fixo, movimento contínuo em Canvas 2D e uma rede neural feedforward por criatura. A simulação roda inteiramente no navegador. A demonstração principal abre com 12 indivíduos no Vale das Amoras.

## GitHub Pages

Abra o simulador em [mathiasfk.github.io/sim-creatures](https://mathiasfk.github.io/sim-creatures/).

O workflow **GitHub Pages** publica a `main` na raiz do site a cada push. A fonte de publicação em **Settings → Pages** é **GitHub Actions**.

Cada PR aberto contra a `main` a partir de uma branch do próprio repositório ganha uma pré-visualização em `https://mathiasfk.github.io/sim-creatures/previews/pr-N/`, em que `N` é o número do PR. Cada push na branch atualiza a pré-visualização. Após o merge ou fechamento do PR, a publicação seguinte remove a pasta e o link da prévia. Os links ficam no resumo da execução do workflow e no [índice de pré-visualizações](https://mathiasfk.github.io/sim-creatures/previews/).

## Executar localmente

Na raiz do projeto, inicie um servidor de arquivos estáticos com Python 3.

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Abra [o simulador local](http://127.0.0.1:8765) em um navegador moderno. O projeto usa módulos JavaScript nativos e lê o mapa via HTTP.

## Observar um indivíduo

Clique em uma criatura no mapa ou escolha seu nome no inspetor. O botão de mira acompanha a criatura selecionada. Arraste para mover a câmera, use a roda do mouse ou os botões para ajustar o zoom e clique em **Enquadrar mapa** para restaurar a visão geral. Com o mapa em foco, as setas movem a câmera e a barra de espaço pausa ou retoma.

A simulação avança a 24 passos por segundo. **Avançar um passo** pausa e executa exatamente um passo. **Reiniciar cenário** recria o mundo com a mesma semente. A demonstração principal começa em execução e os cenários de comportamento abrem pausados.

- **Estado** mostra fome, sede e sono após a ação, junto da decisão e seu resultado.
- **Sensores** mostra as leituras usadas para escolher a ação, inclusive visão por raio, cheiro bilateral de alimento, cheiro de rastro à frente e nas laterais e audição bilateral. No mapa, o círculo tracejado marca o alcance auditivo, as linhas marcam os raios visuais e os pontos roxos marcam as amostras de odor.
- **Rede neural** mostra as ativações dos oito neurônios ocultos, as seis saídas e os comandos normalizados. Selecione um neurônio para inspecionar a contribuição de cada conexão e do viés. No diagrama, cor indica sinal e espessura indica magnitude.
- **Rastros de cheiro** revela os tiles atravessados. A cor identifica a criatura que deixou o rastro e a opacidade cai ao longo de 18 segundos.

## Cenários reproduzíveis

| Cenário            | O que observar                                                                                                                                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vale das Amoras    | Doze criaturas compartilham água, frutos e trilhas.                                                                                                                        |
| Busca por alimento | Amora começa a seis tiles do fruto, fora do alcance visual. O cheiro lateral corrige seu giro. Ela come no passo 73, reduz a fome e interrompe a emissão de odor do fruto. |
| Água na margem     | O raio central detecta água antes do alcance de bebida. Amora se aproxima e bebe no passo 27.                                                                              |
| Hora do descanso   | Com sono inicial de 96%, Amora escolhe descansar, fica parada, recupera energia e retoma o movimento.                                                                      |
| Na pista do rastro | Anil deixou um rastro que termina junto dele. Amora se aproxima da trilha enquanto Anil está fora do alcance de sua visão e audição. A camada de rastros começa ligada.    |

## Mapa e decisões

O arquivo `data/world.json` descreve os 44 × 30 tiles do terreno. Grama (`g`) permite a passagem e o crescimento de alimento, terra (`.`) permite a passagem e água (`~`) bloqueia o corpo e permite beber junto à margem. Disponibilidade de comida, tempo de rebrote e depósitos de odor ficam separados do terreno. O alimento volta 24 segundos após o consumo.

Em `src/engine.mjs`, todas as criaturas amostram o mesmo estado do mundo antes de agir. A rede aplica pesos manuais, usa tanh na camada oculta e produz comandos de giro e velocidade, além de pontuar comer, beber, descansar e continuar. O motor executa a escolha vencedora e registra o resultado no mesmo passo. Se duas criaturas escolherem o mesmo fruto, a primeira o consome e a segunda registra a falha. Cada criatura ignora o próprio rastro e os próprios passos.

O renderizador em `src/render.mjs` monta uma imagem estática do terreno. A função `terrainArt` recebe o tipo de tile, sua posição e os quatro vizinhos, o que permite substituir o desenho procedural por recortes de um tileset. A interface e os controles ficam em `src/app.mjs`.

## Verificar

Com Node.js 18 ou posterior, rode a suíte a partir da raiz.

```sh
node --test tests/*.test.mjs
```

Os testes cobrem os quatro comportamentos, leitura e expiração de rastros, audição por velocidade e distância, rebrote, colisão com quinas e bordas, disputa simultânea pelo mesmo alimento e repetibilidade do reset. O teste de trilha compara duas execuções idênticas, uma com os depósitos iniciais de Anil e outra com esses depósitos removidos.
