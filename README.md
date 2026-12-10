# F1 Horizonte

Simulador de corrida de Fórmula 1 em **primeira pessoa**, feito só com HTML, CSS e JavaScript puro (Canvas 2D e Web Audio). Sem dependências, sem build, sem arquivos de imagem ou som: tudo é desenhado e sintetizado por código.

**Jogar online:** https://evandromassini.github.io/f1-horizonte/

## Como surgiu

O jogo foi **iniciado com o [opencode](https://opencode.ai) usando o modelo Qwen (chamado de "qwen4")**, que gerou a primeira versão em um único `index.html`. A partir daí, **foi terminado pelo Claude (modelo Claude Sonnet 5.5, trabalhando como agente no Claude Code)**, a pedido do autor, que acompanhou e orientou cada etapa.

### Como estava

- Um único arquivo `index.html` com cerca de **4.600 linhas** (~157 KB), com HTML, CSS e JavaScript misturados.
- O autor suspeitava que a versão tinha erros e que o som e os efeitos visuais precisavam melhorar muito.

### O que foi feito

O trabalho foi feito em etapas, e a cada uma o resultado era revisado e testado antes de seguir:

1. **Avaliação, correções e divisão em arquivos.** O código foi separado em `js/` e `css/`, e bugs de renderização, HUD, física e layout do menu foram corrigidos.
2. **Áudio refeito.** O motor, o câmbio, os pneus, o vento, a chuva, a torcida e os avisos passaram a ser sintetizados com Web Audio. Depois foi acrescentada uma música procedural para o menu.
3. **Efeitos visuais.** Fumaça de pneus, faíscas, poeira, respingos de chuva, gotas no visor, desfoque de movimento, vinheta, brilho do sol e, mais tarde, bloom suave.
4. **Cenário 3D.** Árvores de vários tipos, rochas, cactos, dunas, prédios com janelas, arquibancadas com torcida, placas com texto, postes de luz, moinho, farol, casas, bandeiras e muito mais, em duas camadas de vegetação. A densidade e a variedade foram aumentadas em várias rodadas.
5. **Validação de corridas completas** nos 5 circuitos, com um piloto automático de teste.
6. **Pit lane.** Pista de boxes ao lado da reta de largada, com 15 garagens nas cores das equipes, placas e limitador de 80 km/h para o jogador.
7. **Correções a partir de testes do autor.** Distorções nas curvas (um erro no recorte de polígonos contra o plano da câmera e uma inclinação exagerada da pista), zebras instáveis, colisão com muros, pista que se confundia com o cenário, arquibancadas que invadiam a pista em curvas suaves.
8. **Cockpit e HUD.** Topo dos pneus dianteiros ao lado do cockpit, carenagem, volante de fibra de carbono com display (marcha, velocidade, posição, volta e tempos) e HUD que escala com o tamanho da janela.
9. **Visual extra.** Sombras de objetos no chão, reflexos de carros e do cenário no asfalto molhado, linha de borracha e marcas de pneu na pista.
10. **Modo demonstração.** Depois de 20 s sem ninguém mexer no menu, um robô pilota sozinho; qualquer clique ou tecla volta ao menu.

## Recursos

- **5 circuitos** fechados, com cenários diferentes: Autódromo Rosso, Serra da Lua, Circuito Costa Azul, Parque do Olivar e GP das Dunas.
- **8 equipes** com cores diferentes, e adversários de 0 a 7 com IA em três níveis (fácil, normal e difícil).
- **Clima:** sol, nublado, chuva, neblina, calor e frio, com aderência diferente para cada um.
- Número de voltas definido pelo jogador, largada com semáforo, recordes por circuito salvos no navegador (`localStorage`).
- Tela inicial com a corrida rodando ao fundo, tela de pausa e de resultados.
- Imagem **16:9** com barras superior e inferior, e interface que escala com a janela.

## Controles

| Ação | Teclas |
| --- | --- |
| Acelerar / frear | `W` `↑` / `S` `↓` |
| Direção | `A` `D` / `←` `→` |
| Freio de mão | `Espaço` |
| Pausa | `P` ou `Esc` |
| Som | `M` |
| Reiniciar (na pausa) | `R` |

Há suporte a controle (gamepad). O navegador só libera o som depois do primeiro clique ou tecla.

## Como rodar

Abra o `index.html` no navegador, ou sirva a pasta:

```bash
python -m http.server 8765
# depois abra http://localhost:8765
```

## Estrutura

```
index.html        página e menu
css/style.css     estilos do menu, pausa e resultados
js/util.js        funções utilitárias
js/config.js      equipes, clima, circuitos, dificuldade e ajustes de física
js/track.js       geração das pistas, pit lane e colocação do cenário
js/audio.js       áudio procedural (motor, ambiente, música do menu)
js/input.js       teclado e controle
js/game.js        física, IA, corrida, resultados
js/render.js      renderizador 3D em Canvas 2D (céu, pista, carros)
js/scenery.js     objetos do cenário, sombras e reflexos
js/fx.js          partículas e pós-processamento
js/hud.js         câmera, cockpit, volante e HUD
js/main.js        laço principal, menu e modo demonstração
```

## Limitações conhecidas

- Os testes foram feitos por scripts e capturas de tela; o jogo não passou por uma bateria de testes com jogadores. O **som** nunca foi avaliado de ouvido por quem o escreveu e, por ser sintetizado, tem qualidade limitada: gravações reais de motor e pneus o melhorariam bastante.
- Relatos de **carros adversários piscando** de perto não foram reproduzidos nos testes e a causa não foi confirmada.
- O pit lane é visual e o limitador de velocidade vale só para o jogador. Os adversários não usam os boxes, e não há desgaste de pneu nem parada para troca.
- Os botões do volante (BRK, DIFF, MIX, DRS, ERS, OT) são decorativos.
- A renderização por software em Canvas 2D é pesada em chuva e em cenários densos, com quadros de 12 a 25 ms na máquina de teste.
- As arquibancadas e os demais objetos do cenário não têm colisão própria: só o muro da pista segura o carro.
