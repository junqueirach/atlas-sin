# Atlas SIN

[English](README.md) · **Português**

**O sistema elétrico brasileiro, ao vivo, em um só mapa.** Geração, reservatórios, intercâmbios, preços, cortes de geração e apagões passados, com dados públicos.

### [Abrir o site →](https://junqueirach.github.io/atlas-sin/pt/)

Sem instalar nada, sem cadastro, sem cookies e sem rastreadores. Em português, inglês e espanhol, no computador e no celular. Para a Suíça existe o site irmão [Netzatlas](https://github.com/junqueirach/netzatlas).

[![Update](https://github.com/junqueirach/atlas-sin/actions/workflows/update.yml/badge.svg)](https://github.com/junqueirach/atlas-sin/actions/workflows/update.yml)

[![Visão geral: geração por fonte e intercâmbio entre regiões](docs/images/overview-pt.png)](https://junqueirach.github.io/atlas-sin/pt/)

*Imagem de 30 de dezembro de 2026, com os dados ao vivo do ONS atrasados: a página avisa no topo.*

## O que dá para descobrir

| Aba | A pergunta que ela responde |
|---|---|
| [Visão geral](https://junqueirach.github.io/atlas-sin/pt/) | O que abastece o Brasil agora e para onde vai a energia? Isso é incomum para esta hora? |
| [Reservatórios](https://junqueirach.github.io/atlas-sin/pt/?tab=reservoirs) | Quanta água há guardada, por região e em relação aos anos anteriores? |
| [Intercâmbios](https://junqueirach.github.io/atlas-sin/pt/?tab=exchanges) | Quanta energia passa de uma região para outra e entre o Brasil e os países vizinhos? |
| [Mercado](https://junqueirach.github.io/atlas-sin/pt/?tab=market) | Quanto custa a energia (PLD e CMO) e o que explica o preço? |
| [Cortes de geração](https://junqueirach.github.io/atlas-sin/pt/?tab=curtailment) | Quanta energia eólica e solar deixa de ser usada, onde, quando e por quê? Desde 2021 |
| [Usinas e rede](https://junqueirach.github.io/atlas-sin/pt/?tab=plants) | Onde estão as usinas, as subestações e as linhas de transmissão, e quais usinas poderiam ter gerado mais? |
| [Apagões](https://junqueirach.github.io/atlas-sin/pt/?tab=outages) | Quais estados ficaram sem energia, quanto e por quanto tempo? Desde 2007 |

| Reservatórios | Cortes de geração |
|---|---|
| ![Aba Reservatórios](docs/images/reservoirs-pt.png) | ![Aba Cortes de geração](docs/images/curtailment-pt.png) |
| **Usinas e rede** | **Apagões** |
| ![Aba Usinas e rede](docs/images/plants-pt.png) | ![Aba Apagões](docs/images/outages-pt.png) |

## Dicas

- **Clique em uma região** do mapa para ver os números dela.
- **Ligue e desligue camadas** em Usinas e rede: cada tensão, cada tipo de usina e as subestações.
- **Busque pelo nome** em Usinas e rede qualquer usina ou subestação.
- **Aperte o play** na linha do tempo (Visão geral e Intercâmbios) para rever os últimos sete dias.
- **Copiar link** compartilha a vista: aba, região, horário e as camadas ou o evento escolhidos.
- **Baixar**, abaixo da maioria dos gráficos, salva os números em tabela (CSV) ou o gráfico em imagem.
- **Os pontos de interrogação** explicam os termos: EAR, ENA, PLD, CMO.
- **Tema escuro** e idioma ficam no canto superior direito.

## Os números são de quando?

| Dado | Fonte | Atraso normal |
|---|---|---|
| Geração, carga e intercâmbios ao vivo | ONS | minutos |
| Plano do dia | ONS | sai na véspera |
| Reservatórios, intercâmbios e cortes | ONS | cerca de dois dias |
| Custo marginal (CMO) | ONS | até o dia de hoje |
| Subestações, linhas e usinas em serviço | ONS | um dia |
| Interrupções de carga | ONS | de um a alguns dias depois do evento |
| Preço de curto prazo (PLD) | CCEE | atualizado à mão; a página avisa quando está antigo |
| Localização das térmicas e nucleares | EPE | muda raramente |

Cada painel mostra o horário dos seus próprios dados. Quando falta alguma coisa, a página diz "sem dados" e o motivo. Ela nunca preenche a falha com um palpite. O ONS revisa dados passados, e os números podem mudar.

## Rodar no seu computador

Só é preciso se você quiser uma cópia sua. Para a maioria das pessoas, basta [abrir o site](https://junqueirach.github.io/atlas-sin/pt/).

1. Instale o [Node.js](https://nodejs.org), versão 22.18 ou mais nova.
2. [Baixe o projeto](https://github.com/junqueirach/atlas-sin/archive/refs/heads/main.zip) e descompacte.
3. Inicie:
   - **Windows:** dê dois cliques em `start-site.bat`. Se o Windows avisar que o arquivo foi baixado da internet, escolha "Mais informações" e depois "Executar assim mesmo".
   - **Mac ou Linux:** abra um terminal na pasta e rode `sh start-site.command`.
4. Tecle Enter quando ele oferecer baixar os dados (cerca de 30 MB, alguns minutos). As mensagens dessa janela estão em inglês.

O site abre em http://localhost:5173. Deixe a janela aberta durante o uso. No Chrome ou no Edge, o botão de instalar na barra de endereço dá ao site janela e ícone próprios.

<details>
<summary>Algo deu errado?</summary>

| Você vê | O que fazer |
|---|---|
| "Node.js was not found" | Instale pelo [nodejs.org](https://nodejs.org) e inicie de novo |
| "Another program is using port 5173" | Feche esse programa ou uma janela anterior deste |
| "Some data files are missing" | A conexão caiu, ou a nova versão precisa de mais arquivos. Tecle Enter para baixar só o que falta |
| "Dados atrasados" na página | A leitura ao vivo do ONS está atrasada. A página tenta de novo sozinha |

Não resolveu? [Relate o problema](https://github.com/junqueirach/atlas-sin/issues) com o texto que aparece na janela.

</details>

## Dúvidas, erros e ideias

[Abra uma issue](https://github.com/junqueirach/atlas-sin/issues), em português, inglês ou espanhol. Se um número parecer errado, inclua o endereço de "Copiar link" e o que você esperava ver.

Para mexer no código, comece por [Development](docs/05_development.md). Os outros documentos, em inglês, tratam do [produto](docs/01_product.md), das [fontes de dados e suas armadilhas](docs/02_data_sources.md), do [desenho](docs/03_design.md) e da [publicação](docs/04_publishing.md). O que mudou em cada versão está em [Changes](CHANGELOG.md). As ideias para a próxima estão [nestas notas](docs/06_next_version.md), em inglês.

## Licença e créditos

Feito por **Luiz Junqueira** · [LinkedIn](https://www.linkedin.com/in/luizjunqueira/) · junqueira.ch@gmail.com

O código está sob a [licença MIT](LICENSE): use, modifique e mantenha o crédito. **A licença não cobre os dados**, que pertencem às fontes, inclusive os arquivos guardados aqui (`public/data/pld.json`, `scripts/seed/`, `tests/support/`):

| Fonte | Condições |
|---|---|
| [ONS Dados Abertos](https://dados.ons.org.br/) | CC BY 4.0 |
| Balanço ao vivo do [ONS](https://www.ons.org.br/) | sem licença declarada |
| [CCEE Dados Abertos](https://dadosabertos.ccee.org.br/dataset/pld_horario) | CC BY 4.0 |
| [Webmap da EPE](https://gisepeprd2.epe.gov.br/WebMapEPE/) | apenas de referência; a EPE confirmou a reutilização ao autor (dezembro de 2026) |
| [Natural Earth](https://www.naturalearthdata.com/) | domínio público |

A fonte tipográfica, Source Sans 3, está sob a SIL Open Font License.

Projeto independente, sem vínculo com ONS, CCEE, ANEEL ou EPE.
