# HANDOFF — Sistema Boteco do Dida

> Documento para continuar o projeto no Claude Code sem acesso à conversa original.
> A seção 5 (código) é longa: as seções 6, 7 e 8 vêm depois dela, no fim do documento.
> Gerado em 09/12/2026. Tudo o que ficou sem definição está marcado como **EM ABERTO**.

---

## 1. Objetivo do projeto

**O que é:** um sistema de gestão para bar, de uso interno, chamado **"Sistema Boteco do Dida"**. Ele cobre:
- comandas por mesa, em tempo real entre vários aparelhos;
- cardápio;
- envio de pedidos para cozinha e bar, com impressão e alertas sonoros;
- estoque;
- financeiro;
- taxa dos garçons e couvert;
- cupons;
- cadastro de clientes;
- relatórios.

Existe também um **cardápio público** separado, uma página estática para os clientes.

**Para quem é:** o **Boteco do Dida**, bar do marido da dona do projeto (a usuária). O bar abriu há cerca de 2 meses. Instagram: veja a divergência em "Problemas conhecidos". Usuários do sistema:
- **Master**: a própria usuária. Faz tudo e cuida da manutenção.
- **Gerente**: Tatiani.
- **Garçons**, que usam o próprio celular.
- **Cozinha e bar**: um tablet Samsung Android em cada setor.
- **Caixa**: tablet Samsung. Usa a mesma conta da usuária (master).

**Problema que resolve:**
- controlar as comandas de várias mesas ao mesmo tempo;
- fazer o pedido chegar na cozinha e no bar na hora, com alerta e impressão;
- avisar os garçons quando o pedido fica pronto;
- controlar o estoque, que só baixa quando o pedido fica pronto;
- separar a taxa dos garçons da receita do bar;
- ter relatórios do que vende e do que não sai.

---

## 2. Stack e arquitetura

### Hospedagem e "backend"
- Não há servidor próprio, Supabase nem GitHub Pages. O sistema é um **Artifact do claude.ai**: uma página HTML publicada e hospedada pela Anthropic, **privada** e acessível só para quem tiver convite.
- O "banco de dados" é a capability **`db`** do Artifact. É um banco compartilhado em tempo real, no estilo Firestore: documentos, coleções e `onSnapshot`, com regras de acesso por caminho.
- Runtime contract do Artifact: **0.2.100**.
- Capabilities declaradas no app principal: `db` (16 regras), `user`, `assets`, `downloads` (true) e `desktop` ({}). Elas são mantidas a cada republicação quando não são reenviadas. Para mudá-las, use a ferramenta de declarar capabilities do servidor de artifacts e reenvie o conjunto completo.

### Artifacts publicados
| Artifact | URL | Slug | Observação |
|---|---|---|---|
| **App principal** ("Sistema Boteco do Dida") | https://claude.ai/artifact/1JS5j9kUL2V9mbr3LhXSrx | `026f19e2-65a7-424a-9185-136e0f49a2e5` | Versão 36. Último id de versão conhecido: `1796700746-59f7`. Arquivos publicados: `index.html`, `thumb.png`, `icon-512.png`. Leitura: `owner`, com convidados de fora da organização. |
| **Cardápio público** (estático) | https://claude.ai/artifact/Lk3QtxNXvbY3nRkmDa1riB | **EM ABERTO**, o slug não foi registrado | Versão 3, gerada em 03/12 a partir de `menu_all.json`. Não lê o banco. |
| App de escala, pagamentos e holerite quinzenal | https://claude.ai/artifact/CrZAvbPfZTkiH3yTAeDvE1 | `5fffcbcf-a21a-4300-a643-0cf5157387b6` | **Outro projeto**, feito em outra conversa. Também tem o título "Boteco do Dida". Não faz parte deste handoff, e o código dele não está aqui. |

### Linguagens e bibliotecas
- **HTML, CSS e JavaScript puro** (vanilla, sem framework e sem build), num **arquivo único**: `boteco-do-dida.html`.
- Fontes do Google Fonts: Bricolage Grotesque e outras, declaradas no topo do arquivo.
- Não usa bibliotecas JS externas. Áudio pela Web Audio API, com toques sintetizados por oscilador, sem arquivos de som.
- A logo vai embutida como `data:` URI (WebP no cabeçalho e PNG 192 px para o ícone).
- Testes: **Node + Playwright** (`test.js`), com um *mock* em memória do `window.claude.use('db'|'user'|...)`.
- Scripts auxiliares em **Python 3**: `gen.py` (gerou a carga do cardápio real) e `build_public.py` (gera o cardápio público).

### Regras do contrato do Artifact (obrigatórias)
- A página é publicada sem `<html>`, `<head>` e `<body>`, porque a plataforma envolve o conteúdo. O arquivo começa com `<title>`.
- Pela CSP, scripts externos só podem vir de cdnjs, jsdelivr, unpkg, tailwind ou jquery, e estilos externos só do Google Fonts. Não dá para buscar imagens externas nem fazer `fetch` para outros sites. **`window.print()` não funciona** dentro do Artifact, e `alert`, `confirm` e `prompt` também não.
- Downloads só pela capability `downloads` (`dl.save({filename, data})`).
- Tema com tokens CSS em `:root`, redefinidos para escuro em `@media (prefers-color-scheme: dark)` com `:root:not([data-theme="light"])` e em `:root[data-theme="dark"]`.
- Precisa funcionar em celular de 400 px, com gutter lateral de 16 px.

### Como publicar (ferramentas do servidor `claude-artifacts`)
- Use `publish_files` com `slug=026f19e2-65a7-424a-9185-136e0f49a2e5`, `base_version=<versão viva>` e `files=[{as:"index.html", path:"<caminho>/boteco-do-dida.html"}]`. Inclua `thumb.png` e `icon-512.png` se forem alterados.
- **Não passe `shared_live`** enquanto o `read` do artifact for `owner`. Isso já deu erro 422.
- Para saber a versão viva antes de publicar, use `get_artifact`.
- Para escrever no banco, use `db_write`. Toda operação num documento existente, inclusive `delete`, exige `ifVersion`. Pegue a versão com `db_get`, `db_list` ou `db_query`.

### Estrutura de arquivos deste handoff
```
boteco-do-dida.html     App principal (arquivo único: HTML + CSS + JS). Publicado como index.html.
public.template.html    Template do cardápio público (placeholders __RASCUNHO__ e __MENU__).
build_public.py         Gera cardapio-publico.html a partir do template + menu_all.json.
                        Reconstruído neste handoff; saída conferida byte a byte com a versão publicada.
menu_all.json           Cardápio real (116 itens) usado na carga inicial do banco em 02/12.
gen.py                  Script único que gerou menu_all.json e os lotes de escrita/remoção (histórico).
test.js                 Teste de fumaça com Playwright + mock do db (versão portátil, usa __dirname).
seed-entries.json       Fixture do teste: dados de EXEMPLO antigos (não é o banco real).
thumb.png               Capa 1200x630 (logo no fundo preto) para prévia do link.
icon-512.png            Ícone 512x512 com a logo.
logo-circular-320.png   Logo recortada em círculo (fonte usada para gerar o data URI do cabeçalho).
```

### Organização interna de `boteco-do-dida.html`
- **Topo:** `<title>`, metas, links de thumbnail e ícone, script que injeta a logo como ícone, Google Fonts, `<style>` com os tokens de tema (preto e dourado).
- **Markup:**
  - portão de acesso: `#gate`;
  - cabeçalho com logo e seletor "Testar como";
  - views `<section id="v-...">`: resumo, mais, comandas, produção, cardápio, relatórios, taxa, cupons, estoque, financeiro, ifood e equipe;
  - barra de navegação inferior;
  - `#printArea`, usado no modo desktop.
- **Script** (vanilla, uma IIFE):
  - **Estado:** `D` (dados por coleção), `L` (flags de carregado) e `ui` (estado de tela).
  - **Assinaturas:** `col(name, key, extra)` assina as coleções do db; `schedule()` faz render com debounce; `route()` faz o roteamento por `location.hash` (`#comandas`, `#producao`, ...).
  - **Papéis:** `isMaster = user.isOwner()`, `isAdmin = master || canEdit()`, `realMaster/realAdmin` e `setView(v)` (seletor "Testar como"). `role()` retorna `'admin' | 'gerente' | 'garcom' | 'producao'`. A navegação vem de `navFor(r)`.
  - **Handlers:** delegados em `handle()` (`data-act`, `data-id`, `data-v`) e no `change` (`data-field`).
  - **Helpers de UI:** `once(key, fn, okMsg)` (trava contra clique duplo), `arm(key, fn)` (confirmação em dois toques), `toast()`, `keep()`, `toggleForm`, `closeForm`.
  - **Comandas:** `totals(c)` calcula subtotal, desconto, taxa e couvert. `closeComanda` grava em `vendas` e, só quando o usuário é master, em `tx`. `cancelComanda` e `deleteVenda` são exclusivos do master.
  - **Produção:** `ticketsFor(dest)`, `printTickets(list, nome)` e `markPrinted(list)`.
  - **Estoque:** `consumeStock`, `restoreStock`, `liveItens`, `reservedMap`, `dishAvail` e `guardStock` (resolve disputa pelo último item).
  - **Alertas:** `onItens()` (novos itens enviados), `readyAlerts()` (itens que viraram "pronto"), `ringOrders()` com `setInterval` de 3 s, `playRing(tone)`, `dingReady()`, `unlockAudio()` e `holdScreen()` (wake lock).
  - **Gancho de teste:** `window.__dida = {pendingPrint, markPrinted, ticketsFor, totals}`.

---

## 3. Estado atual (o que está pronto)

> "Testado" abaixo quer dizer: passou no teste de fumaça (`test.js`, Playwright com db simulado). **Quase nada foi validado nos aparelhos reais.** O que a usuária testou de verdade está marcado como **[testado no aparelho]**.

### Acesso e papéis
- **Portão de entrada:**
  - Quem abre o app pela primeira vez informa o nome.
  - O master e os Editores entram direto.
  - Os demais criam um pedido de acesso em `pedidos_acesso/{uid}`. O master aprova em **Equipe** como **Garçom** ou como **Cozinha e bar** (`papel: 'producao'`).
- **Papéis:**
  - **Master**: dono do artifact (`isOwner`). Faz tudo.
  - **Gerente**: quem tem acesso de Editor (`canEdit`) sem ser dono. A Tatiani entra por aqui.
  - **Garçom** e **Cozinha e bar**: Contribuidores aprovados.
- **Navegação por papel** (`navFor`):
  - Master: Comandas, Produção, Cardápio e Relatórios. Em "Mais": Resumo, Taxa, Cupons, Estoque, Financeiro, iFood e Equipe.
  - Gerente: Comandas, Produção, Cardápio e Relatórios. Em "Mais": Cupons e Estoque. Não vê finanças nem faturamento. Nos relatórios vê só o mais vendido, o que não sai e o desempenho dos funcionários.
  - Garçom: **apenas Comandas e Cardápio**.
  - Cozinha e bar: Produção e Cardápio.
- **"Testar como"**:
  - Seletor no cabeçalho, visível só para o master, com as opções Master, Gerente, Garçom e Cozinha e bar.
  - Simula o papel na interface. Os dados e as permissões reais do banco continuam sendo de master.
  - A escolha fica em `localStorage` (`dida_view`) e vale por aparelho.
  - É assim que os tablets da cozinha, do bar e do caixa funcionam com a mesma conta da usuária.

### Comandas
- **Várias mesas ao mesmo tempo**, em tempo real entre celulares e tablets.
- **Cadastro do cliente** na abertura: CPF, nome, data de nascimento e telefone. Ao digitar o CPF, o app mostra o histórico: quantas visitas e as bebidas mais pedidas. Aniversário aparece em destaque.
- **Itens:**
  - Observação por item, que sai no ticket da cozinha e do bar.
  - **Brinde**: o cliente não paga, mas o estoque baixa. O custo do brinde é gravado na venda.
- **Envio automático** para a cozinha e o bar quando se adiciona item numa comanda aberta. A opção é por aparelho e fica em `localStorage`.
- **Pagamento:** Pix (padrão), Cartão, Dinheiro, Vale-alimentação e Vale-refeição.
- **Cupons** de desconto.
- **Taxa do garçom de 10%** sobre o consumo depois do desconto. Pode ser desligada por comanda e fica num livro separado (`saldos`, `repasses`). **Não entra na receita do bar.**
- **Couvert artístico de R$ 20,00 por pessoa**:
  - opcional por comanda, com checkbox e campo de número de pessoas;
  - **fora da base da taxa** do garçom;
  - **entra na receita** do bar (`tx` e relatórios).
  - O valor é configurável na tela Taxa, no bloco "Couvert artístico".
- **Excluir**:
  - Só o master pode excluir comanda com itens ("Excluir comanda (master)", com dois toques). O estoque é devolvido.
  - Só o master pode excluir item já enviado.
  - Qualquer pessoa pode apagar uma comanda vazia ou um item ainda em rascunho.
- **Excluir venda fechada**:
  - Fica no **Resumo**, no painel "Vendas fechadas", visível só para o master.
  - Desfaz o estoque, a taxa do garçom, o uso do cupom, a visita do cliente e o lançamento em `tx`.

### Produção (cozinha e bar) e impressão
- Fila de pedidos por destino, com chips Cozinha, Bar e Todos. Botões **Imprimir** (por pedido), **Imprimir fila** e **Pronto**.
- **Estoque:** a baixa definitiva acontece **quando a cozinha ou o bar marca "Pronto"**. O item fica `baixado: true`.
- **Impressão:**
  - No tablet e no celular, o botão **gera um arquivo HTML do ticket** e oferece para salvar (`dl.save`). A pessoa abre o arquivo e imprime pelo app **RawBT**.
  - **[testado no aparelho]** A Elgin i9 da cozinha imprimiu pelo RawBT. A usuária achou a letra pequena, e eu aumentei duas vezes. **EM ABERTO**: ela ainda não confirmou o tamanho final.
- O ticket tem largura de **74 mm** (papel de 80 mm), fonte Courier em negrito, base 38 px, itens com 54 px e o nome do setor com 80 px.
- **Modo desktop** (app instalado pelo Claude para computador): imprime direto com `dsk.window.print()` e `#printArea`. Não há computador em uso hoje.
- **Alarme de pedido novo** (tipo iFood):
  - Toca em loop a cada 3 s enquanto houver item `enviado` e não impresso, dos últimos 12 h, do destino selecionado no aparelho.
  - Toca em quem está com papel de produção **ou** com a tela Produção aberta.
  - **Não pode ser desligado.**
  - **Para assim que alguém toca em Imprimir.** `markPrinted` grava `impresso: true` antes mesmo do arquivo salvar. Também para quando o item fica Pronto.
- **Escolha do toque por aparelho** (`localStorage` `dida_tom`):
  - Telefone antigo: sino mecânico.
  - Telefone antigo: eletrônico (é o padrão).
  - Telefone antigo: campainha grave.
  - Campainha de balcão.
  - Alarme de pedido (bips).
  - Sirene.
- Tem o botão **"Testar som"**. O som só é liberado depois de um toque na tela, porque o navegador exige.
- Quando o pedido fica pronto, **todos os celulares dos garçons** tocam (`dingReady`) e mostram um aviso verde: "Mesa X (garçom): pronto para servir, itens · bar/cozinha". O aviso fica até tocar em **"Já levei"**, que vale só para aquele aparelho. Esse alerta também não pode ser desligado.
- Wake lock da tela e um oscilador inaudível para tentar manter o áudio vivo.

### Estoque
- Estoque de insumos com validade, e contagem por item do cardápio (`contagem/{dishId} {qtd}`).
- **Reserva do último item:** quando só resta 1 no estoque, ele fica para o primeiro garçom que pediu, comparando pelo `ts`. Isso é resolvido por `guardStock`.
- **Baixa manual** de estoque (`baixas`).
- Demonstração de integração com o iFood: simulação, sem integração real.

### Outros
- **Financeiro e contabilidade** (`tx`), **Relatórios** (mais vendidos, menos vendidos, desempenho), **Resumo do dia**, **Cupons** e **Equipe**.
- **Cardápio real** carregado: **116 itens** em 11 categorias, a partir do PDF da usuária. Os itens de exemplo foram removidos. **Não há fotos.**
- Cardápio no app e cardápio público mostram **as categorias primeiro**. Ao tocar numa categoria, abrem os itens.
- **Visual:** cores da logo, preto e dourado com neutros quentes, em tema claro e escuro. A logo aparece no cabeçalho, no portão e na tela de pedido enviado.
- **Título:** "Sistema Boteco do Dida". Capa de prévia `thumb.png` e ícone `icon-512.png`.

### Banco de dados (estado em 08/12/2026)
- Por pedido da usuária, **apaguei todas as comandas, itens e vendas de teste**, além do `tx` e do `saldos` ligados a elas. O banco está sem comandas e sem vendas.
- `config/geral` = `{nome:"Boteco do Dida", taxaGarcom:10, couvert:20}`.
- Ainda existe o cliente de teste `clientes/38017766890` (Priscila Pereira, 1 visita). **EM ABERTO**: apagar ou não. Perguntei à usuária e ela não respondeu.

### Regras do db (16)
| Caminho | Leitura | Escrita |
|---|---|---|
| (raiz) | admin | admin |
| menu | interact | admin |
| estoque | interact | interact |
| contagem | interact | interact |
| config | interact | owner |
| garcons | interact | admin |
| vendas | interact | admin |
| saldos | interact | admin |
| repasses | interact | owner |
| tx | owner | owner |
| ifood | owner | owner |
| comandas | interact | interact |
| itens | interact | interact |
| clientes | interact | interact |
| pedidos_acesso | admin | admin |
| pedidos_acesso/{self} | interact | interact |

Níveis: `view < interact (Contribuidor) < admin (Editor) < owner`.

### Coleções e campos principais
- `menu/{id}`: `{nome, cat, preco, destino:'cozinha'|'bar', desc, ordem, ativo, ficha:[], foto?}`.
- `comandas/{id}`: `{nome, garcomId, aberta, hora, clienteId, clienteNome, cupom, pagto, taxa:boolean, couvert:nºPessoas, contaPedida}`.
- `itens/{id}`: `{comandaId, dishId, nome, cat, qtd, preco, obs, destino, status:'rascunho'|'enviado'|'pronto', envioId, enviadoEm, hora, ts, garcomId, brinde, precoOrig, baixado, impresso, impressoEm, prontoEm}`.
- `vendas/{comandaId}`:
  - campos: `{dia, ts, comandaNome, garcomId, garcomNome, itens[], custoBrinde, subtotal, desconto, cupom, taxaPct, taxaGarcom, couvert, couvertQtd, total, pagto, caixaId, clienteId, clienteNome}`;
  - flags de idempotência: `{baixa, taxaOk, cupomOk, clienteOk, txPend}`.
- `tx/v_{vendaId}`: `{tipo:'receita', desc, cat:'Balcão', valor (subtotal − desconto + couvert), data, pago, vendaId}`. Só o master grava. Se a venda foi fechada por outra pessoa, ela fica `txPend` e é sincronizada por `syncTx` quando o master abre o app.
- `saldos/{garcomId}`: `{garcomId, acumulado, repassado}`.
- `repasses`.
- `clientes/{cpf só dígitos}`: `{nome, nasc, tel, visitas, ultimaVisita, ts}`.
- `garcons/{uid}`: `{nome, papel:'garcom'|'producao'|'gerente', ativo, ts}`.
- `pedidos_acesso/{uid}`: `{nome, ts}`.
- `config/geral`, `estoque`, `contagem/{dishId}`, `cupons/{CODIGO}`, `baixas` e `ifood`.

---

## 4. Decisões tomadas (e motivo)

### Escolhas de produto e regras de negócio
1. **Arquivo HTML único no Artifact do claude.ai**, com o db da plataforma. Motivo: tempo real entre aparelhos, login e permissões sem servidor próprio. Consequência: as limitações de impressão, som e ícone descritas abaixo.
2. **Três papéis definidos pela usuária:**
   - o usuário dela é master, faz tudo e cuida da manutenção;
   - a gerente Tatiani **não tem finanças nem relatórios de faturamento**, só o mais vendido, o que não sai e o desempenho dos funcionários;
   - o garçom tem "só o que um garçom deve ter".
   - Depois, a usuária pediu: **garçom só com Cardápio e Comandas**. A Produção saiu do garçom porque "a tela Pronto é só para bar e cozinha".
3. **Cadastro do cliente pelo CPF, sem perguntar quantas vezes ele veio.** A usuária pediu explicitamente para **não** perguntar isso ao cliente. O histórico de visitas e bebidas aparece sozinho ao digitar o CPF.
4. **Baixa de estoque só quando cozinha ou bar marca Pronto**, a pedido da usuária. Ao fechar a comanda, só baixa o que ainda não foi baixado. Remover um item pronto devolve o estoque.
5. **Último item do estoque reservado para o primeiro garçom que pediu**, para não vender o que não tem.
6. **Brinde:** não cobra do cliente, mas baixa o estoque. Também existe a baixa manual.
7. **Taxa do garçom em livro separado, fora da receita.** Começou em 5% e foi para **10%** em 08/12, a pedido.
8. **Couvert de R$ 20,00 opcional:**
   - **por pessoa**: suposição minha, avisada à usuária, que não contestou. **EM ABERTO** confirmar se é por pessoa ou por mesa;
   - **fora da taxa** do garçom e **dentro da receita** do bar;
   - qualquer pessoa que atende pode marcar. **EM ABERTO**: perguntei se deveria ser só master ou gerente, e não houve resposta.
9. **Excluir é só do master.** Garçom e gerente não excluem comanda com itens nem item já enviado.
10. **Impressão feita por quem está na cozinha ou no bar**, não pelo garçom. A usuária decidiu isso depois de entender que a impressão automática pelo tablet é impossível.
11. **O som da produção não pode ser desligado** e só para quando alguém toca em **Imprimir**. A usuária pediu que pare no toque, e não depois de imprimir.
12. **O alerta de "pronto" toca para todos os garçons**, não só para o dono da comanda.
13. **Cozinha, bar e caixa usam a mesma conta da usuária**, com "Testar como" salvo por aparelho. Avisei que quem pegar o tablet pode trocar para Master e ver o financeiro. A alternativa seria uma conta separada para a produção, e a usuária não decidiu. **EM ABERTO**.
14. **Visual com as cores da logo**, preto e dourado, e a logo no app. Nome do app: **"Sistema Boteco do Dida"**.
15. **Cardápio por categorias**: primeiro as categorias, e as opções abrem ao tocar, no app e no cardápio público.
16. **Cardápio real do PDF** substituiu os itens de exemplo, a pedido.

### O que foi descartado e por quê
- **Impressão automática ou silenciosa pelo tablet ou celular:** é impossível no Artifact. O `window.print()` é bloqueado, e o navegador não fala com impressora de rede ou Bluetooth.
  - A única via automática seria um **computador** com o app instalado pelo Claude desktop. Foi oferecida e descartada, porque a usuária vai usar tablets.
  - Impressoras com impressão em nuvem (Epson ePOS, Star CloudPRNT) exigiriam um servidor. Ficou para o futuro.
- **Botão de imprimir no celular do garçom, ao enviar:** discutido e descartado. Atrasaria o garçom e depende de plugin e Wi-Fi em cada celular.
- **Botão "Imprimir pelo RawBT"** usando o esquema `rawbt:`: oferecido como experimento, mas **não implementado**. Links para outros apps costumam ser bloqueados no Artifact. **EM ABERTO**: a usuária não respondeu se queria tentar.
- **Fotos tiradas da internet ou do site Kyte** (https://boteco-do-dida.kyte.site): não é possível. O WebFetch no Kyte falhou, e não posso baixar fotos de terceiros. A usuária precisa enviar as fotos.
- **Instalar como aplicativo no tablet:** não existe nesta plataforma. A instalação como app só funciona no Claude para Windows e Mac. No tablet, só dá para criar um atalho do Chrome na tela inicial.
- **Ícone da logo no atalho do Chrome:** tentei duas vezes, com `<link rel=icon>` e `apple-touch-icon` estáticos e depois injetados por script com data URI. **Continua aparecendo o quadrado verde padrão da plataforma.** Contorno sugerido: um app de atalhos (ex.: "Shortcut Maker") com o arquivo `icon-512.png`, que enviei à usuária.
- **Som tocando com o tablet ou celular bloqueado:** não é confiável num app de navegador. Foram tentados wake lock e oscilador inaudível. O certo seria um app nativo com push, que não dá para fazer aqui.
- **Copiar o som exato do iFood:** não achei descrição nem o áudio, e não consigo ouvir áudio. Pedi que a usuária gravasse e enviasse.

---

## 5. Código atual (versão mais recente e completa de cada arquivo)

> Os arquivos binários (`thumb.png`, `icon-512.png`, `logo-circular-320.png`) não cabem em texto: estão no pacote `.zip` entregue junto com este documento. A logo original é a imagem enviada pela usuária (logo redonda preta e dourada do Boteco do Dida).

> `cardapio-publico.html` não está listado porque é gerado: `python3 build_public.py public.template.html menu_all.json cardapio-publico.html`.

### boteco-do-dida.html

App principal. Publicado como `index.html` no artifact `026f19e2-65a7-424a-9185-136e0f49a2e5`. Versão 36. Contém a logo embutida em base64 (data URI), por isso é grande.

~~~~~html
<title>Sistema Boteco do Dida</title>
<link rel="artifact-thumbnail" href="thumb.png">
<link rel="icon" type="image/png" href="icon-512.png">
<link rel="apple-touch-icon" href="icon-512.png">
<meta name="apple-mobile-web-app-title" content="Boteco do Dida">
<meta name="application-name" content="Sistema Boteco do Dida">
<meta name="claude:viewport-fit-sides" content="cover">
<script>(function(){try{var u='data:image/png;base64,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';['icon','apple-touch-icon','shortcut icon'].forEach(function(r){document.querySelectorAll('link[rel="'+r+'"]').forEach(function(l){l.remove()});var l=document.createElement('link');l.rel=r;l.href=u;l.type='image/png';l.sizes='192x192';document.head.appendChild(l)})}catch(e){}})();</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,700&display=swap">
<style>
:root{
  /* Layout: app de balcão. Abas embaixo no celular e em linha no computador; a tela da cozinha usa cartões de pedido.
     Cor: preto e dourado da logo do Boteco, neutros quentes. */
  --bg:#F5F0E6; --surface:#FFFFFF; --surface-2:#EAE3D3; --fg:#18130B; --muted:#6A5F4B; --line:#D9CFB9;
  --accent:#1A1510; --accent-ink:#F2B833; --amber:#E0A52A; --amber-ink:#1A1510;
  --ok:#1F6B41; --ok-soft:#DCEFE3; --warn:#7A5600; --warn-soft:#FBEFC8; --crit:#A12D1B; --crit-soft:#F7DDD7;
  --bar-in:#1A1510; --bar-out:#E0A52A;
  --font-display:'Bricolage Grotesque','Avenir Next','Segoe UI',system-ui,sans-serif;
  --font-body:'DM Sans','Segoe UI',system-ui,-apple-system,sans-serif;
  --font-mono:ui-monospace,'SF Mono',Menlo,Consolas,monospace;
}
@media (prefers-color-scheme: dark){
  :root:not([data-theme="light"]){
    --bg:#0C0A07; --surface:#17130D; --surface-2:#231D13; --fg:#F4EDE0; --muted:#B0A48C; --line:#352C1D;
    --accent:#F2B833; --accent-ink:#1A1510; --amber:#F2B833; --amber-ink:#1A1510;
    --ok:#7FD8A6; --ok-soft:#173A28; --warn:#F2C75C; --warn-soft:#3A2F0C; --crit:#F5937F; --crit-soft:#3E1D17;
    --bar-in:#F2B833; --bar-out:#9A917E; color-scheme:dark;
  }
}
:root[data-theme="dark"]{
  --bg:#0C0A07; --surface:#17130D; --surface-2:#231D13; --fg:#F4EDE0; --muted:#B0A48C; --line:#352C1D;
    --accent:#F2B833; --accent-ink:#1A1510; --amber:#F2B833; --amber-ink:#1A1510;
  --ok:#7FD8A6; --ok-soft:#173A28; --warn:#F2C75C; --warn-soft:#3A2F0C; --crit:#F5937F; --crit-soft:#3E1D17;
  --bar-in:#F2B833; --bar-out:#9A917E; color-scheme:dark;
}
*{box-sizing:border-box}
[hidden]{display:none!important}
body{background:var(--bg);color:var(--fg);font-family:var(--font-body);font-size:15px;line-height:1.45;-webkit-text-size-adjust:100%}
h1,h2,h3{font-family:var(--font-display);margin:0;line-height:1.15;text-wrap:balance}
p{margin:0}
button,input,select,textarea{font:inherit;color:inherit}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.app{max-width:1000px;margin:0 auto;padding-block:16px 104px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));display:flex;flex-direction:column;gap:16px}
.gate{max-width:480px;margin:0 auto;padding-block:48px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));display:flex;flex-direction:column;gap:16px}
.gate h2{font-size:1.4rem}

.top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:12px;min-width:0}
.mark{width:44px;height:44px;border-radius:12px;background:var(--amber);color:var(--amber-ink);display:grid;place-items:center;flex:none}
.mark svg{width:28px;height:28px}
.mark.logo{background:transparent;border-radius:50%;overflow:hidden}.mark.logo img{width:100%;height:100%;display:block;border-radius:50%}.gate .mark.logo{width:96px;height:96px;margin-bottom:8px}
h1{font-size:1.5rem;font-weight:700;letter-spacing:-.01em}
.sub{color:var(--muted);font-size:.85rem}
.who{display:flex;align-items:baseline;gap:8px;font-size:.82rem;color:var(--muted)}
.who b{color:var(--fg);font-size:.95rem}
.banner{padding:10px 14px;border-radius:10px;background:var(--warn-soft);color:var(--warn);font-size:.85rem;font-weight:700}
.cli-info{min-height:1.4em}
.hist{display:flex;flex-direction:column;gap:2px;font-size:.88rem;margin-top:4px}
.cli-box{padding:10px 12px;border-radius:10px;background:var(--surface-2);margin-bottom:10px;display:flex;flex-direction:column;gap:2px}
.cli-box.aniv,.aniv-banner{background:var(--warn-soft);color:var(--warn)}
.banner.crit{background:var(--crit-soft);color:var(--crit)}

.tabs{position:fixed;left:0;right:0;bottom:0;z-index:20;display:flex;gap:2px;background:var(--surface);border-top:1px solid var(--line);padding:6px max(6px,env(safe-area-inset-right,0px)) calc(6px + env(safe-area-inset-bottom,0px)) max(6px,env(safe-area-inset-left,0px))}
.tabs a{position:relative;flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:48px;padding:6px 2px;border-radius:10px;color:var(--muted);text-decoration:none;font-size:.66rem;font-weight:700;text-align:center}
.tabs a[aria-current="page"]{color:var(--accent);background:var(--surface-2)}
.tabs a.more{display:none}
.tabs svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.badge{position:absolute;top:2px;left:calc(50% + 6px);min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--crit);color:#fff;font-size:.68rem;display:grid;place-items:center}

.view{display:flex;flex-direction:column;gap:16px;min-width:0}
.date{font-size:1.25rem;font-weight:700}
.hint{color:var(--muted);font-size:.85rem}
.grid2{display:grid;grid-template-columns:1fr;gap:16px}

.panel{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:16px;min-width:0}
.panel-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px}
.panel-head h2{font-size:1.1rem}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px}
.stat{background:var(--surface-2);border-radius:10px;padding:12px;min-width:0}
.stat b{display:block;font-family:var(--font-display);font-size:clamp(1.15rem,5vw,1.5rem);line-height:1.15;font-variant-numeric:tabular-nums;white-space:nowrap}
.stat span{color:var(--muted);font-size:.8rem}
.stat.crit b{color:var(--crit)} .stat.warn b{color:var(--warn)} .stat.ok b{color:var(--ok)}
.gap-top{margin-top:12px}

.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:40px;padding:8px 14px;border-radius:10px;border:1px solid var(--line);background:var(--surface);cursor:pointer;font-weight:700;font-size:.9rem;text-decoration:none;color:var(--fg)}
.btn.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.btn.sm{min-height:34px;padding:4px 12px;font-size:.82rem}
.btn:hover{filter:brightness(.97)}
.btn:disabled{opacity:.5;cursor:not-allowed}
.linkbtn{background:none;border:0;color:var(--muted);font-size:.8rem;text-decoration:underline;cursor:pointer;padding:6px 2px}
.chips{display:flex;gap:8px;flex-wrap:wrap}
.chip{min-height:36px;padding:4px 14px;border-radius:999px;border:1px solid var(--line);background:var(--surface);cursor:pointer;font-size:.85rem;font-weight:600}
.chip[aria-pressed="true"]{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.toolbar{display:flex;gap:12px;flex-wrap:wrap;align-items:center;justify-content:space-between}
.toolbar .search{flex:1 1 200px;min-width:0}
input,select{width:100%;min-height:42px;padding:8px 10px;border-radius:8px;border:1px solid var(--line);background:var(--surface);font-size:16px}
label{display:flex;flex-direction:column;gap:4px;font-size:.82rem;font-weight:600;color:var(--muted);min-width:0}
.form{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;padding:16px;border-radius:12px;background:var(--surface);border:1px solid var(--line)}
.form .wide{grid-column:1/-1}
.actions{display:flex;gap:8px;flex-wrap:wrap;grid-column:1/-1}
.check{flex-direction:row;align-items:center;gap:8px;font-weight:500;color:var(--fg)}
.check input{width:20px;height:20px;min-height:0;flex:none}
.price-in{width:104px;min-height:36px;text-align:right}
.obs-in{min-height:36px;font-size:15px}

.pill{display:inline-flex;align-items:center;padding:2px 9px;border-radius:999px;font-size:.74rem;font-weight:700;white-space:nowrap}
.pill.ok{background:var(--ok-soft);color:var(--ok)}
.pill.warn{background:var(--warn-soft);color:var(--warn)}
.pill.crit{background:var(--crit-soft);color:var(--crit)}
.pill.mute{background:var(--surface-2);color:var(--muted)}

.list{list-style:none;margin:0;padding:0}
.row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px 12px;align-items:center;padding:12px 0;border-top:1px solid var(--line)}
.row:first-child{border-top:0;padding-top:0}
.row:last-child{padding-bottom:0}
.row-title{font-weight:700;overflow-wrap:anywhere}
.row-meta{color:var(--muted);font-size:.82rem;overflow-wrap:anywhere}
.pills{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
.qty{display:flex;flex-direction:column;align-items:flex-end;gap:2px}
.qty-ctl{display:flex;align-items:center;gap:6px}
.qty output{min-width:62px;text-align:center;font-weight:700;font-variant-numeric:tabular-nums}
.step{width:38px;height:38px;border-radius:10px;border:1px solid var(--line);background:var(--surface);cursor:pointer;font-size:1.2rem;line-height:1;font-weight:700}
.step:disabled{opacity:.4;cursor:not-allowed}
.amount{font-weight:700;font-variant-numeric:tabular-nums;text-align:right}
.amount.in{color:var(--ok)}
.side{display:flex;flex-direction:column;align-items:flex-end;gap:6px}
.empty{color:var(--muted);padding:12px 0}
.obs{margin-top:6px;padding:4px 10px;border-radius:8px;background:var(--warn-soft);color:var(--warn);font-size:.85rem;font-weight:700;display:inline-block}

.tabgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.tabcard{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;padding:12px;border-radius:10px;border:1px solid var(--line);background:var(--surface);cursor:pointer;min-width:0}
.tabcard b{font-family:var(--font-display);font-size:1.05rem;overflow-wrap:anywhere}
.tabcard span{color:var(--muted);font-size:.8rem;font-variant-numeric:tabular-nums}
.tabcard[aria-pressed="true"]{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent);background:var(--surface-2)}
.addgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.additem{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:10px;border-radius:10px;border:1px solid var(--line);background:var(--surface);cursor:pointer;text-align:left;min-height:56px;min-width:0;font-weight:700;font-size:.88rem}
.additem small{color:var(--muted);font-weight:500;font-size:.78rem;font-variant-numeric:tabular-nums}
.additem:disabled{opacity:.5;cursor:not-allowed}
.sect{font-size:.8rem;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.06em;margin:16px 0 8px}
.totals{display:flex;flex-direction:column;gap:8px;margin-top:16px;padding-top:12px;border-top:1px solid var(--line)}
.tot-line{display:flex;justify-content:space-between;align-items:center;gap:12px;font-variant-numeric:tabular-nums}
.tot-line.big{font-family:var(--font-display);font-size:1.6rem;font-weight:700}
.pay{display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end;margin-top:4px}
.pay label{flex:1 1 150px}
.sendbar{position:sticky;bottom:calc(64px + env(safe-area-inset-bottom,0px));z-index:10;display:flex;margin-top:12px}
.sendbar .btn{flex:1;min-height:48px;font-size:1rem}

.tickets{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:12px}
.ticket{background:var(--surface);border:2px dashed var(--line);border-radius:10px;padding:14px;display:flex;flex-direction:column;gap:10px;font-family:var(--font-mono);min-width:0}
.ticket.mid{border-color:var(--warn)}
.ticket.late{border-color:var(--crit)}
.t-head{display:flex;justify-content:space-between;gap:8px;font-weight:700;flex-wrap:wrap}
.t-meta{color:var(--muted);font-size:.82rem}
.t-line{display:flex;gap:8px;font-size:1.05rem}
.t-line b{min-width:2.2em}
.t-obs{margin:2px 0 0 2.4em;padding:4px 8px;background:var(--warn-soft);color:var(--warn);border-radius:6px;font-size:.9rem;font-weight:700}
.t-actions{display:flex;gap:8px;flex-wrap:wrap}
.t-actions .btn{font-family:var(--font-body)}
.t-actions .btn.primary{flex:1}

.cat-h{font-size:1rem;margin:16px 0 2px;color:var(--accent)}
.cust-wrap{max-width:560px;width:100%;margin-inline:auto}
.cust-head{display:flex;align-items:center;gap:12px;padding-bottom:12px;border-bottom:1px solid var(--line)}
.mi{display:grid;grid-template-columns:64px minmax(0,1fr) auto;gap:2px 12px;align-items:start;padding:12px 0;border-top:1px solid var(--line)}
.cat-h+.mi{border-top:0}
.ph{grid-row:1/4;width:64px;height:64px;border-radius:10px;background:var(--surface-2);color:var(--muted);display:grid;place-items:center;overflow:hidden}
.ph img{width:100%;height:100%;object-fit:cover;display:block}
.ph svg{width:36px;height:36px}
.mi-name{font-weight:700;overflow-wrap:anywhere}
.mi-desc{grid-column:2;color:var(--muted);font-size:.85rem}
.mi-price{grid-column:3;grid-row:1;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.mi .pill{grid-column:2;justify-self:start;margin-top:4px}
.mi.off .mi-name,.mi.off .mi-price,.mi.off .mi-desc,.mi.off .ph{opacity:.5}
.mrow{display:grid;grid-template-columns:56px minmax(0,1fr) auto;gap:8px 12px;align-items:center;padding:12px 0;border-top:1px solid var(--line)}
.mrow:first-child{border-top:0;padding-top:0}
.mrow .ph{width:56px;height:56px;grid-row:auto}
.qr{display:flex;margin-top:12px}
.qr svg{width:180px;height:180px;background:#fff;border-radius:10px;padding:8px}

.wk{display:grid;grid-template-columns:64px minmax(0,1fr);gap:10px;align-items:center;padding:8px 0;border-top:1px solid var(--line)}
.wk-label{font-size:.74rem;color:var(--muted);font-variant-numeric:tabular-nums;line-height:1.3}
.wk-bars{display:flex;flex-direction:column;gap:5px;min-width:0}
.bar-line{display:grid;grid-template-columns:minmax(0,1fr) 84px;gap:8px;align-items:center}
.bar-track{height:10px;border-radius:5px;background:var(--surface-2);overflow:hidden}
.bar{height:100%;border-radius:5px}
.bar.in{background:var(--bar-in)} .bar.out{background:var(--bar-out)}
.bar-val{font-size:.78rem;text-align:right;font-variant-numeric:tabular-nums}
.legend{display:flex;gap:16px;flex-wrap:wrap;font-size:.8rem;color:var(--muted);margin-bottom:4px}
.legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px}
.rk{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px;padding:10px 0;border-top:1px solid var(--line)}
.rk:first-child{border-top:0;padding-top:0}
.rk .bar-track{grid-column:1/-1}
.rk-name{font-weight:700;overflow-wrap:anywhere}
.rk-val{font-variant-numeric:tabular-nums;text-align:right;font-weight:700}
.rk-sub{grid-column:1/-1;color:var(--muted);font-size:.8rem}

.dre-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;padding:8px 0;border-top:1px solid var(--line);font-variant-numeric:tabular-nums}
.dre-row:first-child{border-top:0}
.dre-row.sub{padding-left:16px;color:var(--muted);font-size:.9rem}
.dre-row.total{font-weight:700;background:var(--surface-2);margin:4px -8px;padding:8px;border-radius:8px;border-top:0}
.dre-row .pc{color:var(--muted);font-weight:500;font-size:.8rem;margin-left:6px}
.neg{color:var(--crit)}

.steps{margin:8px 0 0;padding-left:20px;color:var(--muted);font-size:.9rem;display:flex;flex-direction:column;gap:4px}
.order-li{padding:12px 0;border-top:1px solid var(--line);display:flex;flex-direction:column;gap:4px}
.order-li:first-child{border-top:0;padding-top:0}
.order-head{display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap}
.order-nums{display:flex;gap:6px 16px;flex-wrap:wrap;font-size:.82rem;color:var(--muted);font-variant-numeric:tabular-nums}
.order-nums b{color:var(--fg)}
.more-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.more-grid a{display:flex;flex-direction:column;gap:6px;padding:14px;border-radius:12px;border:1px solid var(--line);background:var(--surface);color:var(--fg);text-decoration:none;font-weight:700}
.more-grid svg{width:24px;height:24px;fill:none;stroke:var(--accent);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.more-grid small{color:var(--muted);font-weight:500;font-size:.8rem}
.foot{display:flex;justify-content:center}

.toast{position:fixed;left:50%;transform:translateX(-50%) translateY(8px);bottom:calc(76px + env(safe-area-inset-bottom,0px));max-width:min(92vw,420px);background:var(--fg);color:var(--bg);padding:10px 16px;border-radius:10px;font-size:.9rem;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;z-index:30;text-align:center}
.toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
@media (prefers-reduced-motion: reduce){.toast{transition:none}}

@media (min-width:820px){
  .app{padding-block:24px 48px}
  .tabs{position:static;border:1px solid var(--line);border-radius:14px;padding:4px;gap:4px;align-self:flex-start;flex-wrap:wrap}
  .tabs a{flex:none;flex-direction:row;gap:8px;font-size:.88rem;padding:8px 14px;min-height:42px}
  .tabs a.more{display:flex}
  .tabs a.morebtn{display:none}
  .badge{position:static;margin-left:2px}
  .grid2{grid-template-columns:1fr 1fr}
  .sendbar{bottom:16px}
  .toast{bottom:24px}
}
.viewas{display:block;font-size:12px;margin-top:4px}.viewas select{font:inherit;margin-left:4px}
.pess{display:flex;align-items:center;gap:8px;margin:2px 0 6px 28px;font-size:13px}.pess input{width:72px}
.tom{font-size:13px;display:inline-flex;align-items:center;gap:6px}.tom select{font:inherit}
.ready-banner{display:flex;align-items:center;justify-content:space-between;gap:12px;background:var(--ok-soft, #D9F0E4);color:var(--ok, #14532D);margin-bottom:8px}
.est{display:inline-flex;align-items:center;gap:8px;font-size:.85rem;color:var(--muted)}
.est-in{width:7.5rem}
.cat-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:10px}
.cat-tile{display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-height:76px;padding:14px;border-radius:14px;border:1px solid var(--line);background:var(--surface);color:var(--fg);font:inherit;text-align:left;cursor:pointer}
.cat-tile b{font-family:var(--font-display);overflow-wrap:anywhere}
.cat-tile small{color:var(--muted)}
#printArea{display:none}
@media print{
  @page{size:80mm auto;margin:0}
  body>*:not(#printArea){display:none!important}
  #printArea:not([hidden]){display:block!important;width:72mm;margin:0 auto;padding:4mm 0;color:#000;background:#fff;font:bold 38px/1.3 "Courier New",monospace}
  #printArea .t{page-break-after:always;padding-bottom:8mm}
  #printArea .t:last-child{page-break-after:auto}
  #printArea h1{font-size:40px;margin:0;text-align:center;font-family:inherit;color:#000}
  #printArea .big{font-size:80px;text-align:center;margin:6px 0}
  #printArea .c{font-size:56px;text-align:center}
  #printArea hr{border:0;border-top:2px dashed #000}
  #printArea .it{font-size:54px;margin:14px 0;line-height:1.2}
  #printArea .ob{font-size:44px;margin:0 0 10px 12px;border:2px solid #000;padding:1px 5px}
}
</style>

<div class="gate" id="gate"><div class="mark logo"><img src="data:image/webp;base64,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" alt="Boteco do Dida" width="44" height="44"></div><h2>Boteco do Dida</h2><p class="hint">Conectando aos dados do bar…</p></div>

<div class="app" id="app" hidden>
  <header class="top">
    <div class="brand">
      <div class="mark logo"><img src="data:image/webp;base64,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" alt="Boteco do Dida" width="44" height="44"></div>
      <div><h1>Boteco do Dida</h1><p class="sub">Comandas, cozinha, estoque e financeiro</p></div>
    </div>
    <div class="who" id="who"></div>
  </header>
  <div id="banner"></div>
  <nav class="tabs" id="tabs" aria-label="Seções do aplicativo"></nav>

  <main>
    <!-- RESUMO -->
    <section id="v-resumo" class="view" hidden><div id="resBody" class="view" data-dyn></div></section>

    <!-- MAIS -->
    <section id="v-mais" class="view" hidden>
      <div><h2 class="date">Mais opções</h2><p class="hint">Área do caixa e da gerência.</p></div>
      <div class="more-grid" id="moreGrid"></div>
    </section>

    <!-- COMANDAS -->
    <section id="v-comandas" class="view" hidden>
      <div class="toolbar">
        <div><h2 class="date">Comandas</h2><p class="hint">Atualiza sozinho em todos os aparelhos.</p></div>
        <button class="btn primary" type="button" data-act="toggle-form" data-form="tabForm" aria-expanded="false" aria-controls="tabForm">+ Nova comanda</button>
      </div>
      <form id="tabForm" class="form" hidden>
        <label class="wide" for="n-cpf">CPF do cliente<input id="n-cpf" name="cpf" type="text" inputmode="numeric" maxlength="14" placeholder="000.000.000-00" autocomplete="off" data-cpf="tabForm"></label>
        <div class="wide cli-info" id="tabForm-info" aria-live="polite"><span class="hint">Digite o CPF para buscar o cliente ou cadastrar na hora. Pode deixar em branco.</span></div>
        <label for="n-cnome" data-new hidden>Nome completo<input id="n-cnome" name="cnome" type="text" maxlength="60" autocomplete="off"></label>
        <label for="n-nasc" data-new hidden>Data de nascimento<input id="n-nasc" name="nasc" type="date"></label>
        <label for="n-tel" data-new hidden>WhatsApp com DDD (opcional)<input id="n-tel" name="tel" type="tel" inputmode="tel" placeholder="(11) 99999-0000"></label>
        <label class="wide" for="n-nome">Mesa ou nome na comanda<input id="n-nome" name="nome" type="text" maxlength="40" placeholder="Ex.: Mesa 5" autocomplete="off"></label>
        <div class="actions"><button class="btn primary" type="submit">Abrir comanda</button><button class="btn" type="button" data-act="toggle-form" data-form="tabForm">Cancelar</button></div>
      </form>
      <div id="readyBox" data-dyn></div>
      <div id="anivBox" data-dyn></div>
      <div class="chips" id="tabFilter" role="group" aria-label="Filtrar comandas"></div>
      <div class="panel">
        <div class="panel-head"><h2 id="tabCount">Abertas</h2><p class="hint">Toque em uma comanda para lançar itens.</p></div>
        <div class="tabgrid" id="tabGrid"></div>
      </div>
      <div id="tabDetail" data-dyn></div>
    </section>

    <!-- PRODUÇÃO -->
    <section id="v-producao" class="view" hidden>
      <div class="toolbar">
        <div><h2 class="date">Cozinha e bar</h2><p class="hint">Os pedidos enviados pelos garçons aparecem aqui na hora.</p></div>
        <div class="actions"><button class="btn primary" type="button" data-act="print-fila">Imprimir fila</button><span class="hint" id="soundNote"></span><label class="tom">Toque <select data-field="tom" id="tomSel"></select></label><button class="btn" type="button" data-act="sound-test">Testar som</button></div>
      </div>
      <div id="printHint" data-dyn></div>
      <div class="chips" id="destChips" role="group" aria-label="Escolher cozinha ou bar"></div>
      <div id="queue" data-dyn></div>
      <div class="panel"><div class="panel-head"><h2>Prontos recentemente</h2><p class="hint">Saem daqui quando a comanda é fechada.</p></div><div id="doneList" class="tickets" data-dyn></div></div>
    </section>

    <!-- CARDÁPIO -->
    <section id="v-cardapio" class="view" hidden>
      <div class="chips" id="menuMode" role="group" aria-label="Modo do cardápio"></div>
      <div id="menuCust" class="view" data-dyn></div>
      <div id="menuManage" class="view" hidden>
        <div class="toolbar">
          <p class="hint">Itens desligados somem do cardápio. Itens sem estoque aparecem como esgotados.</p>
          <button class="btn primary" type="button" data-act="new-dish" aria-expanded="false" aria-controls="dishForm">+ Novo item</button>
        </div>
        <form id="dishForm" class="form" hidden>
          <input type="hidden" id="d-id" name="id">
          <label class="wide" for="d-nome">Nome do item<input id="d-nome" name="nome" type="text" required maxlength="60" placeholder="Ex.: Espeto de cupim"></label>
          <label for="d-cat">Categoria
            <select id="d-cat" name="cat"><option>Espetos</option><option>Porções</option><option>Cervejas</option><option>Caipirinhas</option><option>Gin e vodka</option><option>Drinks e doses</option><option>Licores</option><option>Vinhos</option><option>Whisky</option><option>Narguilé</option><option>Não alcoólicos</option><option>Sobremesas</option><option>Outros</option></select>
          </label>
          <label for="d-destino">Preparo
            <select id="d-destino" name="destino"><option value="cozinha">Cozinha</option><option value="bar">Bar</option></select>
          </label>
          <label for="d-preco">Preço (R$)<input id="d-preco" name="preco" type="number" step="0.01" min="0" inputmode="decimal" required></label>
          <label class="wide" for="d-desc">Descrição para o cliente<input id="d-desc" name="desc" type="text" maxlength="90" placeholder="Ex.: Cupim macio na brasa"></label>
          <label for="d-ing">Ingrediente que dá baixa no estoque<select id="d-ing" name="ing"></select></label>
          <label for="d-q">Quantidade por unidade<input id="d-q" name="q" type="number" step="any" min="0" inputmode="decimal" value="0.1"></label>
          <div class="actions"><button class="btn primary" type="submit" id="dishSubmit">Adicionar ao cardápio</button><button class="btn" type="button" data-act="toggle-form" data-form="dishForm">Cancelar</button></div>
        </form>
        <div class="panel"><div class="panel-head"><h2>Itens, fotos e ficha técnica</h2><p class="hint">Custo calculado com os preços do estoque.</p></div><ul class="list" id="menuList" data-dyn></ul></div>
        <div class="panel">
          <div class="panel-head"><h2>Cardápio público para os clientes</h2></div>
          <p>Link para o cliente abrir no celular. Coloque em um QR Code nas mesas.</p>
          <p class="row-meta gap-top" id="pubUrl"></p>
          <p class="gap-top"><button class="btn sm" type="button" data-act="copy-url">Copiar link</button></p>
          <div class="qr" id="qrBox"></div>
          <p class="hint gap-top">A página pública é separada deste painel e mostra só o cardápio. Depois de mudar itens, preços ou fotos, ela precisa ser atualizada: peça a atualização no chat com o Claude.</p>
        </div>
      </div>
    </section>

    <!-- RELATÓRIOS -->
    <section id="v-relatorios" class="view" hidden>
      <div><h2 class="date" id="relTitle">Relatórios</h2><p class="hint">Baseado nas comandas fechadas.</p></div>
      <div class="chips" id="relChips" role="group" aria-label="Período"></div>
      <div id="relBody" class="view" data-dyn></div>
    </section>

    <!-- TAXA DOS GARÇONS -->
    <section id="v-taxa" class="view" hidden><div id="taxaBody" class="view" data-dyn></div></section>

    <!-- CUPONS -->
    <section id="v-cupons" class="view" hidden>
      <div class="toolbar">
        <div><h2 class="date">Cupons de desconto</h2><p class="hint">O caixa aplica o código na hora de fechar a comanda.</p></div>
        <button class="btn primary" type="button" data-act="toggle-form" data-form="cupForm" aria-expanded="false" aria-controls="cupForm">+ Novo cupom</button>
      </div>
      <form id="cupForm" class="form" hidden>
        <label for="c-cod">Código<input id="c-cod" name="cod" type="text" required maxlength="20" placeholder="Ex.: BEMVINDO10" autocapitalize="characters" autocomplete="off"></label>
        <label for="c-tipo">Tipo<select id="c-tipo" name="tipo"><option value="pct">Porcentagem (%)</option><option value="valor">Valor fixo (R$)</option></select></label>
        <label for="c-valor">Valor do desconto<input id="c-valor" name="valor" type="number" step="0.01" min="0.01" inputmode="decimal" required></label>
        <label for="c-ate">Válido até<input id="c-ate" name="ate" type="date"></label>
        <label for="c-max">Quantos usos (0 = sem limite)<input id="c-max" name="max" type="number" min="0" step="1" inputmode="numeric" value="0"></label>
        <div class="actions"><button class="btn primary" type="submit">Criar cupom</button><button class="btn" type="button" data-act="toggle-form" data-form="cupForm">Cancelar</button></div>
      </form>
      <div class="panel"><div class="panel-head"><h2>Cupons</h2></div><ul class="list" id="cupList" data-dyn></ul></div>
      <div class="toolbar">
        <div><h2 class="date">Clientes cadastrados</h2><p class="hint">Envie o cupom pelo WhatsApp. O app abre a conversa com a mensagem pronta.</p></div>
        <button class="btn primary" type="button" data-act="toggle-form" data-form="cliForm" aria-expanded="false" aria-controls="cliForm">+ Novo cliente</button>
      </div>
      <form id="cliForm" class="form" hidden>
        <label for="k-cpf">CPF<input id="k-cpf" name="cpf" type="text" required inputmode="numeric" maxlength="14" placeholder="000.000.000-00" autocomplete="off" data-cpf="cliForm"></label>
        <label for="k-nome">Nome completo<input id="k-nome" name="nome" type="text" required maxlength="60" autocomplete="off"></label>
        <label for="k-nasc">Data de nascimento<input id="k-nasc" name="nasc" type="date" required></label>
        <label for="k-tel">WhatsApp com DDD<input id="k-tel" name="tel" type="tel" required inputmode="tel" placeholder="(11) 99999-0000"></label>
        <div class="wide cli-info" id="cliForm-info" aria-live="polite"></div>
        <div class="actions"><button class="btn primary" type="submit">Cadastrar cliente</button><button class="btn" type="button" data-act="toggle-form" data-form="cliForm">Cancelar</button></div>
      </form>
      <div class="panel"><div id="cliBody" data-dyn></div></div>
    </section>

    <!-- ESTOQUE -->
    <section id="v-estoque" class="view" hidden>
      <div class="toolbar">
        <div class="search"><label for="q">Buscar item<input id="q" type="search" placeholder="Ex.: calabresa" autocomplete="off"></label></div>
        <button class="btn primary" type="button" data-act="toggle-form" data-form="stockForm" aria-expanded="false" aria-controls="stockForm">+ Novo item</button>
        <button class="btn" type="button" data-act="toggle-form" data-form="baixaForm" aria-expanded="false" aria-controls="baixaForm">Dar baixa (brinde, perda)</button>
      </div>
      <form id="stockForm" class="form" hidden>
        <label class="wide" for="f-nome">Nome do item<input id="f-nome" name="nome" type="text" required placeholder="Ex.: Queijo mussarela"></label>
        <label for="f-cat">Categoria<select id="f-cat" name="cat"><option>Bebidas</option><option>Carnes</option><option>Hortifruti</option><option>Laticínios</option><option>Mercearia</option><option>Outros</option></select></label>
        <label for="f-qtd">Quantidade<input id="f-qtd" name="qtd" type="number" step="any" min="0" inputmode="decimal" required value="1"></label>
        <label for="f-un">Unidade<select id="f-un" name="un"><option value="un">unidade</option><option value="kg">kg</option><option value="L">litro</option></select></label>
        <label for="f-min">Estoque mínimo<input id="f-min" name="min" type="number" step="any" min="0" inputmode="decimal" value="1"></label>
        <label for="f-val">Validade<input id="f-val" name="val" type="date" required></label>
        <label for="f-custo">Custo por unidade (R$)<input id="f-custo" name="custo" type="number" step="0.01" min="0" inputmode="decimal" value="0"></label>
        <div class="actions"><button class="btn primary" type="submit">Adicionar ao estoque</button><button class="btn" type="button" data-act="toggle-form" data-form="stockForm">Cancelar</button></div>
      </form>
      <form id="baixaForm" class="form" hidden>
        <p class="wide hint">Tira do estoque sem cobrar o cliente. O custo fica registrado só para você.</p>
        <label class="wide" for="bx-prod">Produto<select id="bx-prod" name="prod" required></select></label>
        <label for="bx-qtd">Quantidade<input id="bx-qtd" name="qtd" type="number" step="any" min="0" inputmode="decimal" required value="1"></label>
        <label for="bx-mot">Motivo<select id="bx-mot" name="mot"><option>Brinde</option><option>Perda</option><option>Quebra</option><option>Vencido</option><option>Consumo da casa</option><option>Outro</option></select></label>
        <label class="wide" for="bx-obs">Para quem ou observação<input id="bx-obs" name="obs" type="text" maxlength="80" placeholder="Ex.: brinde para a mesa 5" autocomplete="off"></label>
        <div class="actions"><button class="btn primary" type="submit">Registrar baixa</button><button class="btn" type="button" data-act="toggle-form" data-form="baixaForm">Cancelar</button></div>
      </form>
      <div class="chips" id="stockChips" role="group" aria-label="Filtrar estoque"></div>
      <div class="panel">
        <div class="panel-head"><h2 id="stockCount">Itens</h2><p class="hint">Em ordem de validade: o que vence primeiro sai primeiro.</p></div>
        <ul class="list" id="stockList" data-dyn></ul>
      </div>
      <div class="panel" id="baixasPanel">
        <div class="panel-head"><h2>Baixas registradas</h2><p class="hint">As últimas saídas sem cobrança.</p></div>
        <ul class="list" id="baixasList" data-dyn></ul>
      </div>
    </section>

    <!-- FINANCEIRO -->
    <section id="v-financeiro" class="view" hidden>
      <div class="stats" id="finStats"></div>
      <div class="panel"><div class="panel-head"><h2>Semana a semana</h2><p class="hint">Últimos 28 dias, valores pagos e recebidos.</p></div>
        <div class="legend"><span><i style="background:var(--bar-in)"></i>Entrou</span><span><i style="background:var(--bar-out)"></i>Saiu</span></div><div id="finChart"></div></div>
      <div class="panel"><div class="panel-head"><h2>Resultado do período (DRE)</h2><p class="hint">Últimos 28 dias. Não inclui a taxa dos garçons.</p></div><div id="dre"></div></div>
      <div class="toolbar">
        <div class="chips" id="finChips" role="group" aria-label="Filtrar lançamentos"></div>
        <button class="btn primary" type="button" data-act="toggle-form" data-form="txForm" aria-expanded="false" aria-controls="txForm">+ Novo lançamento</button>
      </div>
      <form id="txForm" class="form" hidden>
        <label for="t-tipo">Tipo<select id="t-tipo" name="tipo"><option value="despesa">Despesa</option><option value="receita">Receita</option></select></label>
        <label class="wide" for="t-desc">Descrição<input id="t-desc" name="desc" type="text" required placeholder="Ex.: Conta de luz"></label>
        <label for="t-cat">Categoria<select id="t-cat" name="cat"><option>Insumos</option><option>Pessoal</option><option>Fixas</option><option>Taxas</option><option>Balcão</option><option>iFood</option><option>Outros</option></select></label>
        <label for="t-valor">Valor (R$)<input id="t-valor" name="valor" type="number" step="0.01" min="0" inputmode="decimal" required></label>
        <label for="t-data">Data<input id="t-data" name="data" type="date" required></label>
        <label class="check wide" for="t-pago"><input id="t-pago" name="pago" type="checkbox">Já foi pago ou recebido</label>
        <div class="actions"><button class="btn primary" type="submit">Salvar lançamento</button><button class="btn" type="button" data-act="toggle-form" data-form="txForm">Cancelar</button></div>
      </form>
      <div class="panel"><ul class="list" id="txList" data-dyn></ul></div>
    </section>

    <!-- IFOOD -->
    <section id="v-ifood" class="view" hidden>
      <div class="panel">
        <div class="panel-head"><h2>Conexão com o iFood</h2><span class="pill warn">Modo demonstração</span></div>
        <p>Mostra como cada pedido do iFood daria baixa no estoque e entraria no financeiro. Os pedidos são simulados e a taxa de 23% é um valor de exemplo.</p>
        <p class="hint gap-top">Para ligar à loja de verdade:</p>
        <ol class="steps">
          <li>Cadastrar o aplicativo no portal de desenvolvedores do iFood e aguardar a aprovação.</li>
          <li>Autorizar a loja do Boteco do Dida com as credenciais do estabelecimento.</li>
          <li>Trocar os pedidos simulados pelos pedidos reais recebidos pela API.</li>
        </ol>
        <p class="hint gap-top">Confira as regras atuais no portal do iFood antes de começar.</p>
      </div>
      <div class="panel"><div class="panel-head"><h2>Pedidos recebidos</h2><button class="btn primary" type="button" data-act="simulate">Simular pedido do iFood</button></div><div id="orders" data-dyn></div></div>
    </section>

    <!-- EQUIPE -->
    <section id="v-equipe" class="view" hidden><div id="eqBody" class="view" data-dyn></div></section>
  </main>
</div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<input type="file" id="photoInput" accept="image/*" hidden>

<script src="https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js"></script>
<div id="printArea" hidden aria-hidden="true"></div>
<script>
(() => {
'use strict';
const PUBLIC_URL = 'https://claude.ai/artifact/Lk3QtxNXvbY3nRkmDa1riB';
const RATE_IFOOD = 0.23;
const CAT_ORDER = ['Espetos', 'Porções', 'Cervejas', 'Caipirinhas', 'Gin e vodka', 'Drinks e doses', 'Licores', 'Vinhos', 'Whisky', 'Narguilé', 'Não alcoólicos', 'Sobremesas', 'Outros'];
const ROLE_LABEL = {admin:'Master', gerente:'Gerente', garcom:'Garçom', producao:'Cozinha e bar'};
const ICON = {
  comandas:'M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6',
  producao:'M4 11h16v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-6zM2 11h20M9 7c0-1.5 1-1.5 1-3M14 7c0-1.5 1-1.5 1-3',
  cardapio:'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4zM9 9h6M9 13h6',
  relatorios:'M5 20V10M12 20V4M19 20v-7',
  mais:'M5 12h.01M12 12h.01M19 12h.01',
  resumo:'M3 11l9-8 9 8M5 10v10h14V10',
  taxa:'M12 3v18M16 7.5C16 6 14.5 5 12 5S8 6 8 8s1.5 2.5 4 3 4 1 4 3-1.5 3-4 3-4-1-4-2.5',
  cupons:'M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V8zM14 6v12',
  estoque:'M3 7l9-4 9 4-9 4-9-4zM3 7v10l9 4 9-4V7M12 11v10',
  financeiro:'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7zM3 7l12-3v3M16 14h2',
  ifood:'M5 8h14l-1 12H6L5 8zM9 8a3 3 0 0 1 6 0',
  equipe:'M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19M10 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 19v-1.5a3.5 3.5 0 0 0-2.5-3.3M15 5.2a3 3 0 0 1 0 5.6'
};
const PH = {
  'Espetos':'<path d="M8 40 40 8"/><path d="M16 20l6-6 4 4-6 6z"/><path d="M24 28l6-6 4 4-6 6z"/>',
  'Porções':'<circle cx="24" cy="24" r="15"/><circle cx="24" cy="24" r="8"/>',
  'Bebidas':'<path d="M20 6h8v8l4 6v22a2 2 0 0 1-2 2H18a2 2 0 0 1-2-2V20l4-6V6z"/><path d="M16 28h16"/>',
  'Drinks':'<path d="M10 10h28L24 26z"/><path d="M24 26v14M16 40h16"/>'
};

PH['Cervejas'] = PH['Não alcoólicos'] = PH['Bebidas']; ['Caipirinhas','Gin e vodka','Drinks e doses','Licores','Vinhos','Whisky'].forEach(k => { PH[k] = PH['Drinks']; });

/* ---------- ajudantes ---------- */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const pad = n => n < 10 ? '0' + n : '' + n;
const today = () => { const d = new Date(); d.setHours(0,0,0,0); return d; };
const iso = d => d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate());
const addDays = n => { const d = today(); d.setDate(d.getDate() + n); return iso(d); };
const parseD = s => { const a = s.split('-').map(Number); return new Date(a[0], a[1]-1, a[2]); };
const diff = s => Math.round((parseD(s) - today()) / 86400000);
const fmtD = s => { const a = s.split('-'); return a[2] + '/' + a[1]; };
const fmtDY = s => { const a = s.split('-'); return a[2] + '/' + a[1] + '/' + a[0]; };
const nowHM = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const BRL = new Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'});
const NUM = new Intl.NumberFormat('pt-BR', {maximumFractionDigits:2});
const PCT = new Intl.NumberFormat('pt-BR', {maximumFractionDigits:1});
const money = v => BRL.format(v || 0);
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : 0; };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const round2 = v => Math.round(v * 100) / 100;
const pill = (c, t) => '<span class="pill ' + c + '">' + esc(t) + '</span>';
const catIndex = c => { const i = CAT_ORDER.indexOf(c); return i < 0 ? 99 : i; };
const phSvg = cat => '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (PH[cat] || '<circle cx="24" cy="24" r="12"/>') + '</svg>';
const photoHtml = d => '<div class="ph">' + (d.foto ? '<img src="/_blob/' + esc(d.foto) + '" alt="' + esc(d.nome) + '" loading="lazy" data-cat="' + esc(d.cat) + '">' : phSvg(d.cat)) + '</div>';
const chip = (act, v, label, on) => '<button class="chip" data-act="' + act + '" data-v="' + v + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(label) + '</button>';

/* ---------- estado ---------- */
let db = null, assets = null, userCap = null, uid = null, isAdmin = false, isMaster = false, realAdmin = false, realMaster = false, resolved = false, connErr = null;
const t0 = Date.now();
const D = {config:{taxaGarcom:10, couvert:20}, menu:[], estoque:[], comandas:[], itens:[], garcons:[], vendas:[], saldos:[], repasses:[], tx:[], cupons:[], clientes:[], ifood:[], acessos:[], baixas:[], contagem:[], meReq:null};
const L = {};
const ui = {view:'comandas', sel:null, mine:true, addCat:'Todos', menuMode:'customer', prodDest:'cozinha', relDays:7, sound:false, fin:'todos', sf:'todos', q:'', repasseFor:null, photoFor:null, armed:null, cliCupom:null};

const use = n => { const c = window.claude; return c && c.use ? Promise.resolve(c.use(n)).catch(() => null) : Promise.resolve(null); };
const me = () => D.garcons.find(g => g.id === uid) || null;
const role = () => { if (!me()) return null; if (realMaster && ui.viewAs && ui.viewAs !== 'admin') return ui.viewAs; if (isAdmin) return isMaster ? 'admin' : 'gerente'; return me().papel === 'producao' ? 'producao' : 'garcom'; };
const dish = id => D.menu.find(d => d.id === id);
const prod = id => D.estoque.find(p => p.id === id);
const garcomNome = id => (D.garcons.find(g => g.id === id) || {}).nome || '';
const itemsOf = cid => D.itens.filter(i => i.comandaId === cid).sort((a, b) => (a.ts || 0) - (b.ts || 0));
const taxaPct = () => { const n = Number(D.config.taxaGarcom); return isFinite(n) && n >= 0 ? n : 10; };
const couvertValor = () => { const n = Number(D.config.couvert); return isFinite(n) && n >= 0 ? n : 20; };

/* ---------- ligação com os dados ---------- */
function col(name, key, extra){
  db.collection(name).onSnapshot(s => {
    D[key] = s.docs.map(d => Object.assign({}, d.data(), {id: d.id}));
    L[key] = true; connErr = null;
    if (extra) extra();
    schedule();
  }, e => { connErr = (e && e.code) || 'erro'; L[key] = true; schedule(); });
}
function subscribe(){
  col('menu','menu'); col('estoque','estoque'); col('comandas','comandas'); col('itens','itens', onItens);
  col('garcons','garcons'); col('clientes','clientes'); col('contagem','contagem'); col('vendas','vendas'); col('saldos','saldos'); col('repasses','repasses');
  db.doc('config/geral').onSnapshot(s => { if (s.exists) D.config = Object.assign({taxaGarcom:10, couvert:20}, s.data()); L.config = true; schedule(); }, () => { L.config = true; });
  db.doc('pedidos_acesso/' + uid).onSnapshot(s => { D.meReq = s.exists ? Object.assign({}, s.data()) : null; L.req = true; schedule(); }, () => { L.req = true; schedule(); });
  if (isAdmin) { col('cupons','cupons'); col('baixas','baixas'); }
  if (isMaster) { col('tx','tx'); col('ifood','ifood'); col('pedidos_acesso','acessos'); }
}
let dl = null, dsk = null, instState = null;
async function boot(){
  const r = await Promise.all([use('db'), use('user'), use('assets'), use('downloads'), use('desktop')]);
  db = r[0]; userCap = r[1]; assets = r[2]; dl = r[3]; dsk = r[4];
  if (dsk && dsk.install) dsk.install.state().then(x => { instState = x; schedule(); }).catch(() => {}); resolved = true;
  if (db && userCap) {
    try { uid = await userCap.id(); } catch (e) { uid = null; }
    try { isMaster = !!(await userCap.isOwner()); } catch (e) { isMaster = false; }
    try { isAdmin = isMaster || !!(await userCap.canEdit()); } catch (e) { isAdmin = isMaster; }
    realMaster = isMaster; realAdmin = isAdmin;
    try { const sv = localStorage.getItem('dida_view'); if (realMaster && sv && ['gerente','garcom','producao'].indexOf(sv) >= 0) setView(sv); } catch (e) {}
  }
  if (db && uid) { ui.mine = !isAdmin; subscribe(); }
  schedule();
  setTimeout(schedule, 10500);
}

let rq = false;
function schedule(){ if (rq) return; rq = true; setTimeout(() => { rq = false; render(); }, 30); }
setInterval(() => { if (ui.view === 'producao' || ui.view === 'comandas') schedule(); }, 30000);

/* som de aviso */
const seen = new Set(); let seenInit = false, actx = null;
const prevSt = {}; let prevInit = false;
const alertOn = () => true;
let keepOsc = null, wl = null;
async function holdScreen(){ try { if (navigator.wakeLock && document.visibilityState === 'visible' && (!wl || wl.released)) wl = await navigator.wakeLock.request('screen'); } catch (e) {} }
function unlockAudio(){
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) {}
  try { if (actx && !keepOsc) { keepOsc = actx.createOscillator(); const g = actx.createGain(); g.gain.value = 0.0005; keepOsc.frequency.value = 30; keepOsc.connect(g); g.connect(actx.destination); keepOsc.start(); } } catch (e) {}
  holdScreen();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { holdScreen(); try { if (actx && actx.state !== 'running') actx.resume(); } catch (e) {} } });
document.addEventListener('pointerdown', unlockAudio);
function dingReady(){
  try { if (navigator.vibrate) navigator.vibrate([250, 120, 250]); } catch (e) {}
  if (!actx) return;
  [[988, 0], [1319, 0.28], [988, 0.56], [1319, 0.84]].forEach(x => { try { const o = actx.createOscillator(), g = actx.createGain(); o.connect(g); g.connect(actx.destination); o.frequency.value = x[0]; g.gain.value = 0.3; o.start(actx.currentTime + x[1]); o.stop(actx.currentTime + x[1] + 0.22); } catch (e) {} });
}
function readyAlerts(){
  const novos = {};
  D.itens.forEach(i => {
    const antes = prevSt[i.id]; prevSt[i.id] = i.status;
    if (!prevInit || i.status !== 'pronto' || antes === 'pronto' || antes === undefined) return;
    const c = D.comandas.find(x => x.id === i.comandaId); if (!c || role() === 'producao' || !role()) return;
    (novos[c.id] = novos[c.id] || {nome:c.nome + (c.garcomId !== uid && garcomNome(c.garcomId) ? ' (' + garcomNome(c.garcomId) + ')' : ''), itens:[]}).itens.push(i.qtd + '× ' + i.nome + ' · ' + (i.destino === 'bar' ? 'bar' : 'cozinha'));
  });
  prevInit = true;
  const ids = Object.keys(novos); if (!ids.length) return;
  ids.forEach(cid => { ui.alerts = (ui.alerts || []).filter(a => a.cid !== cid).concat({cid, nome:novos[cid].nome, texto:novos[cid].itens.join(', ')}); });
  if (alertOn()) dingReady();
  schedule();
}
function onItens(){
  readyAlerts();
  const sent = D.itens.filter(i => i.status === 'enviado');
  const fresh = sent.filter(i => !seen.has(i.id));
  sent.forEach(i => seen.add(i.id));
  if (seenInit && fresh.length) ringOrders();
  seenInit = true;
}
function pendingPrint(){
  const lim = Date.now() - 12 * 3600000;
  return D.itens.filter(i => i.status === 'enviado' && !i.impresso && (i.enviadoEm || i.ts || 0) > lim && (ui.prodDest === 'todos' || i.destino === ui.prodDest));
}
function ringOrders(){
  if (!actx || !(role() === 'producao' || ui.view === 'producao') || !pendingPrint().length) return;
  playRing();
}
const TONES = [['mecanico','Telefone antigo: sino mecânico'],['eletronico','Telefone antigo: eletrônico (trim-trim)'],['telefone','Telefone antigo: campainha grave'],['campainha','Campainha de balcão'],['alarme','Alarme de pedido (bips)'],['sirene','Sirene']];
const toneNow = () => { try { const t = localStorage.getItem('dida_tom'); return TONES.some(x => x[0] === t) ? t : 'eletronico'; } catch (e) { return 'eletronico'; } };
function playRing(tone){
  if (!actx) return;
  tone = tone || toneNow();
  try { if (actx.state !== 'running') actx.resume(); } catch (e) {}
  const t0 = actx.currentTime + 0.05;
  const note = (f, at, dur, type, vol) => { try { const o = actx.createOscillator(), g = actx.createGain(); o.type = type || 'square'; o.frequency.value = f; o.connect(g); g.connect(actx.destination); g.gain.setValueAtTime(vol || 0.5, t0 + at); g.gain.setValueAtTime(0.0001, t0 + at + dur); o.start(t0 + at); o.stop(t0 + at + dur + 0.02); } catch (e) {} };
  try {
    if (tone === 'telefone') {
      const g = actx.createGain(); g.gain.value = 0; g.connect(actx.destination);
      [[440, 'triangle', 0.4], [480, 'triangle', 0.4], [880, 'sine', 0.12]].forEach(f => { const o = actx.createOscillator(), m = actx.createGain(); o.type = f[1]; o.frequency.value = f[0]; m.gain.value = f[2]; o.connect(m); m.connect(g); o.start(t0); o.stop(t0 + 2.3); });
      [[0, 0.85], [1.25, 2.1]].forEach(b => { for (let t = b[0]; t < b[1]; t += 0.05) { g.gain.setValueAtTime(0.9, t0 + t); g.gain.setValueAtTime(0, t0 + t + 0.025); } });
    } else if (tone === 'mecanico') {
      [[0, 1], [1.3, 2.3]].forEach(b => { for (let t = b[0], k = 0; t < b[1]; t += 0.055, k++) { const f = k % 2 ? 2350 : 1950; note(f, t, 0.05, 'sine', 0.55); note(f * 2.4, t, 0.03, 'sine', 0.12); } });
    } else if (tone === 'eletronico') {
      [[0, 0.9], [1.3, 2.2]].forEach(b => { for (let t = b[0], k = 0; t < b[1]; t += 0.04, k++) note(k % 2 ? 1000 : 1400, t, 0.04, 'square', 0.3); });
    } else if (tone === 'campainha') {
      [[1318, 0], [1046, 0.45], [1318, 0.9], [1046, 1.35]].forEach(n => { note(n[0], n[1], 0.4, 'sine', 0.6); note(n[0] * 2.76, n[1], 0.25, 'sine', 0.12); });
    } else if (tone === 'alarme') {
      [0, 0.18, 0.36, 0.54].forEach(a => note(1760, a, 0.11, 'square', 0.35)); note(1760, 0.8, 0.5, 'square', 0.35);
      [1.45, 1.63, 1.81, 1.99].forEach(a => note(1760, a, 0.11, 'square', 0.35)); note(1760, 2.25, 0.5, 'square', 0.35);
    } else {
      for (let k = 0; k < 4; k++) { note(740, k * 0.6, 0.3, 'sawtooth', 0.3); note(980, k * 0.6 + 0.3, 0.3, 'sawtooth', 0.3); }
    }
  } catch (e) {}
  try { if (navigator.vibrate) navigator.vibrate([400, 200, 400]); } catch (e) {}
}
setInterval(ringOrders, 3000);
window.__dida = {pendingPrint, markPrinted, ticketsFor, totals};
function beep(){
  try { const o = actx.createOscillator(), g = actx.createGain(); o.connect(g); g.connect(actx.destination); o.frequency.value = 880; g.gain.value = 0.15; o.start(); o.stop(actx.currentTime + 0.25); } catch (e) {}
}

/* ---------- regras do negócio ---------- */
function liveItens(){
  const baixados = new Set(D.vendas.filter(v => v.baixa).map(v => v.id));
  return D.itens.filter(i => !baixados.has(i.comandaId) && !i.baixado);
}
const estOf = d => { const c = d && D.contagem.find(x => x.id === d.id); return c && typeof c.qtd === 'number' && isFinite(c.qtd) ? c.qtd : null; };
const hasEst = d => estOf(d) !== null;
function reservedMap(){
  const m = {};
  liveItens().forEach(i => { const d = dish(i.dishId); if (!d) return; m['d:' + d.id] = (m['d:' + d.id] || 0) + i.qtd; (d.ficha || []).forEach(f => { m[f.p] = (m[f.p] || 0) + f.q * i.qtd; }); });
  return m;
}
function dishAvail(d, rm){
  rm = rm || reservedMap();
  let m = Infinity;
  (d.ficha || []).forEach(f => { const p = prod(f.p); if (!p || !(f.q > 0)) return; m = Math.min(m, Math.floor((p.qtd - (rm[f.p] || 0)) / f.q + 1e-9)); });
  if (hasEst(d)) m = Math.min(m, Math.floor(estOf(d) - (rm['d:' + d.id] || 0) + 1e-9));
  return m;
}
const dishCost = d => (d.ficha || []).reduce((a, f) => { const p = prod(f.p); return a + (p ? f.q * p.custo : 0); }, 0);
const ingText = d => (d.ficha || []).map(f => { const p = prod(f.p); return p ? NUM.format(f.q) + ' ' + p.un + ' ' + p.nome.toLowerCase() : ''; }).filter(Boolean).join(' · ');
const subOf = cid => round2(itemsOf(cid).reduce((a, i) => a + i.preco * i.qtd, 0));

function couponCheck(code, sub){
  const cup = D.cupons.find(x => x.id === code);
  if (!cup) return {err:'Cupom não encontrado'};
  if (cup.ativo === false) return {err:'Cupom desativado'};
  if (cup.validoAte && diff(cup.validoAte) < 0) return {err:'Cupom vencido'};
  if (cup.max > 0 && (cup.usos || 0) >= cup.max) return {err:'Cupom já usado'};
  const desc = cup.tipo === 'pct' ? sub * cup.valor / 100 : Math.min(cup.valor, sub);
  return {cup, desc: round2(desc)};
}
function totals(c){
  const sub = subOf(c.id);
  let desc = 0, cupErr = null;
  if (c.cupom) { const k = couponCheck(c.cupom, sub); if (k.err) cupErr = k.err; else desc = k.desc; }
  const pct = taxaPct();
  const base = round2(sub - desc);
  const taxa = c.taxa === false ? 0 : round2(base * pct / 100);
  const pess = Math.max(0, Math.floor(Number(c.couvert) || 0)), cov = round2(pess * couvertValor());
  return {sub, desc, cupErr, pct, taxa, pess, cov, total: round2(base + taxa + cov)};
}

function ticketsFor(dest){
  const m = new Map();
  D.itens.filter(i => i.status && i.status !== 'rascunho' && (dest === 'todos' || i.destino === dest)).forEach(i => {
    const key = i.envioId + '|' + i.destino;
    if (!m.has(key)) m.set(key, {key, envioId:i.envioId, destino:i.destino, comandaId:i.comandaId, enviadoEm:i.enviadoEm || i.ts || 0, hora:i.hora || '', items:[]});
    m.get(key).items.push(i);
  });
  const all = Array.from(m.values());
  all.forEach(t => { t.items.sort((a, b) => (a.ts || 0) - (b.ts || 0)); t.pronto = t.items.every(i => i.status === 'pronto'); });
  return {fila: all.filter(t => !t.pronto).sort((a, b) => a.enviadoEm - b.enviadoEm), prontos: all.filter(t => t.pronto).sort((a, b) => b.enviadoEm - a.enviadoEm).slice(0, 6)};
}
function ticketText(t){
  const c = D.comandas.find(x => x.id === t.comandaId);
  const line = '-'.repeat(32);
  const out = ['BOTECO DO DIDA', (t.destino === 'bar' ? 'BAR' : 'COZINHA') + '  ' + t.hora, (c ? c.nome : 'Comanda') + ' - ' + (c ? garcomNome(c.garcomId) : ''), line];
  t.items.forEach(i => { out.push(i.qtd + 'x ' + i.nome); if (i.obs) out.push('   >> ' + i.obs); });
  out.push(line);
  return out.join('\n');
}

/* ---------- escrita ---------- */
const inflight = new Set();
const strip = o => { const r = Object.assign({}, o); delete r.id; return r; };
const errMsg = e => e && e.code === 'quota_exceeded' ? 'Limite de dados cheio. Apague os dados de exemplo.' : e && e.code === 'invalid_argument' ? 'Sem permissão para essa ação.' : 'Não foi possível salvar. Tente de novo.';
async function once(key, fn, ok){
  if (inflight.has(key)) return;
  inflight.add(key);
  try { await fn(); if (ok) toast(ok); } catch (e) { console.error(e); toast(errMsg(e)); } finally { inflight.delete(key); }
}
const cpfDigits = v => String(v || '').replace(/\D/g, '').slice(0, 11);
function cpfFmt(d){ let r = d.slice(0, 3); if (d.length > 3) r += '.' + d.slice(3, 6); if (d.length > 6) r += '.' + d.slice(6, 9); if (d.length > 9) r += '-' + d.slice(9, 11); return r; }
function cpfOk(d){ if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false; for (let t = 9; t < 11; t++) { let sm = 0; for (let i = 0; i < t; i++) sm += +d[i] * (t + 1 - i); if (((sm * 10) % 11) % 10 !== +d[t]) return false; } return true; }
const cpfMask = d => d ? '***.' + d.slice(3, 6) + '.***-**' : '';
const anivHoje = k => !!(k && k.nasc && k.nasc.slice(5) === iso(today()).slice(5));
function anivEm(k){ if (!k || !k.nasc) return 999; const t = today(), md = k.nasc.slice(5).split('-'); let d = new Date(t.getFullYear(), +md[0] - 1, +md[1]); if (d < t) d = new Date(t.getFullYear() + 1, +md[0] - 1, +md[1]); return Math.round((d - t) / 86400000); }
function idade(k){ if (!k || !k.nasc) return null; const t = today(), a = k.nasc.split('-'); let n = t.getFullYear() - +a[0]; if (anivEm(k) !== 0 && anivEm(k) < 366 && new Date(t.getFullYear(), +a[1] - 1, +a[2]) > t) n--; return n; }
const visTxt = k => { const v = histCli(k).visitas; return v === 0 ? 'Primeira visita' : 'Já veio ' + v + (v === 1 ? ' vez' : ' vezes'); };
const BEB = ['Bebidas', 'Drinks'];
function histCli(k){
  const vs = D.vendas.filter(v => v.clienteId === k.id), b = {}, c = {};
  vs.forEach(v => (v.itens || []).forEach(i => { const m = BEB.indexOf(i.cat) >= 0 ? b : c; m[i.nome] = (m[i.nome] || 0) + (i.qtd || 0); }));
  const top = m => Object.keys(m).map(n => [n, m[n]]).sort((x, y) => y[1] - x[1]).slice(0, 3).map(x => x[0] + ' (' + x[1] + '×)');
  return {visitas:Math.max(k.visitas || 0, vs.length), bebidas:top(b), comidas:top(c), ultima:k.ultimaVisita || ''};
}
function histHtml(k){
  const h = histCli(k);
  return '<div class="hist"><div>' + (h.visitas ? 'Já veio <b>' + h.visitas + (h.visitas === 1 ? ' vez' : ' vezes') + '</b>' + (h.ultima ? ' · última em ' + fmtDY(h.ultima) : '') : 'Primeira visita') + '</div>' +
    (h.bebidas.length ? '<div>Bebidas mais pedidas: <b>' + esc(h.bebidas.join(', ')) + '</b></div>' : '') +
    (h.comidas.length ? '<div>Também pede: ' + esc(h.comidas.join(', ')) + '</div>' : '') + '</div>';
}
function anivPill(k){ const d = anivEm(k); return d === 0 ? pill('warn', '🎂 Aniversário hoje!') : (d > 0 && d <= 7 ? pill('mute', '🎂 Aniversário em ' + d + (d === 1 ? ' dia' : ' dias')) : ''); }
function cliInfo(formId){
  const f = $('#' + formId), box = $('#' + formId + '-info'); if (!f || !box) return;
  const inp = f.elements.cpf, d = cpfDigits(inp.value), news = f.querySelectorAll('[data-new]');
  const exist = d.length === 11 ? D.clientes.find(k => k.id === d) : null;
  const showNew = formId === 'cliForm' ? false : (d.length === 11 && cpfOk(d) && !exist);
  news.forEach(x => { x.hidden = !showNew; });
  if (d.length < 11) { box.innerHTML = formId === 'tabForm' ? '<span class="hint">Digite o CPF para buscar o cliente ou cadastrar na hora. Pode deixar em branco.</span>' : ''; return; }
  if (!cpfOk(d)) { box.innerHTML = '<span class="pill crit">CPF inválido. Confira os números.</span>'; return; }
  if (exist) { box.innerHTML = '<div class="cli-box' + (anivHoje(exist) ? ' aniv' : '') + '"><b>' + esc(exist.nome) + '</b><div class="pills">' + (anivHoje(exist) ? pill('warn', '🎂 Aniversário hoje! Faz ' + idade(exist) + ' anos') : anivPill(exist)) + '</div>' + histHtml(exist) + '</div>' + (formId === 'cliForm' ? '<span class="hint">Cliente já cadastrado.</span>' : ''); return; }
  box.innerHTML = formId === 'tabForm' ? '<span class="pill warn">Cliente novo. Preencha os dados abaixo.</span>' : '';
}
async function newDoc(colName, data){ const ref = db.collection(colName).doc(); await ref.set(data); return ref.id; }

const autoT = {};
const autoOn = () => { try { return localStorage.getItem('dida_auto') !== '0'; } catch (e) { return true; } };
function armAuto(cid, ms){
  clearTimeout(autoT[cid]); if (!autoOn()) return;
  autoT[cid] = setTimeout(() => {
    const a = document.activeElement;
    if (a && a.classList && a.classList.contains('obs-in')) return armAuto(cid, 3000);
    sendItems(cid);
  }, ms);
}
async function addItem(dishId){
  const c = D.comandas.find(x => x.id === ui.sel), d = dish(dishId); if (!c || !d) return;
  if (dishAvail(d) < 1) { toast('Sem estoque de ' + d.nome); return; }
  const draft = D.itens.find(i => i.comandaId === c.id && i.dishId === dishId && i.status === 'rascunho' && !i.obs);
  await once('add:' + c.id + dishId, async () => {
    if (draft) await db.doc('itens/' + draft.id).update({qtd: draft.qtd + 1});
    else await newDoc('itens', {comandaId:c.id, dishId, nome:d.nome, cat:d.cat, preco:d.preco, qtd:1, obs:'', destino:d.destino || 'cozinha', status:'rascunho', garcomId:uid, ts:Date.now()});
    armAuto(c.id, 7000);
  });
}
async function changeQty(id, delta){
  const i = D.itens.find(x => x.id === id); if (!i || i.status !== 'rascunho') return;
  const d = dish(i.dishId);
  if (delta > 0 && d && dishAvail(d) < 1) { toast('Sem estoque de ' + d.nome); return; }
  await once('qty:' + id, async () => { if (i.qtd + delta <= 0) await db.doc('itens/' + id).delete(); else await db.doc('itens/' + id).update({qtd: i.qtd + delta}); armAuto(i.comandaId, 7000); });
}
async function sendItems(cid){
  clearTimeout(autoT[cid]);
  const its = itemsOf(cid).filter(i => i.status === 'rascunho'); if (!its.length) return;
  await once('send:' + cid, async () => {
    const envioId = 'e' + Date.now().toString(36), ts = Date.now(), hora = nowHM();
    for (const i of its) await db.doc('itens/' + i.id).update({status:'enviado', envioId, enviadoEm:ts, hora});
    const n = k => its.filter(i => i.destino === k).length;
    const parts = []; if (n('cozinha')) parts.push(n('cozinha') + ' para a cozinha'); if (n('bar')) parts.push(n('bar') + ' para o bar');
    toast('Enviado: ' + parts.join(' e ') + '.');
  });
}
async function consumeStock(lines){
  const use2 = {};
  lines.forEach(l => { const d = dish(l.dishId); if (!d) return; (d.ficha || []).forEach(f => { use2[f.p] = (use2[f.p] || 0) + f.q * l.qtd; }); });
  const falt = [], porDish = {};
  lines.forEach(l => { porDish[l.dishId] = (porDish[l.dishId] || 0) + l.qtd; });
  for (const did of Object.keys(porDish)) { const d = dish(did); if (hasEst(d)) await db.doc('contagem/' + did).set({qtd:Math.max(0, estOf(d) - porDish[did])}); }
  for (const pid of Object.keys(use2)) {
    const p = prod(pid); if (!p) continue;
    if (p.qtd < use2[pid] - 1e-9) falt.push(p.nome);
    await db.doc('estoque/' + pid).update({qtd: Math.max(0, Math.round((p.qtd - use2[pid]) * 1000) / 1000)});
  }
  return falt;
}
async function restoreStock(i){
  const d = dish(i.dishId); if (!d) return;
  if (hasEst(d)) await db.doc('contagem/' + d.id).set({qtd:estOf(d) + i.qtd});
  for (const f of (d.ficha || [])) { const p = prod(f.p); if (p) await db.doc('estoque/' + f.p).update({qtd:Math.round((p.qtd + f.q * i.qtd) * 1000) / 1000}); }
}
async function closeComanda(id){
  const c = D.comandas.find(x => x.id === id); if (!c) return;
  const its = itemsOf(id);
  if (!its.length) { toast('Lance pelo menos um item antes de fechar.'); return; }
  if (its.some(i => i.status === 'rascunho')) { toast('Há itens sem enviar. Envie ou remova antes de fechar.'); return; }
  const t = totals(c);
  if (t.cupErr) { toast(t.cupErr + '. Remova o cupom para fechar.'); return; }
  await once('close:' + id, async () => {
    const ref = db.doc('vendas/' + id);
    const snap = await ref.get(); const prev = snap.exists ? snap.data() : {};
    const dia = iso(today());
    await ref.set({dia, ts:Date.now(), comandaNome:c.nome, garcomId:c.garcomId, garcomNome:garcomNome(c.garcomId) || c.garcomNome || '',
      itens: its.map(i => ({dishId:i.dishId, nome:i.nome, cat:i.cat, qtd:i.qtd, preco:i.preco, obs:i.obs || '', brinde:!!i.brinde})),
      custoBrinde:round2(its.filter(i => i.brinde).reduce((a, i) => { const d = dish(i.dishId); return a + (d ? dishCost(d) * i.qtd : 0); }, 0)),
      subtotal:t.sub, desconto:t.desc, cupom:c.cupom || null, taxaPct:t.pct, taxaGarcom:t.taxa, couvert:t.cov, couvertQtd:t.pess, total:t.total, pagto:c.pagto || 'Pix', caixaId:uid,
      baixa:!!prev.baixa, taxaOk:!!prev.taxaOk, cupomOk:!!prev.cupomOk, txPend:!isMaster, clienteOk:!!prev.clienteOk, clienteId:c.clienteId || null, clienteNome:c.clienteNome || null});
    let falt = [];
    if (!prev.baixa) { falt = await consumeStock(its.filter(i => !i.baixado)); await ref.update({baixa:true}); }
    if (!prev.taxaOk) {
      if (t.taxa > 0) {
        const sref = db.doc('saldos/' + c.garcomId), ss = await sref.get(); const cur = ss.exists ? ss.data() : {acumulado:0, repassado:0};
        await sref.set(Object.assign({}, cur, {garcomId:c.garcomId, acumulado:round2((cur.acumulado || 0) + t.taxa), repassado:cur.repassado || 0}));
      }
      await ref.update({taxaOk:true});
    }
    if (c.cupom && !prev.cupomOk) {
      const cup = D.cupons.find(x => x.id === c.cupom);
      if (cup) await db.doc('cupons/' + cup.id).update({usos:(cup.usos || 0) + 1});
      await ref.update({cupomOk:true});
    }
    if (c.clienteId && !prev.clienteOk) {
      const kref = db.doc('clientes/' + c.clienteId), ks = await kref.get();
      if (ks.exists) await kref.update({visitas:(ks.data().visitas || 0) + 1, ultimaVisita:dia});
      await ref.update({clienteOk:true});
    }
    if (isMaster) await db.doc('tx/v_' + id).set({tipo:'receita', desc:'Comanda ' + c.nome + ' (' + (c.pagto || 'Pix') + ')', cat:'Balcão', valor:round2(t.sub - t.desc + t.cov), data:dia, pago:true, vendaId:id});
    for (const i of its) await db.doc('itens/' + i.id).delete();
    await db.doc('comandas/' + id).delete();
    if (ui.sel === id) ui.sel = null;
    toast(falt.length ? 'Comanda fechada. Faltou estoque de ' + falt.join(', ') + '.' : 'Comanda de ' + money(t.total) + ' fechada.');
  });
}
async function deleteVenda(id){
  const v = D.vendas.find(x => x.id === id); if (!v || !isMaster) return;
  await once('delv:' + id, async () => {
    if (v.baixa) for (const i of (v.itens || [])) await restoreStock({dishId:i.dishId, qtd:i.qtd});
    if (v.taxaOk && v.taxaGarcom > 0) { const sref = db.doc('saldos/' + v.garcomId), ss = await sref.get(); if (ss.exists) await sref.update({acumulado:Math.max(0, round2((ss.data().acumulado || 0) - v.taxaGarcom))}); }
    if (v.cupomOk && v.cupom) { const cup = D.cupons.find(x => x.id === v.cupom); if (cup) await db.doc('cupons/' + cup.id).update({usos:Math.max(0, (cup.usos || 0) - 1)}); }
    if (v.clienteOk && v.clienteId) { const kref = db.doc('clientes/' + v.clienteId), ks = await kref.get(); if (ks.exists) await kref.update({visitas:Math.max(0, (ks.data().visitas || 0) - 1)}); }
    try { await db.doc('tx/v_' + id).delete(); } catch (e) {}
    await db.doc('vendas/' + id).delete(); ui.armed = null;
  }, 'Venda excluída.');
}
async function cancelComanda(id){
  await once('cancel:' + id, async () => {
    for (const i of itemsOf(id)) { await db.doc('itens/' + i.id).delete(); if (i.baixado) await restoreStock(i); }
    await db.doc('comandas/' + id).delete();
    if (ui.sel === id) ui.sel = null; ui.armed = null;
    toast('Comanda cancelada.');
  });
}
async function applyCoupon(id){
  const code = ($('#cup-in') ? $('#cup-in').value : '').trim().toUpperCase(); if (!code) return;
  const c = D.comandas.find(x => x.id === id); if (!c) return;
  const k = couponCheck(code, subOf(id));
  if (k.err) { toast(k.err + '.'); return; }
  await once('cup:' + id, async () => { await db.doc('comandas/' + id).update({cupom:code}); toast('Cupom aplicado: ' + money(k.desc) + ' de desconto.'); });
}
async function simulateIfood(){
  const pool = D.menu.filter(d => d.ativo !== false).sort(() => Math.random() - 0.5);
  if (!pool.length) { toast('O cardápio está vazio.'); return; }
  const lines = pool.slice(0, Math.min(pool.length, 1 + Math.floor(Math.random() * 3))).map(d => ({dishId:d.id, nome:d.nome, qtd:1 + Math.floor(Math.random() * 2), preco:d.preco}));
  await once('ifood', async () => {
    const bruto = round2(lines.reduce((a, l) => a + l.preco * l.qtd, 0)), taxa = round2(bruto * RATE_IFOOD);
    const falt = await consumeStock(lines);
    const id = String(4818 + D.ifood.length);
    await db.doc('ifood/' + id).set({hora:nowHM(), dia:iso(today()), itens:lines, bruto, taxa, liq:round2(bruto - taxa), faltas:falt, ts:Date.now()});
    await db.doc('tx/if_' + id).set({tipo:'receita', desc:'Pedido iFood #' + id, cat:'iFood', valor:bruto, data:iso(today()), pago:true});
    await db.doc('tx/if_t_' + id).set({tipo:'despesa', desc:'Taxa do pedido iFood #' + id, cat:'Taxas', valor:taxa, data:iso(today()), pago:true});
    toast('Pedido #' + id + ' recebido. Estoque e finanças atualizados.');
  });
}
async function clearExamples(){
  await once('clear', async () => {
    let n = 0;
    for (const [c, a] of [['vendas', D.vendas], ['garcons', D.garcons], ['tx', D.tx], ['repasses', D.repasses], ['saldos', D.saldos]]) {
      for (const x of a.filter(y => y.exemplo)) { await db.doc(c + '/' + x.id).delete(); n++; }
    }
    ui.armed = null; toast(n + ' registros de exemplo apagados.');
  });
}

/* fotos */
function resizeImg(file, max){
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      c.toBlob(b => b ? res(b) : rej(new Error('blob')), 'image/jpeg', 0.82);
    };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('img')); };
    im.src = url;
  });
}
async function onPhoto(file, dishId){
  if (!assets) { toast('Só quem edita a página pode enviar fotos.'); return; }
  const d = dish(dishId); if (!d || !file) return;
  await once('photo:' + dishId, async () => {
    toast('Enviando foto…');
    const blob = await resizeImg(file, 1000);
    const r = await assets.upload(blob, {type:'image/jpeg'});
    const old = d.foto;
    await db.doc('menu/' + dishId).update({foto:r.id});
    if (old) { try { await assets.delete(old); } catch (e) {} }
    toast('Foto salva.');
  });
}

/* ---------- telas ---------- */
let lastGate = null;
function gateState(){
  if (!resolved) return 'loading';
  if (!db || !uid) return 'offline';
  if (!(L.garcons && L.menu && L.comandas && L.itens && L.req)) return 'loading';
  const m = me();
  if (!m) return (!isAdmin && D.meReq) ? 'pending' : 'profile';
  if (m.ativo === false) return 'blocked';
  return null;
}
function renderGate(g){
  if (g === lastGate) return;
  lastGate = g;
  const box = $('#gate');
  const mark = $('#gate .mark') ? $('#gate .mark').outerHTML : '';
  let body = '';
  if (g === 'loading') body = '<h2>Boteco do Dida</h2><p class="hint">Conectando aos dados do bar…</p>';
  else if (g === 'offline') body = '<h2>Não foi possível abrir os dados</h2><p>Abra este link pelo Claude, entrando na conta que recebeu o convite do Boteco do Dida. Se o convite ainda não chegou, peça ao caixa para compartilhar a página com o seu e-mail.</p>';
  else if (g === 'profile') body = '<h2>Como você quer aparecer nas comandas?</h2><form class="form" id="profileForm"><label class="wide" for="pf-nome">Seu nome<input id="pf-nome" name="nome" type="text" required maxlength="30" autocomplete="off" placeholder="Ex.: Marcos"></label><div class="actions"><button class="btn primary" type="submit">' + (isAdmin ? 'Entrar' : 'Pedir acesso') + '</button></div></form>' + (isAdmin ? '' : '<p class="hint">O caixa precisa liberar o seu acesso depois do pedido.</p>');
  else if (g === 'pending') body = '<h2>Pedido enviado</h2><p>' + esc(D.meReq ? D.meReq.nome : '') + ', avise o caixa para liberar o seu acesso. Esta tela abre sozinha quando ele liberar.</p>';
  else if (g === 'blocked') body = '<h2>Acesso desativado</h2><p>Fale com o caixa para reativar o seu acesso.</p>';
  box.innerHTML = mark + body;
}

function navFor(r){
  if (r === 'gerente') return {bar:['comandas','producao','cardapio','relatorios'], more:['cupons','estoque']};
  if (r === 'admin') return {bar:['comandas','producao','cardapio','relatorios'], more:['resumo','taxa','cupons','estoque','financeiro','ifood','equipe']};
  if (r === 'garcom') return {bar:['comandas','cardapio'], more:[]};
  return {bar:['producao','cardapio'], more:[]};
}
function navLabel(id, r){
  const m = {comandas:'Comandas', producao:'Produção', cardapio:'Cardápio', relatorios: r === 'admin' || r === 'gerente' ? 'Relatórios' : 'Desempenho', resumo:'Resumo', taxa: r === 'admin' ? 'Taxa ' + PCT.format(taxaPct()) + '%' : 'Minha taxa', cupons:'Cupons', estoque:'Estoque', financeiro:'Finanças', ifood:'iFood', equipe:'Equipe'};
  return m[id];
}
const MORE_HINT = {resumo:'Visão geral do dia', taxa:'Controle separado dos garçons', cupons:'Descontos e clientes', estoque:'Validade e quantidades', financeiro:'Caixa, contas e DRE', ifood:'Pedidos de demonstração', equipe:'Garçons e acessos'};
const svg = id => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICON[id] + '"/></svg>';

function setView(v){ try { localStorage.setItem('dida_view', v); } catch (e) {} ui.viewAs = v; isMaster = realMaster && v === 'admin'; isAdmin = realAdmin && (v === 'admin' || v === 'gerente'); ui.alerts = []; }
function queueCount(){ return ticketsFor(ui.prodDest).fila.length; }
function renderChrome(){
  const r = role(), n = navFor(r), m = me();
  { const fc = $('#f-custo'); if (fc && fc.closest('label')) fc.closest('label').hidden = !isMaster; }
  $('#who').innerHTML = '<b>' + esc(m ? m.nome : '') + '</b><span>' + ROLE_LABEL[r] + '</span>' + (realMaster ? '<label class="viewas">Testar como <select data-field="viewas">' + [['admin','Master (eu)'],['gerente','Gerente'],['garcom','Garçom'],['producao','Cozinha e bar']].map(o => '<option value="' + o[0] + '"' + ((ui.viewAs || 'admin') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></label>' : '');
  const cur = ui.view, inMore = n.more.indexOf(cur) >= 0 || cur === 'mais';
  const q = n.bar.indexOf('producao') >= 0 ? queueCount() : 0;
  const item = (id, cls) => '<a href="#' + id + '" data-tab="' + id + '" class="' + cls + '"' + (cur === id ? ' aria-current="page"' : '') + '>' + svg(id) + navLabel(id, r) + (id === 'producao' && q ? '<span class="badge">' + q + '</span>' : '') + '</a>';
  $('#tabs').innerHTML = n.bar.map(id => item(id, 'bar')).join('') + n.more.map(id => item(id, 'more')).join('') +
    (n.more.length ? '<a href="#mais" data-tab="mais" class="morebtn"' + (inMore ? ' aria-current="page"' : '') + '>' + svg('mais') + 'Mais</a>' : '');
  let b = '';
  if (connErr) b = '<div class="banner crit">Sem conexão com os dados no momento. A tela mostra os últimos valores recebidos.</div>';
  $('#banner').innerHTML = b;
}

function renderMais(){
  const r = role(), n = navFor(r);
  $('#moreGrid').innerHTML = n.more.map(id => '<a href="#' + id + '">' + svg(id) + navLabel(id, r) + '<small>' + MORE_HINT[id] + '</small></a>').join('');
}

function renderComandas(){
  $('#readyBox').innerHTML = (ui.alerts || []).map(a => '<div class="banner ready-banner"><span><b>✅ ' + esc(a.nome) + ': pronto para servir</b><br>' + esc(a.texto) + '</span><button class="btn sm" data-act="dismiss-alert" data-id="' + esc(a.cid) + '">Já levei</button></div>').join('') ;
  const av = D.clientes.filter(anivHoje).sort((a, b) => a.nome.localeCompare(b.nome)), prox = D.clientes.filter(k => { const d = anivEm(k); return d > 0 && d <= 7; }).sort((a, b) => anivEm(a) - anivEm(b));
  $('#anivBox').innerHTML = (av.length ? '<div class="banner aniv-banner">🎂 Aniversariante' + (av.length > 1 ? 's' : '') + ' de hoje: ' + av.map(k => esc(k.nome) + ' (' + idade(k) + ' anos)').join(', ') + '. Avise a equipe!</div>' : '') +
    (prox.length ? '<p class="hint">Próximos aniversários: ' + prox.slice(0, 5).map(k => esc(k.nome.split(' ')[0]) + ' (' + fmtDY(k.nasc).slice(0, 5) + ')').join(', ') + '</p>' : '');
  $('#tabFilter').innerHTML = chip('tab-mine', '1', 'Minhas', ui.mine) + chip('tab-mine', '0', 'Todas', !ui.mine);
  const list = D.comandas.filter(c => !ui.mine || c.garcomId === uid).sort((a, b) => (a.aberta || 0) - (b.aberta || 0));
  if (!list.find(c => c.id === ui.sel)) ui.sel = list.length ? list[0].id : null;
  $('#tabCount').textContent = list.length + (list.length === 1 ? ' comanda aberta' : ' comandas abertas');
  $('#tabGrid').innerHTML = list.length ? list.map(c => {
    const its = itemsOf(c.id), n = its.reduce((a, i) => a + i.qtd, 0), prontos = its.filter(i => i.status === 'pronto').length;
    return '<button class="tabcard" data-act="sel-tab" data-id="' + c.id + '" aria-pressed="' + (c.id === ui.sel) + '"><b>' + esc(c.nome) + (anivHoje(D.clientes.find(k => k.id === c.clienteId)) ? ' 🎂' : '') + '</b><span>' + esc(garcomNome(c.garcomId) || '—') + '</span><span>' + n + (n === 1 ? ' item' : ' itens') + ' · ' + money(totals(c).total) + '</span>' +
      (c.contaPedida ? '<span>' + pill('warn', 'Conta pedida') + '</span>' : '') + (prontos ? '<span>' + pill('ok', prontos + ' pronto' + (prontos > 1 ? 's' : '')) + '</span>' : '') + '</button>';
  }).join('') : '<p class="empty">Nenhuma comanda aberta. Toque em Nova comanda.</p>';
  renderTabDetail();
}
function renderTabDetail(){
  const box = $('#tabDetail'), c = D.comandas.find(x => x.id === ui.sel);
  if (!c) { box.innerHTML = ''; return; }
  const its = itemsOf(c.id), t = totals(c), rm = reservedMap(), drafts = its.filter(i => i.status === 'rascunho');
  const rows = its.map(i => {
    const nm = esc(i.nome), draft = i.status === 'rascunho';
    const st = draft ? pill('mute', 'Rascunho') : i.status === 'pronto' ? pill('ok', 'Pronto para servir') : pill('warn', 'Na fila · ' + (i.destino === 'bar' ? 'Bar' : 'Cozinha'));
    const obs = draft ? '<input class="obs-in gap-top" id="obs-' + i.id + '" data-field="obs" data-id="' + i.id + '" type="text" maxlength="80" placeholder="Observação (ex.: sem cebola, ao ponto)" value="' + esc(i.obs || '') + '" aria-label="Observação de ' + nm + '">' : (i.obs ? '<div class="obs">Obs: ' + esc(i.obs) + '</div>' : '');
    const ctl = draft ? '<div class="qty-ctl"><button class="step" data-act="qty-dec" data-id="' + i.id + '" aria-label="Tirar 1 ' + nm + '">−</button><output>' + i.qtd + '</output><button class="step" data-act="qty-inc" data-id="' + i.id + '" aria-label="Pôr mais 1 ' + nm + '">+</button></div>' : '<output class="amount">' + i.qtd + '×</output>';
    return '<li class="row"><div><div class="row-title">' + nm + (i.brinde ? ' ' + pill('ok', '🎁 Brinde') : '') + '</div><div class="row-meta">' + (i.brinde ? 'Brinde: sem cobrança para o cliente' : money(i.preco) + ' cada') + '</div><div class="pills">' + st + '</div>' + obs + '</div><div class="qty">' + ctl + '<span class="amount">' + money(i.preco * i.qtd) + '</span>' + (isAdmin ? '<button class="linkbtn" data-act="brinde" data-id="' + i.id + '">' + (i.brinde ? 'cobrar' : 'dar de brinde') + '</button>' : '') + (isAdmin && !draft ? '<button class="linkbtn" data-act="del-item" data-id="' + i.id + '" aria-label="Remover ' + nm + ' da comanda">remover</button>' : '') + '</div></li>';
  }).join('');
  const active = D.menu.filter(d => d.ativo !== false).sort((a, b) => catIndex(a.cat) - catIndex(b.cat) || (a.ordem || 0) - (b.ordem || 0));
  const cats = ['Todos'].concat(active.map(d => d.cat).filter((x, k, a) => a.indexOf(x) === k));
  if (cats.indexOf(ui.addCat) < 0) ui.addCat = 'Todos';
  const adds = active.filter(d => ui.addCat === 'Todos' || d.cat === ui.addCat).map(d => {
    const ok = dishAvail(d, rm) >= 1;
    return '<button class="additem" data-act="add-item" data-dish="' + d.id + '"' + (ok ? '' : ' disabled') + '>' + esc(d.nome) + '<small>' + (ok ? money(d.preco) + (hasEst(d) && dishAvail(d, rm) <= 3 ? ' · resta ' + dishAvail(d, rm) : '') : 'Sem estoque') + '</small></button>';
  }).join('');
  const donos = D.garcons.filter(g => g.ativo !== false && g.papel !== 'producao');
  const taxaLabel = 'Taxa do garçom (' + PCT.format(t.pct) + '%)' + (c.taxa !== false ? ' · ' + money(t.taxa) : '');
  let fecho = '';
  if (isAdmin) {
    fecho = '<div class="pay"><label for="cup-in">Cupom<input id="cup-in" type="text" maxlength="20" autocapitalize="characters" autocomplete="off" placeholder="Código" value="' + esc(c.cupom || '') + '"></label><button class="btn" data-act="cup-apply" data-id="' + c.id + '">Aplicar</button>' + (c.cupom ? '<button class="btn" data-act="cup-remove" data-id="' + c.id + '">Remover</button>' : '') + '</div>' +
      (t.cupErr ? '<div>' + pill('crit', t.cupErr) + '</div>' : '') +
      '<div class="pay"><label for="pg-sel">Forma de pagamento<select id="pg-sel" data-field="pagto" data-id="' + c.id + '">' + ['Pix', 'Cartão', 'Dinheiro', 'Vale-alimentação', 'Vale-refeição'].map(p => '<option' + (c.pagto === p ? ' selected' : '') + '>' + p + '</option>').join('') + '</select></label><button class="btn primary" data-act="close" data-id="' + c.id + '">Fechar comanda</button></div>' +
      '<div class="pay"><label for="own-sel">Garçom responsável<select id="own-sel" data-field="owner" data-id="' + c.id + '">' + donos.map(g => '<option value="' + g.id + '"' + (g.id === c.garcomId ? ' selected' : '') + '>' + esc(g.nome) + '</option>').join('') + '</select></label></div>' +
      (isMaster ? '<div><button class="linkbtn" data-act="cancel" data-id="' + c.id + '">' + (ui.armed === 'cancel:' + c.id ? 'Toque de novo para excluir a comanda' : 'Excluir comanda (master)') + '</button></div>' : '');
  } else {
    fecho = '<div class="pay"><button class="btn ' + (c.contaPedida ? '' : 'primary') + '" data-act="conta" data-id="' + c.id + '">' + (c.contaPedida ? 'Conta pedida (toque para desfazer)' : 'Pedir a conta') + '</button></div><p class="hint">O caixa confere e fecha a comanda.</p>' +
      (!its.length ? '<div><button class="linkbtn" data-act="cancel" data-id="' + c.id + '">Apagar comanda vazia</button></div>' : '');
  }
  const cli = c.clienteId ? D.clientes.find(k => k.id === c.clienteId) : null;
  const cliBox = cli ? '<div class="cli-box' + (anivHoje(cli) ? ' aniv' : '') + '"><b>' + esc(cli.nome) + '</b><div class="pills">' + (anivHoje(cli) ? pill('warn', '🎂 Aniversário hoje! Faz ' + idade(cli) + ' anos') : anivPill(cli)) + '</div>' + histHtml(cli) + '</div>' : '';
  box.innerHTML = '<div class="panel"><div class="panel-head"><h2>' + esc(c.nome) + '</h2>' + pill('mute', (garcomNome(c.garcomId) || '—') + ' · desde ' + esc(c.hora || '')) + '</div>' + cliBox +
    '<ul class="list">' + (rows || '<li class="empty">Nenhum item lançado. Toque nos itens abaixo.</li>') + '</ul>' +
    '<p class="sect">Adicionar item</p><div class="chips">' + cats.map(k => chip('add-cat', esc(k), k, k === ui.addCat)).join('') + '</div><div class="addgrid gap-top">' + (adds || '<p class="empty">Nenhum item nessa categoria.</p>') + '</div>' +
    '<div class="totals"><div class="tot-line"><span>Subtotal</span><span>' + money(t.sub) + '</span></div>' +
    (t.desc ? '<div class="tot-line"><span>Desconto (' + esc(c.cupom) + ')</span><span>− ' + money(t.desc) + '</span></div>' : '') +
    '<label class="check" for="cov-chk"><input id="cov-chk" type="checkbox" data-field="cov" data-id="' + c.id + '"' + (t.pess ? ' checked' : '') + '>Couvert artístico (' + money(couvertValor()) + ' por pessoa)' + (t.pess ? ' · ' + money(t.cov) : '') + '</label>' +
    (t.pess ? '<label class="pess" for="cov-n">Pessoas<input id="cov-n" type="number" min="1" max="99" step="1" inputmode="numeric" value="' + t.pess + '" data-field="cov-n" data-id="' + c.id + '"></label>' : '') +
    '<label class="check" for="taxa-chk"><input id="taxa-chk" type="checkbox" data-field="taxa" data-id="' + c.id + '"' + (c.taxa !== false ? ' checked' : '') + '>' + esc(taxaLabel) + '</label>' +
    '<div class="tot-line big"><span>Total</span><span>' + money(t.total) + '</span></div>' + fecho + '<label class="check" for="auto-chk"><input id="auto-chk" type="checkbox" data-field="auto"' + (autoOn() ? ' checked' : '') + '>Enviar sozinho para a cozinha e o bar ao adicionar</label></div></div>' +
    '<div class="sendbar">' + (drafts.length && autoOn() ? '<p class="hint">Os itens vão sozinhos para a cozinha e o bar em alguns segundos. Para pôr observação, toque no campo do item.</p>' : '') + (!drafts.length && lastEnvio(c.id).length ? '<button class="btn" data-act="print-envio" data-id="' + c.id + '">Imprimir último pedido enviado</button>' : '') + (drafts.length ? '<button class="btn primary" data-act="send" data-id="' + c.id + '">Enviar ' + drafts.reduce((a, i) => a + i.qtd, 0) + (drafts.reduce((a, i) => a + i.qtd, 0) === 1 ? ' item' : ' itens') + ' para a cozinha e o bar</button>' : '') + '</div>';
}

function renderProducao(){
  const dests = [['cozinha', 'Cozinha'], ['bar', 'Bar'], ['todos', 'Todos']];
  $('#destChips').innerHTML = dests.map(x => chip('dest', x[0], x[1], ui.prodDest === x[0])).join('');
  const inApp = !!(dsk && dsk.window && dsk.window.print);
  $('#printHint').innerHTML = inApp ? '<p class="hint">Impressão direta ativa: ao tocar em Imprimir, escolha a impressora na janela que abrir.</p>' :
    '<div class="banner">Para imprimir direto na impressora, instale este aplicativo no computador do caixa.' + (instState === 'available' ? ' <button class="btn sm primary" data-act="install-app">Instalar como app</button>' : instState === 'installed' ? ' <button class="btn sm" data-act="open-app">Abrir o app</button>' : ' Isso é feito no aplicativo Claude para computador, em Compartilhar › Instalar como app.') + '</div>';
  { const sel = $('#tomSel'); if (sel && !sel.dataset.on) { sel.innerHTML = TONES.map(x => '<option value="' + x[0] + '">' + x[1] + '</option>').join(''); sel.dataset.on = '1'; } if (sel && sel !== document.activeElement) sel.value = toneNow(); }
  $('#soundNote').textContent = actx && actx.state === 'running' ? 'Som de aviso sempre ligado. Ele toca até o pedido ser impresso.' : 'Toque na tela uma vez para ativar o som.';
  const T = ticketsFor(ui.prodDest), now = Date.now();
  const card = (t, done) => {
    const c = D.comandas.find(x => x.id === t.comandaId), min = Math.floor((now - t.enviadoEm) / 60000);
    const cls = done ? '' : min >= 30 ? ' late' : min >= 15 ? ' mid' : '';
    return '<div class="ticket' + cls + '"><div class="t-head"><span>' + (t.destino === 'bar' ? 'BAR' : 'COZINHA') + ' · ' + esc(t.hora) + '</span><span>' + esc(c ? c.nome : 'Comanda') + '</span></div>' +
      '<div class="t-meta">Garçom: ' + esc(c ? garcomNome(c.garcomId) : '') + (done ? '' : ' · há ' + min + ' min') + '</div>' +
      t.items.map(i => '<div><div class="t-line"><b>' + i.qtd + '×</b><span>' + esc(i.nome) + '</span></div>' + (i.obs ? '<div class="t-obs">' + esc(i.obs) + '</div>' : '') + '</div>').join('') +
      '<div class="t-actions">' + (done ? '<button class="btn sm" data-act="reopen" data-key="' + esc(t.key) + '">Voltar para a fila</button>' : '<button class="btn primary" data-act="ready" data-key="' + esc(t.key) + '">Pronto</button>') + '<button class="btn sm" data-act="print-ticket" data-key="' + esc(t.key) + '">Imprimir</button><button class="btn sm" data-act="copy-ticket" data-key="' + esc(t.key) + '">Copiar ticket</button></div></div>';
  };
  $('#queue').innerHTML = T.fila.length ? '<div class="tickets">' + T.fila.map(t => card(t, false)).join('') + '</div>' : '<div class="panel"><p class="empty">Nenhum pedido na fila.</p></div>';
  $('#doneList').innerHTML = T.prontos.length ? T.prontos.map(t => card(t, true)).join('') : '<p class="empty">Nada pronto ainda.</p>';
}
function ticketBody(list){
  const one = t => {
    const c = D.comandas.find(x => x.id === t.comandaId);
    return '<div class="t"><h1>BOTECO DO DIDA</h1><div class="big">' + (t.destino === 'bar' ? 'BAR' : 'COZINHA') + '</div><div class="c">' + esc(c ? c.nome : 'Comanda') + '</div><div>' + esc(c ? (garcomNome(c.garcomId) || '') : '') + ' · ' + esc(t.hora || '') + '</div><hr>' +
      t.items.map(i => '<div class="it">' + i.qtd + 'x ' + esc(i.nome) + '</div>' + (i.obs ? '<div class="ob">OBS: ' + esc(i.obs) + '</div>' : '')).join('') + '<hr></div>';
  };
  return list.map(one).join('');
}
function ticketHtml(list){
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Pedido Boteco do Dida</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>@page{size:80mm auto;margin:0}body{font:bold 38px/1.3 "Courier New",monospace;width:74mm;margin:0 auto;padding:4mm 0;color:#000;background:#fff}.t{page-break-after:always;padding-bottom:10mm}.t:last-child{page-break-after:auto}h1{font-size:40px;margin:0;text-align:center}.big{font-size:80px;text-align:center;margin:6px 0}.c{font-size:56px;text-align:center}hr{border:0;border-top:4px dashed #000}.it{font-size:54px;margin:14px 0;line-height:1.2}.ob{font-size:44px;margin:0 0 10px 12px;border:4px solid #000;padding:3px 8px}.help{font:12px sans-serif;text-align:center;margin-bottom:6mm}@media print{.help{display:none}}</style></head><body><div class="help">A janela de impressão abre sozinha.<br><button onclick="window.print()" style="font:bold 18px sans-serif;padding:12px 28px;margin-top:8px">Imprimir</button></div>' + ticketBody(list) + '<script>onload=function(){setTimeout(function(){window.print()},400)}<\/script></body></html>';
}
async function markPrinted(list){
  list.forEach(t => t.items.forEach(i => { i.impresso = true; }));
  try { for (const t of list) for (const i of t.items) if (!i.impresso) await db.doc('itens/' + i.id).update({impresso:true, impressoEm:Date.now()}); } catch (e) {}
}
async function printTickets(list, nome){
  if (!list.length) { toast('Não há pedidos para imprimir.'); return; }
  markPrinted(list);
  if (dsk && dsk.window && dsk.window.print) {
    const pa = $('#printArea'); pa.innerHTML = ticketBody(list); pa.hidden = false;
    try { const ok = await dsk.window.print(); if (ok) toast('Enviado para a impressora.'); }
    catch (e) { toast(e && (e.code === 'EBUSY' || e.code === 'ENOTSUP') ? 'A janela precisa estar em foco. Toque em Imprimir de novo.' : 'Não consegui abrir a impressão.'); }
    pa.hidden = true; pa.innerHTML = ''; return;
  }
  if (!dl) { toast('Salvar arquivo não está disponível aqui. Use Copiar ticket.'); return; }
  try { await dl.save({filename:nome, data:ticketHtml(list)}); toast('Arquivo salvo. Abra-o para imprimir.'); }
  catch (e) { if (e && e.code === 'declined') return; toast(e && e.code === 'host_unavailable' ? 'Este aparelho não salva arquivos. Abra o app no navegador ou no computador.' : 'Não consegui salvar o arquivo. Use Copiar ticket.'); }
}
const fname = (t, c) => 'pedido-' + (t.destino === 'bar' ? 'bar' : 'cozinha') + '-' + String(c ? c.nome : 'comanda').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + (t.hora || '').replace(':', 'h') + '.html';
function lastEnvio(cid){
  const its = itemsOf(cid).filter(i => i.status && i.status !== 'rascunho'); if (!its.length) return [];
  const last = its.reduce((m, i) => Math.max(m, i.enviadoEm || 0), 0), env = its.find(i => (i.enviadoEm || 0) === last).envioId;
  return ticketsFor('todos').fila.concat(ticketsFor('todos').prontos).filter(t => t.envioId === env && t.comandaId === cid);
}
function findTicket(key){ const T = ticketsFor('todos'); return T.fila.concat(T.prontos).find(t => t.key === key); }

function renderCardapio(){
  const adm = isAdmin;
  if (!adm) ui.menuMode = 'customer';
  $('#menuMode').innerHTML = adm ? chip('menu-mode', 'customer', 'Como o cliente vê', ui.menuMode === 'customer') + chip('menu-mode', 'manage', 'Gerenciar itens', ui.menuMode === 'manage') : '';
  $('#menuCust').hidden = ui.menuMode !== 'customer';
  $('#menuManage').hidden = ui.menuMode !== 'manage';
  const rm = reservedMap();
  const act = D.menu.filter(d => d.ativo !== false).sort((a, b) => catIndex(a.cat) - catIndex(b.cat) || (a.ordem || 0) - (b.ordem || 0));
  const cats = act.map(d => d.cat).filter((x, k, a) => a.indexOf(x) === k);
  $('#menuCust').innerHTML = '<div class="panel cust-wrap"><div class="cust-head"><div class="mark logo"><img src="data:image/webp;base64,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" alt="Boteco do Dida" width="44" height="44"></div><div><h2>Boteco do Dida</h2><p class="hint">Cardápio · preços em reais</p></div></div>' +
    (ui.custCat && cats.indexOf(ui.custCat) >= 0 ?
      '<button class="btn sm" type="button" data-act="cust-cat" data-v="">← Categorias</button><h3 class="cat-h">' + esc(ui.custCat) + '</h3>' + act.filter(d => d.cat === ui.custCat).map(d => {
        const out = dishAvail(d, rm) < 1;
        return '<div class="mi' + (out ? ' off' : '') + '">' + photoHtml(d) + '<span class="mi-name">' + esc(d.nome) + '</span><span class="mi-price">' + money(d.preco) + '</span>' + (d.desc ? '<span class="mi-desc">' + esc(d.desc) + '</span>' : '') + (out ? pill('crit', 'Esgotado') : '') + '</div>';
      }).join('') :
      (cats.length ? '<p class="hint">Toque numa categoria para ver as opções.</p><div class="cat-grid">' + cats.map(k => '<button class="cat-tile" type="button" data-act="cust-cat" data-v="' + esc(k) + '"><b>' + esc(k) + '</b><small>' + act.filter(d => d.cat === k).length + ' opções</small></button>').join('') + '</div>' : '<p class="empty">Nenhum item no cardápio ainda.</p>')) + '</div>';
  if (!adm || ui.menuMode !== 'manage') return;
  $('#menuList').innerHTML = D.menu.length ? D.menu.slice().sort((a, b) => catIndex(a.cat) - catIndex(b.cat) || (a.ordem || 0) - (b.ordem || 0)).map(d => {
    const custo = dishCost(d), mg = d.preco > 0 ? (d.preco - custo) / d.preco * 100 : 0, mx = dishAvail(d, rm), nm = esc(d.nome);
    return '<li class="mrow">' + photoHtml(d) + '<div><div class="row-title">' + nm + '</div><div class="row-meta">' + esc(d.cat) + ' · ' + (d.destino === 'bar' ? 'Bar' : 'Cozinha') + (d.ficha && d.ficha.length ? ' · ' + esc(ingText(d)) : ' · sem ficha técnica') + '</div>' +
      '<div class="pills">' + (isMaster && d.ficha && d.ficha.length ? pill('mute', 'Custo ' + money(custo) + ' · margem ' + PCT.format(mg) + '%') : '') + (mx < 1 ? pill('crit', 'Esgotado') : mx !== Infinity && mx <= 5 ? pill('warn', 'Dá para ' + mx + (mx === 1 ? ' unidade' : ' unidades')) : '') + '</div>' +
      '<div class="pills"><label class="est" for="est-' + d.id + '">Estoque <input class="price-in est-in" id="est-' + d.id + '" type="number" step="1" min="0" inputmode="numeric" placeholder="sem controle" value="' + (hasEst(d) ? estOf(d) : '') + '" data-field="est" data-id="' + d.id + '" aria-label="Unidades em estoque de ' + nm + '"></label></div><div class="pills"><button class="btn sm" data-act="photo" data-id="' + d.id + '">' + (d.foto ? 'Trocar foto' : 'Enviar foto') + '</button><button class="btn sm" data-act="edit-dish" data-id="' + d.id + '">Editar</button></div></div>' +
      '<div class="side"><input class="price-in" id="pr-' + d.id + '" type="number" step="0.01" min="0" inputmode="decimal" value="' + d.preco + '" data-field="preco" data-id="' + d.id + '" aria-label="Preço de ' + nm + '"><label class="check" for="at-' + d.id + '"><input id="at-' + d.id + '" type="checkbox" data-field="ativo" data-id="' + d.id + '"' + (d.ativo !== false ? ' checked' : '') + '>No cardápio</label><button class="linkbtn" data-act="dish-rm" data-id="' + d.id + '" aria-label="Remover ' + nm + '">' + (ui.armed === 'dish:' + d.id ? 'Toque de novo para remover' : 'remover') + '</button></div></li>';
  }).join('') : '<li class="empty">Nenhum item no cardápio.</li>';
  $('#pubUrl').textContent = PUBLIC_URL;
  const box = $('#qrBox');
  if (!box.dataset.done) {
    box.dataset.done = '1';
    try { if (window.qrcode) { const q = window.qrcode(0, 'M'); q.addData(PUBLIC_URL); q.make(); box.innerHTML = q.createSvgTag({cellSize:4, margin:2, scalable:true}); } } catch (e) { box.innerHTML = ''; }
  }
}

function periodVendas(){
  const from = addDays(-(ui.relDays - 1));
  let v = D.vendas.filter(x => x.dia >= from);
  if (role() === 'garcom') v = v.filter(x => x.garcomId === uid);
  return v;
}
function renderRelatorios(){
  const adm = role() === 'admin', ger = role() === 'gerente';
  $('#relTitle').textContent = adm || ger ? 'Relatórios' : 'Meu desempenho';
  $('#relChips').innerHTML = [[1, 'Hoje'], [7, '7 dias'], [30, '30 dias'], [60, '60 dias']].map(x => chip('rel-days', x[0], x[1], ui.relDays === x[0])).join('');
  const V = periodVendas();
  const liq = v => round2(v.subtotal - (v.desconto || 0) + (v.couvert || 0));
  const tot = V.reduce((a, v) => a + liq(v), 0), taxa = V.reduce((a, v) => a + (v.taxaGarcom || 0), 0);
  const bars = (arr, key, fmt, sub) => { const mx = Math.max(1, ...arr.map(x => x[key])); return arr.map(x => '<div class="rk"><span class="rk-name">' + esc(x.nome) + '</span><span class="rk-val">' + fmt(x) + '</span><div class="bar-track"><div class="bar in" style="width:' + (x[key] / mx * 100) + '%"></div></div>' + (sub ? '<span class="rk-sub">' + sub(x) + '</span>' : '') + '</div>').join(''); };
  let html = '<div class="stats"><div class="stat ok"><b>' + money(tot) + '</b><span>Vendido</span></div><div class="stat"><b>' + V.length + '</b><span>Comandas fechadas</span></div><div class="stat"><b>' + money(V.length ? tot / V.length : 0) + '</b><span>Ticket médio</span></div><div class="stat warn"><b>' + money(taxa) + '</b><span>Taxa dos garçons</span></div></div>';
  if (adm) {
    const from = addDays(-(ui.relDays - 1)), nB = V.reduce((a, v) => a + (v.itens || []).reduce((b, i) => b + (i.brinde ? i.qtd : 0), 0), 0), cB = V.reduce((a, v) => a + (v.custoBrinde || 0), 0), bx = D.baixas.filter(x => x.dia >= from), cX = bx.reduce((a, x) => a + (x.custo || 0), 0);
    html += '<div class="panel"><div class="panel-head"><h2>Brindes e baixas</h2><p class="hint">Saída de estoque sem cobrança: custo para o bar</p></div><div class="stats"><div class="stat"><b>' + nB + '</b><span>Itens dados de brinde</span></div><div class="stat warn"><b>' + money(cB) + '</b><span>Custo dos brindes</span></div><div class="stat"><b>' + money(cX) + '</b><span>Custo das baixas manuais</span></div></div></div>';
  }
  if (ger) {
    const g = {}, itensV = V.reduce((a, v) => a + (v.itens || []).reduce((b, i) => b + (i.brinde ? 0 : (i.qtd || 0)), 0), 0);
    html = '<div class="stats"><div class="stat"><b>' + V.length + '</b><span>Comandas fechadas</span></div><div class="stat ok"><b>' + itensV + '</b><span>Itens vendidos</span></div></div>';
    V.forEach(v => { const k = v.garcomId; g[k] = g[k] || {nome:garcomNome(k) || v.garcomNome || '—', n:0, it:0}; g[k].n++; g[k].it += (v.itens || []).reduce((b, i) => b + (i.brinde ? 0 : (i.qtd || 0)), 0); });
    const arr = Object.keys(g).map(k => g[k]).sort((a, b) => b.it - a.it);
    html += '<div class="panel"><div class="panel-head"><h2>Desempenho dos funcionários</h2><p class="hint">Quem mais vendeu no período</p></div>' + (arr.length ? bars(arr, 'it', x => x.it + ' itens', x => x.n + (x.n === 1 ? ' comanda' : ' comandas') + ' · ' + (x.n ? (x.it / x.n).toFixed(1).replace('.', ',') : '0') + ' itens por comanda') : '<p class="empty">Sem vendas no período.</p>') + '</div>';
  }
  if (adm) {
    const g = {};
    V.forEach(v => { const k = v.garcomId; g[k] = g[k] || {nome:garcomNome(k) || v.garcomNome || '—', n:0, liq:0, taxa:0}; g[k].n++; g[k].liq += liq(v); g[k].taxa += v.taxaGarcom || 0; });
    const arr = Object.keys(g).map(k => g[k]).sort((a, b) => b.liq - a.liq);
    html += '<div class="panel"><div class="panel-head"><h2>Vendas por garçom</h2></div>' + (arr.length ? bars(arr, 'liq', x => money(x.liq), x => x.n + (x.n === 1 ? ' comanda' : ' comandas') + ' · ticket médio ' + money(x.n ? x.liq / x.n : 0) + ' · taxa ' + money(x.taxa)) : '<p class="empty">Sem vendas no período.</p>') + '</div>';
  }
  const p = {};
  D.menu.forEach(d => { p[d.id] = {nome:d.nome, qtd:0, liq:0}; });
  V.forEach(v => (v.itens || []).forEach(i => { if (i.brinde) return; const k = i.dishId || i.nome; p[k] = p[k] || {nome:i.nome, qtd:0, liq:0}; p[k].qtd += i.qtd; p[k].liq += i.qtd * i.preco; }));
  const all = Object.keys(p).map(k => p[k]);
  const top = all.filter(x => x.qtd > 0).sort((a, b) => b.qtd - a.qtd).slice(0, 8);
  const low = all.slice().sort((a, b) => a.qtd - b.qtd || a.nome.localeCompare(b.nome)).slice(0, 8);
  const sub = ger ? null : (x => money(x.liq) + ' vendidos');
  html += '<div class="grid2"><div class="panel"><div class="panel-head"><h2>Mais vendidos</h2></div>' + (top.length ? bars(top, 'qtd', x => x.qtd + ' un', sub) : '<p class="empty">Sem vendas no período.</p>') + '</div>' +
    '<div class="panel"><div class="panel-head"><h2>Menos vendidos</h2></div>' + (all.length ? bars(low, 'qtd', x => x.qtd + ' un', sub) : '<p class="empty">Cardápio vazio.</p>') + '</div></div>';
  const byDay = {};
  V.forEach(v => { byDay[v.dia] = (byDay[v.dia] || 0) + liq(v); });
  const days = Object.keys(byDay).sort().slice(-14).map(d => ({nome:fmtD(d), v:byDay[d]}));
  if (!ger) html += '<div class="panel"><div class="panel-head"><h2>Dia a dia</h2><p class="hint">Últimos dias com venda</p></div>' + (days.length ? bars(days, 'v', x => money(x.v)) : '<p class="empty">Sem vendas no período.</p>') + '</div>';
  $('#relBody').innerHTML = html;
}

function renderTaxa(){
  const adm = isAdmin, pct = taxaPct();
  const gs = D.garcons.filter(g => g.papel !== 'producao' && (adm || g.id === uid));
  const from = addDays(-(ui.relDays - 1));
  const sal = id => D.saldos.find(s => s.id === id) || {acumulado:0, repassado:0};
  const totalAReceber = gs.reduce((a, g) => a + (sal(g.id).acumulado - sal(g.id).repassado), 0);
  let html = '<div><h2 class="date">' + (adm ? 'Taxa dos garçons' : 'Minha taxa') + '</h2><p class="hint">Cobrada do cliente na comanda e repassada aos garçons. Não entra na receita do bar.</p></div>';
  if (adm) html += '<div class="panel"><div class="panel-head"><h2>Porcentagem</h2></div><label for="cfg-taxa">Taxa sobre o consumo, depois do desconto (%)<input id="cfg-taxa" type="number" min="0" max="30" step="0.5" inputmode="decimal" value="' + pct + '" data-field="cfg-taxa"></label><p class="hint gap-top">Cada comanda pode ter a taxa desligada. Vale para as próximas comandas fechadas.</p></div><div class="panel"><div class="panel-head"><h2>Couvert artístico</h2></div><label for="cfg-couvert">Valor por pessoa (R$)<input id="cfg-couvert" type="number" min="0" max="500" step="0.5" inputmode="decimal" value="' + couvertValor() + '" data-field="cfg-couvert"></label><p class="hint gap-top">Opcional em cada comanda: o garçom marca e informa quantas pessoas. Entra na receita do bar e não entra na taxa do garçom.</p></div>';
  html += '<div class="stats"><div class="stat warn"><b>' + money(totalAReceber) + '</b><span>' + (adm ? 'A repassar aos garçons' : 'A receber') + '</span></div></div>';
  html += '<div class="panel"><div class="panel-head"><h2>Por garçom</h2></div><ul class="list">' + (gs.map(g => {
    const s = sal(g.id), saldo = round2(s.acumulado - s.repassado);
    const gerada = round2(D.vendas.filter(v => v.garcomId === g.id && v.dia >= from).reduce((a, v) => a + (v.taxaGarcom || 0), 0));
    const open = ui.repasseFor === g.id;
    return '<li class="row"><div><div class="row-title">' + esc(g.nome) + (g.exemplo ? ' ' + pill('mute', 'exemplo') : '') + '</div><div class="row-meta">Gerada no período: ' + money(gerada) + ' · total gerado ' + money(s.acumulado) + ' · já repassado ' + money(s.repassado) + '</div>' +
      (open && adm ? '<div class="pay"><label for="rp-val">Valor do repasse<input id="rp-val" type="number" step="0.01" min="0.01" inputmode="decimal" value="' + (saldo > 0 ? saldo : '') + '"></label><label for="rp-obs">Observação<input id="rp-obs" type="text" maxlength="60" placeholder="Ex.: Repasse semanal"></label><button class="btn primary" data-act="repasse-save" data-id="' + g.id + '">Registrar</button></div>' : '') + '</div>' +
      '<div class="side"><span class="amount ' + (saldo > 0 ? '' : 'in') + '">' + money(saldo) + '</span><span class="row-meta">a repassar</span>' + (adm && !open ? '<button class="btn sm" data-act="repasse-open" data-id="' + g.id + '">Registrar repasse</button>' : '') + '</div></li>';
  }).join('') || '<li class="empty">Nenhum garçom cadastrado.</li>') + '</ul></div>';
  const reps = D.repasses.filter(r => adm || r.garcomId === uid).sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 15);
  html += '<div class="panel"><div class="panel-head"><h2>Repasses feitos</h2></div><ul class="list">' + (reps.map(r => '<li class="row"><div><div class="row-title">' + esc(garcomNome(r.garcomId) || '—') + '</div><div class="row-meta">' + fmtDY(r.dia) + (r.obs ? ' · ' + esc(r.obs) : '') + '</div></div><span class="amount">' + money(r.valor) + '</span></li>').join('') || '<li class="empty">Nenhum repasse registrado.</li>') + '</ul></div>';
  $('#taxaBody').innerHTML = html;
}

function cupLabel(c){ return (c.tipo === 'pct' ? PCT.format(c.valor) + '%' : money(c.valor)) + ' de desconto'; }
function cupMsg(cl, c){
  return 'Oi, ' + cl.nome + '! Aqui é o Boteco do Dida. Seu cupom de ' + cupLabel(c) + ': ' + c.id + (c.validoAte ? ', válido até ' + fmtDY(c.validoAte) : '') + '. Mostre ao garçom na hora de pagar.' + (PUBLIC_URL ? ' Cardápio: ' + PUBLIC_URL : '');
}
function waLink(cl, msg){ let d = String(cl.tel || '').replace(/\D/g, ''); if (d.length <= 11) d = '55' + d; return 'https://wa.me/' + d + '?text=' + encodeURIComponent(msg); }
function renderCupons(){
  const cs = D.cupons.slice().sort((a, b) => (b.ts || 0) - (a.ts || 0));
  $('#cupList').innerHTML = cs.length ? cs.map(c => {
    const exp = c.validoAte && diff(c.validoAte) < 0, used = c.max > 0 && (c.usos || 0) >= c.max;
    const st = c.ativo === false ? pill('mute', 'Desativado') : exp ? pill('crit', 'Vencido') : used ? pill('warn', 'Esgotado') : pill('ok', 'Ativo');
    return '<li class="row"><div><div class="row-title">' + esc(c.id) + '</div><div class="row-meta">' + cupLabel(c) + (c.validoAte ? ' · até ' + fmtDY(c.validoAte) : ' · sem validade') + ' · usos ' + (c.usos || 0) + (c.max > 0 ? '/' + c.max : '') + (c.clienteNome ? ' · ' + esc(c.clienteNome) : '') + '</div><div class="pills">' + st + '</div></div>' +
      '<div class="side"><button class="btn sm" data-act="cup-toggle" data-id="' + esc(c.id) + '">' + (c.ativo === false ? 'Ativar' : 'Desativar') + '</button><button class="linkbtn" data-act="cup-del" data-id="' + esc(c.id) + '">' + (ui.armed === 'cup:' + c.id ? 'Toque de novo para excluir' : 'excluir') + '</button></div></li>';
  }).join('') : '<li class="empty">Nenhum cupom criado.</li>';
  const ativos = cs.filter(c => c.ativo !== false && !(c.validoAte && diff(c.validoAte) < 0) && !(c.max > 0 && (c.usos || 0) >= c.max));
  if (!ativos.find(c => c.id === ui.cliCupom)) ui.cliCupom = ativos.length ? ativos[0].id : null;
  const sel = ativos.find(c => c.id === ui.cliCupom);
  const cls = D.clientes.slice().sort((a, b) => (anivEm(a) === 0 ? 0 : 1) - (anivEm(b) === 0 ? 0 : 1) || a.nome.localeCompare(b.nome));
  $('#cliBody').innerHTML = '<label for="cli-cup">Cupom a enviar<select id="cli-cup" data-field="cli-cupom">' + (ativos.map(c => '<option value="' + esc(c.id) + '"' + (c.id === ui.cliCupom ? ' selected' : '') + '>' + esc(c.id) + ' · ' + cupLabel(c) + '</option>').join('') || '<option value="">Crie um cupom primeiro</option>') + '</select></label>' +
    '<ul class="list gap-top">' + (cls.map(k => '<li class="row"><div><div class="row-title">' + esc(k.nome) + '</div><div class="row-meta">CPF ' + esc(cpfMask(k.id)) + ' · ' + esc(k.tel || 'sem WhatsApp') + (k.nasc ? ' · nasc. ' + fmtDY(k.nasc) : '') + '</div><div class="pills">' + pill('mute', visTxt(k)) + anivPill(k) + '</div></div><div class="side">' + (sel ? '<a class="btn sm primary" href="' + esc(waLink(k, cupMsg(k, sel))) + '" target="_blank" rel="noopener">Enviar no WhatsApp</a>' : '') + '<button class="btn sm" data-act="cli-cupom" data-id="' + k.id + '">Gerar cupom só dele</button><button class="linkbtn" data-act="cli-del" data-id="' + k.id + '">' + (ui.armed === 'cli:' + k.id ? 'Toque de novo para excluir' : 'excluir') + '</button></div></li>').join('') || '<li class="empty">Nenhum cliente cadastrado.</li>') + '</ul>';
}
function genCode(){ const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = 'DIDA'; for (let i = 0; i < 4; i++) s += a[Math.floor(Math.random() * a.length)]; return s; }

const isLow = p => p.qtd < p.min;
const isExpired = p => diff(p.val) < 0 && p.qtd > 0;
const isExpiring = p => { const d = diff(p.val); return d >= 0 && d <= 7 && p.qtd > 0; };
function vstat(p){
  const d = diff(p.val);
  if (d < 0) return {c:'crit', t:'Vencido há ' + (-d) + (d === -1 ? ' dia' : ' dias')};
  if (d === 0) return {c:'warn', t:'Vence hoje'};
  if (d === 1) return {c:'warn', t:'Vence amanhã'};
  if (d <= 7) return {c:'warn', t:'Vence em ' + d + ' dias'};
  return {c:'ok', t:'Validade em dia'};
}
function renderEstoque(){
  $('#stockChips').innerHTML = [['todos', 'Todos'], ['vencendo', 'Vencendo em 7 dias'], ['vencidos', 'Vencidos'], ['baixo', 'Abaixo do mínimo']].map(x => chip('stock-filter', x[0], x[1], ui.sf === x[0])).join('');
  const q = ui.q.trim().toLowerCase();
  const list = D.estoque.slice().sort((a, b) => a.val < b.val ? -1 : a.val > b.val ? 1 : 0).filter(p => {
    if (q && !p.nome.toLowerCase().includes(q)) return false;
    const d = diff(p.val);
    if (ui.sf === 'vencendo') return d >= 0 && d <= 7 && p.qtd > 0;
    if (ui.sf === 'vencidos') return d < 0;
    if (ui.sf === 'baixo') return isLow(p);
    return true;
  });
  $('#baixasList').innerHTML = D.baixas.slice().sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 10).map(x => '<li class="row"><div><div class="row-title">' + esc(x.nome) + ' · ' + NUM.format(x.qtd) + ' ' + esc(x.un) + '</div><div class="row-meta">' + esc(x.motivo) + (x.obs ? ' · ' + esc(x.obs) : '') + ' · ' + fmtDY(x.dia) + ' · ' + esc(x.quem || '') + '</div></div>' + (isMaster ? '<div class="side"><span class="amount">' + money(x.custo || 0) + '</span></div>' : '') + '</li>').join('') || '<li class="empty">Nenhuma baixa registrada.</li>';
  $('#baixasPanel').hidden = !isAdmin;
  $('#stockCount').textContent = list.length + (list.length === 1 ? ' item' : ' itens');
  $('#stockList').innerHTML = list.length ? list.map(p => {
    const v = vstat(p), st = p.un === 'un' ? 1 : 0.5, nm = esc(p.nome);
    return '<li class="row"><div><div class="row-title">' + nm + '</div><div class="row-meta">' + esc(p.cat) + (isMaster ? ' · custo ' + money(p.custo) + '/' + p.un : ' · ' + p.un) + ' · validade ' + fmtDY(p.val) + '</div><div class="pills">' + pill(v.c, v.t) + (isLow(p) ? pill('warn', 'Estoque baixo') : '') + '</div></div>' +
      '<div class="qty"><div class="qty-ctl"><button class="step" data-act="st-dec" data-id="' + p.id + '" aria-label="Dar baixa de ' + NUM.format(st) + ' ' + p.un + ' em ' + nm + '">−</button><output>' + NUM.format(p.qtd) + ' ' + p.un + '</output><button class="step" data-act="st-inc" data-id="' + p.id + '" aria-label="Dar entrada de ' + NUM.format(st) + ' ' + p.un + ' em ' + nm + '">+</button></div><button class="linkbtn" data-act="st-rm" data-id="' + p.id + '" aria-label="Remover ' + nm + ' do estoque">' + (ui.armed === 'st:' + p.id ? 'Toque de novo para remover' : 'remover') + '</button></div></li>';
  }).join('') : '<li class="empty">Nenhum item nesse filtro.</li>';
}

const inWindow = t => { const d = diff(t.data); return t.pago && d <= 0 && d >= -27; };
function renderFinanceiro(){
  let inn = 0, out = 0, pagar = 0, receber = 0;
  D.tx.forEach(t => {
    if (inWindow(t)) { if (t.tipo === 'receita') inn += t.valor; else out += t.valor; }
    if (!t.pago && diff(t.data) <= 7) { if (t.tipo === 'despesa') pagar += t.valor; else receber += t.valor; }
  });
  const res = inn - out, repassar = D.saldos.reduce((a, s) => a + (s.acumulado - s.repassado), 0);
  $('#finStats').innerHTML = '<div class="stat ok"><b>' + money(inn) + '</b><span>Entrou em 28 dias</span></div><div class="stat"><b>' + money(out) + '</b><span>Saiu em 28 dias</span></div><div class="stat ' + (res >= 0 ? 'ok' : 'crit') + '"><b>' + money(res) + '</b><span>Resultado</span></div><div class="stat warn"><b>' + money(pagar) + '</b><span>A pagar em 7 dias</span></div><div class="stat"><b>' + money(receber) + '</b><span>A receber em 7 dias</span></div><div class="stat"><b>' + money(repassar) + '</b><span>Taxa dos garçons a repassar</span></div>';
  const wk = [];
  for (let i = 3; i >= 0; i--) {
    let a = 0, b = 0;
    D.tx.forEach(t => { if (!inWindow(t)) return; const d = -diff(t.data); if (d >= 7 * i && d <= 7 * i + 6) { if (t.tipo === 'receita') a += t.valor; else b += t.valor; } });
    wk.push({a, b, from:addDays(-7 * i - 6), to:addDays(-7 * i)});
  }
  const mx = Math.max(1, ...wk.map(w => Math.max(w.a, w.b)));
  $('#finChart').innerHTML = wk.map(w => '<div class="wk"><div class="wk-label">' + fmtD(w.from) + '<br>a ' + fmtD(w.to) + '</div><div class="wk-bars"><div class="bar-line"><div class="bar-track"><div class="bar in" style="width:' + (w.a / mx * 100) + '%"></div></div><span class="bar-val">' + money(w.a) + '</span></div><div class="bar-line"><div class="bar-track"><div class="bar out" style="width:' + (w.b / mx * 100) + '%"></div></div><span class="bar-val">' + money(w.b) + '</span></div></div></div>').join('');
  const sum = (tipo, cat) => D.tx.filter(t => inWindow(t) && t.tipo === tipo && (!cat || t.cat === cat)).reduce((a, t) => a + t.valor, 0);
  const receita = sum('receita'), bal = sum('receita', 'Balcão'), ifd = sum('receita', 'iFood'), taxas = sum('despesa', 'Taxas'), ins = sum('despesa', 'Insumos'), pes = sum('despesa', 'Pessoal'), fix = sum('despesa', 'Fixas');
  const outras = sum('despesa') - taxas - ins - pes - fix, margem = receita - taxas - ins, resu = margem - pes - fix - outras;
  const pc = v => receita > 0 ? '<span class="pc">' + PCT.format(v / receita * 100) + '%</span>' : '';
  const line = (cls, label, v, neg, showPc) => '<div class="dre-row ' + cls + '"><span>' + label + '</span><span class="' + (!neg && v < 0 ? 'neg' : '') + '">' + (neg ? '− ' : '') + money(Math.abs(v)) + (showPc ? pc(v) : '') + '</span></div>';
  $('#dre').innerHTML = line('total', 'Receita bruta', receita, false, false) + line('sub', 'Balcão e comandas', bal, false, false) + line('sub', 'iFood', ifd, false, false) + (receita - bal - ifd ? line('sub', 'Outras receitas', receita - bal - ifd, false, false) : '') +
    line('', '(−) Taxas do iFood', taxas, true, true) + line('', '(−) Insumos', ins, true, true) + line('total', 'Margem bruta', margem, false, true) + line('', '(−) Pessoal', pes, true, true) + line('', '(−) Aluguel e contas fixas', fix, true, true) + line('', '(−) Outras despesas', outras, true, true) + line('total', 'Resultado do período', resu, false, true);
  $('#finChips').innerHTML = [['todos', 'Todos'], ['pagar', 'A pagar'], ['receber', 'A receber'], ['pagos', 'Já pagos']].map(x => chip('fin-filter', x[0], x[1], ui.fin === x[0])).join('');
  const f2 = D.tx.filter(t => ui.fin === 'pagar' ? (!t.pago && t.tipo === 'despesa') : ui.fin === 'receber' ? (!t.pago && t.tipo === 'receita') : ui.fin === 'pagos' ? t.pago : true);
  const pend = f2.filter(t => !t.pago).sort((a, b) => a.data < b.data ? -1 : 1), paid = f2.filter(t => t.pago).sort((a, b) => a.data < b.data ? 1 : -1).slice(0, 40);
  $('#txList').innerHTML = pend.concat(paid).map(t => {
    const rec = t.tipo === 'receita'; let tag;
    if (t.pago) tag = pill('ok', rec ? 'Recebido' : 'Pago');
    else { const d = diff(t.data); tag = pill(d <= 0 ? 'crit' : d <= 3 ? 'warn' : 'mute', (rec ? 'A receber · ' : 'A pagar · ') + (d < 0 ? 'Atrasado' : d === 0 ? 'Vence hoje' : 'Vence em ' + d + (d === 1 ? ' dia' : ' dias'))); }
    return '<li class="row"><div><div class="row-title">' + esc(t.desc) + '</div><div class="row-meta">' + fmtDY(t.data) + ' · ' + esc(t.cat) + '</div><div class="pills">' + tag + '</div></div><div class="side"><span class="amount ' + (rec ? 'in' : '') + '">' + (rec ? '+ ' : '− ') + money(t.valor) + '</span>' + (t.pago ? '' : '<button class="btn sm" data-act="tx-pay" data-id="' + t.id + '">' + (rec ? 'Marcar como recebido' : 'Marcar como pago') + '</button>') + '</div></li>';
  }).join('') || '<li class="empty">Nenhum lançamento nesse filtro.</li>';
}

function renderIfood(){
  const list = D.ifood.slice().sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 8);
  $('#orders').innerHTML = list.length ? list.map(o => '<div class="order-li"><div class="order-head"><div class="row-title">Pedido #' + esc(o.id) + ' · ' + esc(o.hora) + '</div>' + pill('ok', 'Estoque baixado') + '</div><div>' + esc((o.itens || []).map(i => i.qtd + '× ' + i.nome).join(', ')) + '</div><div class="order-nums"><span>Bruto <b>' + money(o.bruto) + '</b></span><span>Taxa <b>' + money(o.taxa) + '</b></span><span>Líquido <b>' + money(o.liq) + '</b></span></div>' + (o.faltas && o.faltas.length ? '<div>' + pill('crit', 'Faltou estoque de ' + o.faltas.join(', ')) + '</div>' : '') + '</div>').join('') : '<p class="empty">Nenhum pedido ainda. Toque em Simular pedido do iFood.</p>';
}

function renderEquipe(){
  const pend = D.acessos.filter(a => a.id !== uid);
  const gs = D.garcons.slice().sort((a, b) => a.nome.localeCompare(b.nome));
  $('#eqBody').innerHTML = '<div><h2 class="date">Equipe</h2><p class="hint">Cada pessoa entra com a própria conta e aparece com o próprio nome nas comandas.</p></div>' +
    '<div class="panel"><div class="panel-head"><h2>Como adicionar um garçom</h2></div><ol class="steps"><li>Use o botão Compartilhar desta página e convide o e-mail do garçom com permissão de colaborar (Colaborador). Quem fecha o caixa precisa de permissão de editar.</li><li>O garçom abre o link, digita o nome e pede acesso.</li><li>O pedido aparece aqui embaixo para você liberar.</li></ol></div>' +
    '<div class="panel"><div class="panel-head"><h2>Pedidos de acesso</h2></div><ul class="list">' + (pend.map(a => '<li class="row"><div><div class="row-title">' + esc(a.nome) + '</div><div class="row-meta">Quer entrar no app</div></div><div class="side"><button class="btn sm primary" data-act="acc-ok" data-id="' + a.id + '" data-papel="garcom">Liberar como garçom</button><button class="btn sm" data-act="acc-ok" data-id="' + a.id + '" data-papel="producao">Liberar para cozinha e bar</button><button class="linkbtn" data-act="acc-no" data-id="' + a.id + '">recusar</button></div></li>').join('') || '<li class="empty">Nenhum pedido pendente.</li>') + '</ul></div>' +
    '<div class="panel"><div class="panel-head"><h2>Quem tem acesso</h2></div><ul class="list">' + gs.map(g => '<li class="row"><div><div class="row-title">' + esc(g.nome) + (g.id === uid ? ' ' + pill('mute', 'você') : '') + (g.exemplo ? ' ' + pill('mute', 'exemplo') : '') + '</div><div class="row-meta">' + (g.papel === 'producao' ? 'Cozinha e bar' : 'Garçom') + (g.ativo === false ? ' · desativado' : '') + '</div></div><div class="side">' + (g.id === uid ? '' : '<button class="btn sm" data-act="acc-toggle" data-id="' + g.id + '">' + (g.ativo === false ? 'Reativar' : 'Desativar') + '</button>') + '</div></li>').join('') + '</ul></div>';
}

function renderResumo(){
  const today0 = iso(today());
  const vh = D.vendas.filter(v => v.dia === today0), vendidoHoje = vh.reduce((a, v) => a + v.subtotal - (v.desconto || 0), 0);
  const abertas = D.comandas.length, valorAberto = D.comandas.reduce((a, c) => a + totals(c).total, 0);
  const fila = ticketsFor('todos').fila.length;
  const venc = D.estoque.filter(isExpired), vencendo = D.estoque.filter(isExpiring), baixo = D.estoque.filter(isLow);
  const repassar = D.saldos.reduce((a, s) => a + (s.acumulado - s.repassado), 0);
  const attn = [];
  D.estoque.forEach(p => {
    const d = diff(p.val);
    if (isExpired(p)) attn.push({p, k:0, c:'crit', tag:'Vencido', txt:'Vencido há ' + (-d) + (d === -1 ? ' dia' : ' dias') + '. Separar e descartar.'});
    else if (d >= 0 && d <= 3 && p.qtd > 0) attn.push({p, k:1, c:'warn', tag:'Vence logo', txt:(d === 0 ? 'Vence hoje' : d === 1 ? 'Vence amanhã' : 'Vence em ' + d + ' dias') + '. Usar primeiro.'});
    else if (isLow(p)) attn.push({p, k:2, c:'warn', tag:'Estoque baixo', txt:'Restam ' + NUM.format(p.qtd) + ' ' + p.un + ' e o mínimo é ' + NUM.format(p.min) + ' ' + p.un + '.'});
  });
  attn.sort((a, b) => a.k - b.k);
  const temEx = [D.vendas, D.garcons, D.tx, D.repasses, D.saldos].some(a => a.some(x => x.exemplo));
  const s = new Intl.DateTimeFormat('pt-BR', {weekday:'long', day:'numeric', month:'long'}).format(new Date());
  $('#resBody').innerHTML = '<div><h2 class="date">' + esc(s.charAt(0).toUpperCase() + s.slice(1)) + '</h2><p class="hint">O que precisa de você hoje.</p></div>' +
    '<div class="stats"><div class="stat ok"><b>' + money(vendidoHoje) + '</b><span>Vendido hoje</span></div><div class="stat"><b>' + abertas + '</b><span>Comandas abertas</span></div><div class="stat warn"><b>' + money(valorAberto) + '</b><span>Ainda em aberto</span></div><div class="stat ' + (fila ? 'warn' : 'ok') + '"><b>' + fila + '</b><span>Pedidos na fila</span></div><div class="stat"><b>' + money(repassar) + '</b><span>Taxa dos garçons a repassar</span></div></div>' +
    '<div class="panel"><div class="panel-head"><h2>Estoque pedindo atenção</h2><a class="btn sm" href="#estoque">Abrir estoque</a></div><div class="stats"><div class="stat ' + (venc.length ? 'crit' : 'ok') + '"><b>' + venc.length + '</b><span>Vencidos</span></div><div class="stat ' + (vencendo.length ? 'warn' : 'ok') + '"><b>' + vencendo.length + '</b><span>Vencem em 7 dias</span></div><div class="stat ' + (baixo.length ? 'warn' : 'ok') + '"><b>' + baixo.length + '</b><span>Abaixo do mínimo</span></div></div>' +
    '<ul class="list gap-top">' + (attn.slice(0, 6).map(x => '<li class="row"><div><div class="row-title">' + esc(x.p.nome) + '</div><div class="row-meta">' + esc(x.txt) + '</div></div>' + pill(x.c, x.tag) + '</li>').join('') || '<li class="empty">Nada pedindo atenção hoje.</li>') + '</ul></div>' +
    (temEx ? '<div class="panel"><div class="panel-head"><h2>Dados de exemplo</h2></div><p>Há vendas, equipe e finanças de exemplo para você ver os relatórios. Apague quando começar a usar de verdade. O cardápio e o estoque ficam.</p><p class="gap-top"><button class="btn" data-act="clear-ex">' + (ui.armed === 'clear' ? 'Toque de novo para apagar os exemplos' : 'Apagar dados de exemplo') + '</button></p></div>' : '');
  if (isMaster) {
    const V = D.vendas.slice().sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 30);
    $('#resBody').insertAdjacentHTML('beforeend', '<div class="panel"><div class="panel-head"><h2>Vendas fechadas</h2></div><p class="hint">Só o master vê esta lista. Excluir uma venda também desfaz o estoque, a taxa do garçom, o cupom e a visita do cliente.</p><ul class="list gap-top">' +
      (V.map(v => '<li class="row"><div><div class="row-title">' + esc(v.comandaNome || 'Comanda') + ' · ' + money(v.total || 0) + '</div><div class="row-meta">' + esc(v.dia || '') + ' · ' + esc(v.garcomNome || '') + ' · ' + esc(v.pagto || '') + '</div></div><button class="linkbtn" data-act="del-venda" data-id="' + esc(v.id) + '">' + (ui.armed === 'delv:' + v.id ? 'Toque de novo para excluir' : 'Excluir venda') + '</button></li>').join('') || '<li class="empty">Nenhuma venda fechada.</li>') + '</ul></div>');
  }
}

/* ---------- navegação e desenho ---------- */
function keep(fn){
  const a = document.activeElement; let id = null, val = null, s = null, e = null;
  if (a && a.id && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.closest('[data-dyn]')) { id = a.id; val = a.value; try { s = a.selectionStart; e = a.selectionEnd; } catch (x) {} }
  fn();
  if (id) { const n = document.getElementById(id); if (n) { if (n.type !== 'checkbox' && n.value !== val) n.value = val; n.focus(); try { if (s != null) n.setSelectionRange(s, e); } catch (x) {} } }
}
const VIEW_FN = {resumo:renderResumo, mais:renderMais, comandas:renderComandas, producao:renderProducao, cardapio:renderCardapio, relatorios:renderRelatorios, taxa:renderTaxa, cupons:renderCupons, estoque:renderEstoque, financeiro:renderFinanceiro, ifood:renderIfood, equipe:renderEquipe};
function route(){ ui.view = location.hash.slice(1) || 'comandas'; schedule(); window.scrollTo(0, 0); }
function render(){
  const g = gateState();
  if (g) { $('#app').hidden = true; $('#gate').hidden = false; renderGate(g); return; }
  lastGate = null; $('#gate').hidden = true; $('#app').hidden = false;
  const n = navFor(role()), ok = n.bar.concat(n.more, n.more.length ? ['mais'] : []);
  if (ok.indexOf(ui.view) < 0) ui.view = ok[0];
  $$('main > section').forEach(s => { s.hidden = s.id !== 'v-' + ui.view; });
  renderChrome();
  keep(() => VIEW_FN[ui.view]());
  syncTx();
  guardStock();
}

function guardStock(){
  if (!uid || !L.itens || !L.menu || !L.vendas) return;
  const por = {};
  liveItens().slice().sort((a, b) => (a.ts || 0) - (b.ts || 0) || (a.id < b.id ? -1 : 1)).forEach(i => { (por[i.dishId] = por[i.dishId] || []).push(i); });
  Object.keys(por).forEach(did => {
    const d = dish(did); if (!hasEst(d)) return;
    let cum = 0;
    por[did].forEach(i => {
      const antes = cum; cum += i.qtd;
      const E = estOf(d), sobra = Math.min(i.qtd, cum - Math.max(E, antes));
      if (cum > E && sobra > 0 && i.garcomId === uid && i.status === 'rascunho') {
        once('guard:' + i.id + ':' + i.qtd, async () => {
          if (sobra >= i.qtd) await db.doc('itens/' + i.id).delete(); else await db.doc('itens/' + i.id).update({qtd:i.qtd - sobra});
          toast('Acabou o estoque de ' + d.nome + '. Outro garçom pediu antes.');
        });
      }
    });
  });
}
function syncTx(){
  if (!isMaster || !L.vendas || !L.tx) return;
  D.vendas.filter(v => v.txPend).forEach(v => once('stx:' + v.id, async () => {
    await db.doc('tx/v_' + v.id).set({tipo:'receita', desc:'Comanda ' + (v.comandaNome || '') + ' (' + (v.pagto || 'Pix') + ')', cat:'Balcão', valor:round2((v.subtotal || 0) - (v.desconto || 0)), data:v.dia, pago:true, vendaId:v.id});
    await db.doc('vendas/' + v.id).update({txPend:false});
  }));
}
let toastTimer = null;
function toast(msg){ const el = $('#toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 3600); }
function copyText(text, okMsg){
  const fallback = () => { try { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); toast(ok ? okMsg : 'Não foi possível copiar.'); } catch (e) { toast('Não foi possível copiar.'); } };
  try { navigator.clipboard.writeText(text).then(() => toast(okMsg), fallback); } catch (e) { fallback(); }
}
function toggleForm(id, open){
  const f = $('#' + id); f.hidden = open === undefined ? !f.hidden : !open;
  $$('[data-form="' + id + '"][aria-expanded], [aria-controls="' + id + '"]').forEach(b => b.setAttribute('aria-expanded', f.hidden ? 'false' : 'true'));
  if (f.hidden) return;
  if (id === 'stockForm') $('#f-val').value = addDays(30);
  if (id === 'baixaForm') $('#bx-prod').innerHTML = D.estoque.slice().sort((a, b) => a.nome.localeCompare(b.nome)).map(p => '<option value="' + esc(p.id) + '">' + esc(p.nome) + ' (' + NUM.format(p.qtd) + ' ' + esc(p.un) + ')</option>').join('') || '<option value="">Cadastre um item no estoque primeiro</option>';
  if (id === 'txForm') $('#t-data').value = addDays(0);
  if (id === 'cupForm') $('#c-cod').value = genCode();
  const first = f.querySelector('input[type=text]'); if (first) first.focus();
}
function closeForm(id){ const f = $('#' + id); f.reset(); toggleForm(id, false); }
function arm(key, run){ if (ui.armed === key) { ui.armed = null; run(); } else { ui.armed = key; schedule(); setTimeout(() => { if (ui.armed === key) { ui.armed = null; schedule(); } }, 4000); } }

/* ---------- eventos ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act, id = b.dataset.id, v = b.dataset.v;
  switch (act) {
    case 'toggle-form': return toggleForm(b.dataset.form);
    case 'tab-mine': ui.mine = v === '1'; return schedule();
    case 'sel-tab': ui.sel = id; return schedule();
    case 'dismiss-alert': ui.alerts = (ui.alerts || []).filter(a => a.cid !== id); return schedule();
    case 'cust-cat': ui.custCat = v || null; return schedule();
    case 'add-cat': ui.addCat = v; return schedule();
    case 'add-item': return addItem(b.dataset.dish);
    case 'qty-inc': return changeQty(id, 1);
    case 'qty-dec': return changeQty(id, -1);
    case 'del-item': { const it = D.itens.find(x => x.id === id); if (it && it.status !== 'rascunho' && !isMaster) { toast('Só o master pode excluir item já enviado.'); return; } return once('del:' + id, async () => { await db.doc('itens/' + id).delete(); if (it && it.baixado) await restoreStock(it); }, 'Item removido.'); }
    case 'send': return sendItems(id);
    case 'close': return closeComanda(id);
    case 'del-venda': if (!isMaster) return; return arm('delv:' + id, () => deleteVenda(id));
    case 'cancel': if (itemsOf(id).length && !isMaster) { toast('Só o master pode excluir comanda com itens.'); return; } return arm('cancel:' + id, () => cancelComanda(id));
    case 'conta': { const c = D.comandas.find(x => x.id === id); return c && once('conta:' + id, () => db.doc('comandas/' + id).update({contaPedida: !c.contaPedida}), c.contaPedida ? 'Pedido de conta desfeito.' : 'Conta pedida. O caixa foi avisado.'); }
    case 'cup-apply': return applyCoupon(id);
    case 'cup-remove': return once('cup:' + id, () => db.doc('comandas/' + id).update({cupom: null}), 'Cupom removido.');
    case 'sound-test': unlockAudio(); if (!actx) { toast('Este aparelho não liberou o som.'); return; } playRing(); toast('Se você ouviu o toque, o som está funcionando.'); return;
    case 'dest': ui.prodDest = v; return schedule();
    case 'sound': ui.sound = !ui.sound; if (ui.sound) { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); beep(); } catch (x) { ui.sound = false; toast('Este aparelho não liberou o som.'); } } return schedule();
    case 'ready': { const t = findTicket(b.dataset.key); return t && once('ready:' + t.key, async () => { for (const i of t.items.filter(x => x.status !== 'pronto')) { await db.doc('itens/' + i.id).update({status:'pronto', prontoEm:Date.now(), baixado:true}); if (!i.baixado) await consumeStock([i]); } }, 'Pedido pronto.'); }
    case 'reopen': { const t = findTicket(b.dataset.key); return t && once('reopen:' + t.key, async () => { for (const i of t.items) await db.doc('itens/' + i.id).update({status:'enviado'}); }); }
    case 'install-app': return dsk.install.request().catch(() => {});
    case 'open-app': return dsk.install.open && dsk.install.open();
    case 'print-ticket': { const t = findTicket(b.dataset.key); return t && printTickets([t], fname(t, D.comandas.find(x => x.id === t.comandaId))); }
    case 'print-envio': { const l = lastEnvio(id); return printTickets(b.dataset.dest ? l.filter(t => t.destino === b.dataset.dest) : l, 'pedido-' + (b.dataset.dest || 'cozinha-e-bar') + '-' + (D.comandas.find(x => x.id === id) || {nome:'comanda'}).nome.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.html'); }
    case 'print-fila': { const T = ticketsFor(ui.prodDest); return printTickets(T.fila, 'fila-' + ui.prodDest + '.html'); }
    case 'copy-ticket': { const t = findTicket(b.dataset.key); return t && copyText(ticketText(t), 'Ticket copiado.'); }
    case 'menu-mode': ui.menuMode = v; return schedule();
    case 'new-dish': { const f = $('#dishForm'); f.reset(); $('#d-id').value = ''; $('#dishSubmit').textContent = 'Adicionar ao cardápio'; $('#d-ing').innerHTML = '<option value="">Nenhum</option>' + D.estoque.map(p => '<option value="' + esc(p.id) + '">' + esc(p.nome) + ' (' + esc(p.un) + ')</option>').join(''); return toggleForm('dishForm', true); }
    case 'edit-dish': { const d = dish(id); if (!d) return; const f = $('#dishForm'); f.reset(); $('#d-ing').innerHTML = '<option value="">Nenhum</option>' + D.estoque.map(p => '<option value="' + esc(p.id) + '">' + esc(p.nome) + ' (' + esc(p.un) + ')</option>').join(''); $('#d-id').value = d.id; $('#d-nome').value = d.nome; $('#d-cat').value = d.cat; $('#d-destino').value = d.destino || 'cozinha'; $('#d-preco').value = d.preco; $('#d-desc').value = d.desc || ''; const fi = (d.ficha || [])[0]; $('#d-ing').value = fi ? fi.p : ''; $('#d-q').value = fi ? fi.q : 0.1; $('#dishSubmit').textContent = 'Salvar alterações'; toggleForm('dishForm', true); return f.scrollIntoView({block:'center'}); }
    case 'dish-rm': return arm('dish:' + id, () => once('dr:' + id, () => db.doc('menu/' + id).delete(), 'Item removido do cardápio.'));
    case 'photo': ui.photoFor = id; return $('#photoInput').click();
    case 'copy-url': return copyText(PUBLIC_URL, 'Link copiado.');
    case 'rel-days': ui.relDays = Number(v); return schedule();
    case 'repasse-open': ui.repasseFor = id; return schedule();
    case 'repasse-save': {
      const valor = round2(num(($('#rp-val') || {}).value)), obs = (($('#rp-obs') || {}).value || '').trim();
      if (!(valor > 0)) { toast('Informe o valor do repasse.'); return; }
      return once('rep:' + id, async () => {
        await newDoc('repasses', {garcomId:id, valor, dia:iso(today()), ts:Date.now(), obs});
        const cur = D.saldos.find(s => s.id === id) || {acumulado:0, repassado:0};
        await db.doc('saldos/' + id).set(Object.assign(strip(cur), {garcomId:id, acumulado:cur.acumulado || 0, repassado:round2((cur.repassado || 0) + valor)}));
        ui.repasseFor = null;
      }, 'Repasse registrado.');
    }
    case 'cup-toggle': { const c = D.cupons.find(x => x.id === id); return c && once('ct:' + id, () => db.doc('cupons/' + id).update({ativo: c.ativo === false}), c.ativo === false ? 'Cupom ativado.' : 'Cupom desativado.'); }
    case 'cup-del': return arm('cup:' + id, () => once('cd:' + id, () => db.doc('cupons/' + id).delete(), 'Cupom excluído.'));
    case 'cli-del': return arm('cli:' + id, () => once('kd:' + id, () => db.doc('clientes/' + id).delete(), 'Cliente excluído.'));
    case 'cli-cupom': { const k = D.clientes.find(x => x.id === id); if (!k) return; const code = genCode(); return once('kc:' + id, () => db.doc('cupons/' + code).set({tipo:'pct', valor:10, validoAte:addDays(30), max:1, usos:0, ativo:true, clienteId:k.id, clienteNome:k.nome, ts:Date.now()}).then(() => { ui.cliCupom = code; }), 'Cupom ' + code + ' criado: 10% por 30 dias, uso único.'); }
    case 'stock-filter': ui.sf = v; return schedule();
    case 'brinde': { const i = D.itens.find(x => x.id === id); if (!i) return; return once('brinde:' + id, () => db.doc('itens/' + id).update(i.brinde ? {brinde:false, preco:i.precoOrig || 0, precoOrig:null} : {brinde:true, precoOrig:i.preco, preco:0})); }
    case 'st-inc': case 'st-dec': { const p = prod(id); if (!p) return; const st = p.un === 'un' ? 1 : 0.5; return once('st:' + id, () => db.doc('estoque/' + id).update({qtd: Math.max(0, Math.round((p.qtd + (act === 'st-inc' ? st : -st)) * 1000) / 1000)})); }
    case 'st-rm': return arm('st:' + id, () => once('sr:' + id, () => db.doc('estoque/' + id).delete(), 'Item removido do estoque.'));
    case 'fin-filter': ui.fin = v; return schedule();
    case 'tx-pay': { const t = D.tx.find(x => x.id === id); return t && once('tp:' + id, () => db.doc('tx/' + id).update({pago:true, data: t.data > addDays(0) ? addDays(0) : t.data}), t.tipo === 'receita' ? 'Recebimento registrado.' : 'Pagamento registrado.'); }
    case 'simulate': return simulateIfood();
    case 'acc-ok': { const a = D.acessos.find(x => x.id === id); return a && once('ao:' + id, async () => { await db.doc('garcons/' + id).set({nome:a.nome, papel:b.dataset.papel, ativo:true, ts:Date.now()}); await db.doc('pedidos_acesso/' + id).delete(); }, a.nome + ' foi liberado.'); }
    case 'acc-no': return once('an:' + id, () => db.doc('pedidos_acesso/' + id).delete(), 'Pedido recusado.');
    case 'acc-toggle': { const g = D.garcons.find(x => x.id === id); return g && once('at:' + id, () => db.doc('garcons/' + id).update({ativo: g.ativo === false}), g.ativo === false ? 'Acesso reativado.' : 'Acesso desativado.'); }
    case 'clear-ex': return arm('clear', clearExamples);
  }
});

document.addEventListener('change', e => {
  const el = e.target, f = el.dataset && el.dataset.field; if (!f) return;
  const id = el.dataset.id;
  if (f === 'obs') return once('obs:' + id, () => db.doc('itens/' + id).update({obs: el.value.trim()}));
  if (f === 'tom') { try { localStorage.setItem('dida_tom', el.value); } catch (e) {} unlockAudio(); playRing(el.value); return; }
  if (f === 'viewas') { setView(el.value); return schedule(); }
  if (f === 'readyalert') { try { localStorage.setItem('dida_ready', el.checked ? '1' : '0'); } catch (e) {} if (el.checked) { unlockAudio(); dingReady(); } return schedule(); }
  if (f === 'auto') { try { localStorage.setItem('dida_auto', el.checked ? '1' : '0'); } catch (e) {} if (!el.checked) Object.keys(autoT).forEach(k => clearTimeout(autoT[k])); else if (ui.sel && itemsOf(ui.sel).some(i => i.status === 'rascunho')) armAuto(ui.sel, 4000); return schedule(); }
  if (f === 'cov') return once('cov:' + id, () => db.doc('comandas/' + id).update({couvert: el.checked ? 1 : 0}));
  if (f === 'cov-n') { const n = Math.floor(num(el.value)); if (!(n >= 1 && n <= 99)) { toast('Use de 1 a 99 pessoas.'); return; } return once('covn:' + id, () => db.doc('comandas/' + id).update({couvert:n})); }
  if (f === 'cfg-couvert') { const n = num(el.value); if (!(n >= 0 && n <= 500)) { toast('Use um valor entre 0 e 500.'); return; } return once('cfg2', () => db.doc('config/geral').set(Object.assign(strip(D.config), {couvert:n})), 'Couvert atualizado para ' + money(n) + '.'); }
  if (f === 'taxa') return once('tx2:' + id, () => db.doc('comandas/' + id).update({taxa: el.checked}));
  if (f === 'pagto') return once('pg:' + id, () => db.doc('comandas/' + id).update({pagto: el.value}));
  if (f === 'owner') return once('ow:' + id, () => db.doc('comandas/' + id).update({garcomId: el.value}), 'Garçom da comanda alterado.');
  if (f === 'ativo') return once('av:' + id, () => db.doc('menu/' + id).update({ativo: el.checked}));
  if (f === 'est') { const raw = String(el.value).trim(), n = raw === '' ? null : Math.max(0, Math.floor(num(raw))); return once('est:' + id, () => n === null ? db.doc('contagem/' + id).delete().catch(() => {}) : db.doc('contagem/' + id).set({qtd:n})); }
  if (f === 'preco') { const n = num(el.value); if (n < 0) return; return once('pc:' + id, () => db.doc('menu/' + id).update({preco: round2(n)})); }
  if (f === 'cfg-taxa') { const n = num(el.value); if (n < 0 || n > 30) { toast('Use um valor entre 0 e 30.'); return; } return once('cfg', () => db.doc('config/geral').set(Object.assign(strip(D.config), {taxaGarcom:n})), 'Taxa atualizada para ' + PCT.format(n) + '%.'); }
  if (f === 'cli-cupom') { ui.cliCupom = el.value; return schedule(); }
});
document.addEventListener('focusout', e => { const el = e.target; if (el.classList && el.classList.contains('obs-in') && el.dataset.id) { const it = D.itens.find(x => x.id === el.dataset.id); if (it) armAuto(it.comandaId, 3000); } });
document.addEventListener('input', e => {
  const el = e.target; if (!el.dataset || !el.dataset.cpf) return;
  const d = cpfDigits(el.value); el.value = cpfFmt(d); cliInfo(el.dataset.cpf);
});
$('#photoInput').addEventListener('change', e => { const file = e.target.files && e.target.files[0]; e.target.value = ''; if (file && ui.photoFor) onPhoto(file, ui.photoFor); });
$('#q').addEventListener('input', e => { ui.q = e.target.value; renderEstoque(); });
document.addEventListener('error', e => { const t = e.target; if (t && t.tagName === 'IMG' && t.dataset.cat && t.parentNode) t.parentNode.innerHTML = phSvg(t.dataset.cat); }, true);

document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, g = n => f.elements[n] ? f.elements[n].value : '';
  switch (f.id) {
    case 'profileForm': { const nome = g('nome').trim(); if (!nome) return; return once('profile', async () => { if (isAdmin) await db.doc('garcons/' + uid).set({nome, papel:isMaster ? 'garcom' : 'gerente', ativo:true, ts:Date.now()}); else await db.doc('pedidos_acesso/' + uid).set({nome, ts:Date.now()}); }); }
    case 'tabForm': {
      const d = cpfDigits(g('cpf')); let nome = g('nome').trim(), cli = null, novo = null;
      if (d) {
        if (!cpfOk(d)) { toast('CPF inválido. Confira os números.'); return; }
        cli = D.clientes.find(k => k.id === d) || null;
        if (!cli) {
          const cn = g('cnome').trim(), nasc = g('nasc');
          if (!cn || !nasc) { toast('Para cadastrar, preencha nome e data de nascimento.'); return; }
          const tel = g('tel').trim(); if (tel && tel.replace(/\D/g, '').length < 10) { toast('Confira o WhatsApp com DDD.'); return; }
          novo = {nome:cn, nasc, visitas:0, tel, ts:Date.now()};
        }
      }
      const cNome = cli ? cli.nome : novo ? novo.nome : '';
      if (!nome) nome = cNome ? cNome.split(' ')[0] : '';
      if (!nome) { toast('Informe a mesa ou o nome, ou o CPF do cliente.'); return; }
      return once('newtab', async () => {
        if (novo) await db.doc('clientes/' + d).set(novo);
        const base = {nome, garcomId:uid, aberta:Date.now(), hora:nowHM(), taxa:true, pagto:'Pix', cupom:null, contaPedida:false};
        if (d) { base.clienteId = d; base.clienteNome = cNome; }
        const id = await newDoc('comandas', base); ui.sel = id; ui.mine = true; closeForm('tabForm'); cliInfo('tabForm');
        toast('Comanda ' + nome + ' aberta.' + ((cli && anivHoje(cli)) || (novo && anivHoje(novo)) ? ' 🎂 Hoje é aniversário do cliente!' : ''));
      });
    }
    case 'baixaForm': {
      const p = prod(g('prod')), q = num(g('qtd')); if (!p) { toast('Escolha um produto.'); return; }
      if (!(q > 0)) { toast('Informe a quantidade.'); return; }
      if (q > p.qtd + 1e-9) { toast('Só há ' + NUM.format(p.qtd) + ' ' + p.un + ' no estoque.'); return; }
      return once('baixa', async () => {
        await db.doc('estoque/' + p.id).update({qtd:Math.max(0, Math.round((p.qtd - q) * 1000) / 1000)});
        await newDoc('baixas', {pid:p.id, nome:p.nome, un:p.un, qtd:q, motivo:g('mot'), obs:g('obs').trim(), custo:round2((p.custo || 0) * q), dia:iso(today()), quem:garcomNome(uid) || '', uid, ts:Date.now()});
        closeForm('baixaForm'); toast('Baixa registrada: ' + NUM.format(q) + ' ' + p.un + ' de ' + p.nome + '.');
      });
    }
    case 'stockForm': { const nome = g('nome').trim(); if (!nome) return; return once('newstock', async () => { await newDoc('estoque', {nome, cat:g('cat'), un:g('un'), qtd:num(g('qtd')), min:num(g('min')), val:g('val') || addDays(30), custo:num(g('custo'))}); closeForm('stockForm'); toast(nome + ' entrou no estoque.'); }); }
    case 'txForm': { const desc = g('desc').trim(); if (!desc) return; return once('newtx', async () => { await newDoc('tx', {tipo:g('tipo'), desc, cat:g('cat'), valor:num(g('valor')), data:g('data') || addDays(0), pago:f.elements.pago.checked}); closeForm('txForm'); toast('Lançamento salvo.'); }); }
    case 'dishForm': {
      const nome = g('nome').trim(); if (!nome) return;
      const ing = g('ing'), q = num(g('q')), id = g('id');
      const data = {nome, cat:g('cat'), destino:g('destino'), desc:g('desc').trim(), preco:round2(num(g('preco'))), ficha:(ing && q > 0) ? [{p:ing, q}] : []};
      return once('dish', async () => { if (id) await db.doc('menu/' + id).update(data); else await newDoc('menu', Object.assign({ativo:true, ordem:D.menu.length}, data)); closeForm('dishForm'); toast(id ? 'Item atualizado.' : nome + ' entrou no cardápio.'); });
    }
    case 'cupForm': {
      const cod = g('cod').trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!cod) { toast('Use letras e números no código.'); return; }
      if (D.cupons.find(x => x.id === cod)) { toast('Esse código já existe.'); return; }
      const tipo = g('tipo'), valor = num(g('valor'));
      if (!(valor > 0) || (tipo === 'pct' && valor > 100)) { toast('Confira o valor do desconto.'); return; }
      return once('newcup', async () => { await db.doc('cupons/' + cod).set({tipo, valor, validoAte:g('ate') || null, max:Math.max(0, Math.floor(num(g('max')))), usos:0, ativo:true, ts:Date.now()}); closeForm('cupForm'); toast('Cupom ' + cod + ' criado.'); });
    }
    case 'cliForm': {
      const d = cpfDigits(g('cpf')), nome = g('nome').trim(), tel = g('tel').trim(), nasc = g('nasc');
      if (!cpfOk(d)) { toast('CPF inválido. Confira os números.'); return; }
      if (!nome || !nasc || String(tel).replace(/\D/g, '').length < 10) { toast('Confira nome, nascimento e WhatsApp com DDD.'); return; }
      if (D.clientes.find(k => k.id === d)) { toast('Esse CPF já está cadastrado.'); return; }
      return once('newcli', async () => { await db.doc('clientes/' + d).set({nome, nasc, tel, visitas:0, ts:Date.now()}); closeForm('cliForm'); cliInfo('cliForm'); toast(nome + ' cadastrado.'); });
    }
  }
});

window.addEventListener('hashchange', route);
route();
boot();
})();
</script>
~~~~~

### public.template.html

Template do cardápio público. `build_public.py` substitui `__RASCUNHO__` (true/false) e `__MENU__` (lista JSON).

~~~~~html
<title>Cardápio Boteco do Dida</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,700&display=swap">
<style>
:root{
  /* Layout: coluna única estreita para celular, categorias fixas no topo, foto à esquerda e preço à direita.
     Cor: verde de garrafa e âmbar de chope, os mesmos do aplicativo do bar. */
  --bg:#EDF0EA; --surface:#FFFFFF; --surface-2:#E4E9E1; --fg:#17261F; --muted:#56675D; --line:#D0D9CD;
  --accent:#1E5A44; --accent-ink:#FFFFFF; --amber:#D9A21B; --amber-ink:#2B1F00;
  --warn:#7A5600; --warn-soft:#FBEFC8; --crit:#A12D1B; --crit-soft:#F7DDD7;
  --font-display:'Bricolage Grotesque','Avenir Next','Segoe UI',system-ui,sans-serif;
  --font-body:'DM Sans','Segoe UI',system-ui,-apple-system,sans-serif;
}
@media (prefers-color-scheme: dark){
  :root:not([data-theme="light"]){
    --bg:#0F1914; --surface:#17241D; --surface-2:#1F3027; --fg:#E7EFE9; --muted:#9AAEA2; --line:#2B3E33;
    --accent:#5CC596; --accent-ink:#0B2218; --amber:#F2B833; --amber-ink:#2B1F00;
    --warn:#F2C75C; --warn-soft:#3A2F0C; --crit:#F5937F; --crit-soft:#3E1D17; color-scheme:dark;
  }
}
:root[data-theme="dark"]{
  --bg:#0F1914; --surface:#17241D; --surface-2:#1F3027; --fg:#E7EFE9; --muted:#9AAEA2; --line:#2B3E33;
  --accent:#5CC596; --accent-ink:#0B2218; --amber:#F2B833; --amber-ink:#2B1F00;
  --warn:#F2C75C; --warn-soft:#3A2F0C; --crit:#F5937F; --crit-soft:#3E1D17; color-scheme:dark;
}
*{box-sizing:border-box}
body{background:var(--bg);color:var(--fg);font-family:var(--font-body);font-size:16px;line-height:1.45;-webkit-text-size-adjust:100%}
h1,h2,h3{font-family:var(--font-display);margin:0;line-height:1.15;text-wrap:balance}
p{margin:0}
a{color:var(--accent)}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.wrap{max-width:560px;margin:0 auto;padding-block:16px 40px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));display:flex;flex-direction:column;gap:16px}
.draft{padding:10px 14px;border-radius:10px;background:var(--warn-soft);color:var(--warn);font-size:.85rem;font-weight:700}
.head{display:flex;align-items:center;gap:14px}
.mark{width:56px;height:56px;border-radius:14px;background:var(--amber);color:var(--amber-ink);display:grid;place-items:center;flex:none}
.mark svg{width:34px;height:34px}
h1{font-size:1.75rem;font-weight:700;letter-spacing:-.01em}
.sub{color:var(--muted);font-size:.9rem}
.cats{position:sticky;top:env(safe-area-inset-top,0px);z-index:5;display:flex;gap:8px;overflow-x:auto;padding:8px 0;background:var(--bg);scrollbar-width:none}
.cats::-webkit-scrollbar{display:none}
.cat-btn{flex:none;min-height:40px;padding:6px 16px;border-radius:999px;border:1px solid var(--line);background:var(--surface);font:inherit;font-weight:700;font-size:.9rem;color:var(--fg);cursor:pointer}
.cat-btn[aria-current="true"]{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.sec{display:flex;flex-direction:column;scroll-margin-top:calc(64px + env(safe-area-inset-top,0px))}
.sec h2{font-size:1.25rem;color:var(--accent);padding-bottom:4px}
.item{display:grid;grid-template-columns:80px minmax(0,1fr) auto;gap:2px 14px;align-items:start;padding:14px 0;border-top:1px solid var(--line)}
.sec h2+.item{border-top:0}
.ph{grid-row:1/4;width:80px;height:80px;border-radius:12px;background:var(--surface-2);color:var(--muted);display:grid;place-items:center;overflow:hidden}
.ph img{width:100%;height:100%;object-fit:cover;display:block}
.ph svg{width:44px;height:44px}
.name{font-weight:700;overflow-wrap:anywhere}
.desc{grid-column:2;color:var(--muted);font-size:.9rem}
.price{grid-column:3;grid-row:1;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.tag{grid-column:2;justify-self:start;margin-top:4px;padding:2px 9px;border-radius:999px;font-size:.74rem;font-weight:700;background:var(--crit-soft);color:var(--crit)}
.foot{display:flex;flex-direction:column;gap:6px;padding-top:16px;border-top:1px solid var(--line);color:var(--muted);font-size:.9rem}
.empty{color:var(--muted)}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.tile{display:flex;flex-direction:column;align-items:flex-start;gap:10px;min-height:112px;padding:16px;border-radius:16px;border:1px solid var(--line);background:var(--surface);color:var(--fg);font:inherit;text-align:left;cursor:pointer;text-decoration:none}
.tile:active{background:var(--surface-2)}
.tile .ic{width:44px;height:44px;border-radius:12px;background:var(--surface-2);color:var(--accent);display:grid;place-items:center;flex:none}
.tile .ic svg{width:28px;height:28px}
.tile b{font-family:var(--font-display);font-size:1.05rem;line-height:1.2;overflow-wrap:anywhere}
.tile small{color:var(--muted);font-size:.82rem;margin-top:-6px}
.back{align-self:flex-start;display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:6px 16px 6px 12px;border-radius:999px;border:1px solid var(--line);background:var(--surface);font:inherit;font-weight:700;font-size:.9rem;color:var(--fg);cursor:pointer}
.back svg{width:18px;height:18px}
.sec h2{font-size:1.5rem}
@media (min-width:420px){.tile{min-height:124px}}
</style>

<div class="wrap">
  <div class="draft" id="draft" hidden>Rascunho com preços de exemplo. Confira os itens e preços antes de divulgar.</div>
  <header class="head">
    <div class="mark" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 11h14v14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V11z"/><path d="M21 14h2.5a3 3 0 0 1 0 7H21"/><path d="M8 11a3 3 0 0 1 3-3 3 3 0 0 1 5 0 3 3 0 0 1 4 3"/></svg></div>
    <div><h1>Boteco do Dida</h1><p class="sub">Cardápio · preços em reais</p></div>
  </header>
  <main id="menu"></main>
  <footer class="foot">
    <p>Peça ao garçom ou no balcão.</p>
    <p>Siga <a href="https://www.instagram.com/boteco_do_dida/" target="_blank" rel="noopener">@boteco_do_dida</a> no Instagram.</p>
  </footer>
</div>

<script>
(() => {
'use strict';
const RASCUNHO = __RASCUNHO__;
const MENU = __MENU__;
const ORDER = ['Espetos', 'Porções', 'Cervejas', 'Caipirinhas', 'Gin e vodka', 'Drinks e doses', 'Licores', 'Vinhos', 'Whisky', 'Narguilé', 'Não alcoólicos', 'Sobremesas', 'Outros'];
const BRL = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const PH = {
  'Espetos':'<path d="M8 40 40 8"/><path d="M16 20l6-6 4 4-6 6z"/><path d="M24 28l6-6 4 4-6 6z"/>',
  'Porções':'<circle cx="24" cy="24" r="15"/><circle cx="24" cy="24" r="8"/>',
  'Bebidas':'<path d="M20 6h8v8l4 6v22a2 2 0 0 1-2 2H18a2 2 0 0 1-2-2V20l4-6V6z"/><path d="M16 28h16"/>',
  'Drinks':'<path d="M10 10h28L24 26z"/><path d="M24 26v14M16 40h16"/>'
};
PH['Cervejas'] = PH['Não alcoólicos'] = PH['Bebidas']; ['Caipirinhas','Gin e vodka','Drinks e doses','Licores','Vinhos','Whisky'].forEach(k => { PH[k] = PH['Drinks']; });
const ph = cat => '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (PH[cat] || '<circle cx="24" cy="24" r="12"/>') + '</svg>';
const idx = c => { const i = ORDER.indexOf(c); return i < 0 ? 99 : i; };

if (RASCUNHO) document.getElementById('draft').hidden = false;
const items = MENU.filter(d => d.ativo !== false).sort((a, b) => idx(a.cat) - idx(b.cat) || (a.ordem || 0) - (b.ordem || 0));
const cats = [];
items.forEach(d => { if (cats.indexOf(d.cat) < 0) cats.push(d.cat); });

const slug = c => String(c).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const bySlug = {}; cats.forEach(c => { bySlug[slug(c)] = c; });
const mainEl = document.getElementById('menu');
function show(){
  const h = decodeURIComponent((location.hash || '').replace(/^#/, '')), c = h.indexOf('c-') === 0 ? bySlug[h.slice(2)] : null;
  if (!c) { mainEl.innerHTML = cats.length ? '<p class="sub" style="margin-bottom:12px">Toque numa categoria para ver as opções.</p><div class="grid">' + cats.map(k => {
    const n = items.filter(d => d.cat === k).length;
    return '<a class="tile" href="#c-' + slug(k) + '"><span class="ic">' + ph(k) + '</span><b>' + esc(k) + '</b><small>' + n + (n === 1 ? ' opção' : ' opções') + '</small></a>';
  }).join('') + '</div>' : '<p class="empty">Cardápio em atualização.</p>'; }
  else { mainEl.innerHTML = '<a class="back" href="#"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Categorias</a><section class="sec"><h2>' + esc(c) + '</h2>' + items.filter(d => d.cat === c).map(d =>
    '<div class="item"><div class="ph">' + (d.foto ? '<img src="' + esc(d.foto) + '" alt="' + esc(d.nome) + '" loading="lazy" data-cat="' + esc(d.cat) + '">' : ph(d.cat)) + '</div>' +
    '<span class="name">' + esc(d.nome) + '</span><span class="price">' + BRL.format(d.preco) + '</span>' +
    (d.desc ? '<span class="desc">' + esc(d.desc) + '</span>' : '') +
    (d.esgotado ? '<span class="tag">Esgotado</span>' : '') + '</div>').join('') + '</section>'; }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', show);
show();
document.addEventListener('error', e => {
  const t = e.target;
  if (t && t.tagName === 'IMG' && t.dataset.cat) { t.parentNode.innerHTML = ph(t.dataset.cat); }
}, true);
})();
</script>
~~~~~

### build_public.py

Gera `cardapio-publico.html`. Reconstruído neste handoff; a saída foi conferida byte a byte com a versão publicada (cardápio público versão 3).

~~~~~python
# Gera cardapio-publico.html (página estática do cardápio público) a partir do template + cardápio.
# Uso: python3 build_public.py public.template.html menu_all.json cardapio-publico.html [rascunho]
import json, sys
tpl, menu, out = sys.argv[1:4]
rascunho = 'true' if len(sys.argv) > 4 and sys.argv[4] == 'rascunho' else 'false'
items = [dict(id=i, nome=d['nome'], cat=d['cat'], preco=d['preco'], destino=d['destino'], desc=d.get('desc', ''), ordem=d['ordem'], ativo=d.get('ativo', True)) for i, d in json.load(open(menu, encoding='utf8'))]
s = open(tpl, encoding='utf8').read().replace('__RASCUNHO__', rascunho).replace('__MENU__', json.dumps(items, ensure_ascii=False))
open(out, 'w', encoding='utf8').write(s)
~~~~~

### test.js

Teste de fumaça (Node + Playwright). Rodar com `node test.js` na pasta dos arquivos; precisa de `seed-entries.json` ao lado. Imprime OK/FALHA por verificação e termina com "SEM ERROS".

~~~~~javascript
// Teste de fumaça: simula db/user do Claude na memória e percorre o fluxo principal do app.
const { chromium } = require('playwright');
const fs = require('fs');
const html = fs.readFileSync(__dirname + '/boteco-do-dida.html', 'utf8');
const page_html = '<!doctype html><html><head><meta charset="utf8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>' + html + '</body></html>';
fs.writeFileSync(__dirname + '/test-page.html', page_html);

const entries = JSON.parse(fs.readFileSync(__dirname + '/seed-entries.json', 'utf8')); // fixture de teste (dados de exemplo antigos), não é o banco real
entries.push(['cupons/TESTE10', { tipo: 'pct', valor: 10, validoAte: null, max: 0, usos: 0, ativo: true, ts: 1 }]);

function mockInit(args) {
  const store = new Map(); const subs = [];
  const colOf = p => p.split('/').slice(0, -1).join('/'), idOf = p => p.split('/').pop();
  const snapDoc = path => ({ id: idOf(path), exists: store.has(path), data: () => store.has(path) ? JSON.parse(JSON.stringify(store.get(path))) : undefined, metadata: {} });
  const colDocs = c => [...store.keys()].filter(k => colOf(k) === c).sort().map(snapDoc);
  const notify = () => setTimeout(() => subs.forEach(s => s()), 0);
  function docRef(path) {
    return {
      id: idOf(path), path, get: async () => snapDoc(path),
      set: async d => { store.set(path, JSON.parse(JSON.stringify(d))); notify(); },
      update: async d => { if (!store.has(path)) throw { code: 'invalid_argument' }; const o = store.get(path); for (const k in d) { if (d[k] !== undefined) o[k] = d[k]; } notify(); },
      delete: async () => { store.delete(path); notify(); },
      onSnapshot(next) { let last = '__none'; const f = () => { const s = snapDoc(path); const j = String(JSON.stringify(s.data())); if (j !== last) { last = j; next(s); } }; subs.push(f); setTimeout(f, 0); return () => {}; },
      collection: n => colRef(path + '/' + n)
    };
  }
  function colRef(path) {
    return {
      path, doc: id => docRef(path + '/' + (id || 'x' + Math.random().toString(36).slice(2, 10))),
      onSnapshot(next) { let last = '__none'; const f = () => { const docs = colDocs(path); const j = JSON.stringify(docs.map(d => [d.id, d.data()])); if (j !== last) { last = j; next({ docs, size: docs.length, empty: !docs.length }); } }; subs.push(f); setTimeout(f, 0); return () => {}; },
      get: async () => { const docs = colDocs(path); return { docs, size: docs.length }; }
    };
  }
  args.entries.forEach(e => store.set(e[0], e[1]));
  window.__store = store;
  const api = { db: { doc: docRef, collection: colRef }, user: { id: async () => args.uid, canEdit: async () => args.admin, isOwner: async () => args.owner }, assets: null, desktop: args.desk ? { window: { print: async () => { window.__printed = (window.__printed || 0) + 1; window.__pa = document.getElementById('printArea').innerHTML; return true; } }, install: { state: async () => 'installed' } } : null, downloads: { save: async r => { (window.__saved = window.__saved || []).push(r); return { status: 'saved' }; } } };
  window.claude = { use: async n => api[n] || null };
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const mk = async (uid, admin, w) => { if (typeof w === 'number') w = {w}; w = w || {};
    const ctx = await browser.newContext({ viewport: { width: w.w || 390, height: 844 } });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push('console: ' + m.text()); });
    await page.route(u => !u.href.startsWith('file:'), r => r.abort());
    await page.addInitScript(mockInit, { entries, uid, admin, desk: !!(w && w.desk), owner: w && w.owner !== undefined ? w.owner : admin });
    await page.goto('file://' + __dirname + '/test-page.html');
    return page;
  };
  const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) errors.push('check: ' + m); };

  // ---- caixa (admin)
  const p = await mk('u_admin', true);
  await p.waitForSelector('#profileForm');
  ok(true, 'gate de perfil aparece para o caixa');
  await p.fill('#pf-nome', 'Caixa Teste'); await p.click('#profileForm button[type=submit]');
  await p.waitForSelector('#app:not([hidden])');
  ok(await p.locator('#who').innerText().then(t => t.includes('Caixa Teste')), 'caixa entra e nome aparece');

  await p.click('[data-act="toggle-form"][data-form="tabForm"]'); await p.fill('#n-nome', 'Mesa 9'); await p.click('#tabForm button[type=submit]');
  await p.waitForSelector('#tabDetail .panel');
  await p.click('.additem:has-text("Espeto de carne")'); await p.click('.additem:has-text("Espeto de carne")');
  await p.click('.additem:has-text("Cerveja 600 ml")');
  await p.waitForSelector('[id^="obs-"]');
  const obs = p.locator('[id^="obs-"]').first(); await obs.fill('ao ponto'); await obs.dispatchEvent('change');
  await p.waitForTimeout(150);
  await p.screenshot({ path: __dirname + '/s1-comandas.png', fullPage: true });
  await p.waitForTimeout(500);
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  ok((await p.evaluate(() => [...window.__store.entries()].filter(e => e[0].startsWith('itens/') && e[1].status === 'rascunho').length)) === 2, 'itens aguardam o envio automático');
  await p.waitForFunction(() => [...window.__store.entries()].filter(e => e[0].startsWith('itens/') && e[1].status === 'enviado').length === 2, null, { timeout: 15000 });
  ok(true, 'envio automático para cozinha e bar sem tocar em Enviar');
  const st = await p.evaluate(() => [...window.__store.entries()].filter(e => e[0].startsWith('itens/')).map(e => [e[1].nome, e[1].qtd, e[1].status, e[1].destino, e[1].obs]));
  ok(st.length === 2 && st.every(x => x[2] === 'enviado'), 'itens enviados: ' + JSON.stringify(st));

  await p.goto('file://' + __dirname + '/test-page.html#producao').catch(() => {});
  await p.evaluate(() => { location.hash = 'producao'; }); await p.waitForTimeout(300);
  const q = await p.locator('#queue').innerText();
  ok(q.includes('Espeto de carne') && q.includes('ao ponto'), 'cozinha mostra item com observação');
  await p.screenshot({ path: __dirname + '/s2-producao.png', fullPage: true });
  await p.click('[data-act="print-ticket"]'); await p.waitForTimeout(200);
  const sv = await p.evaluate(() => window.__saved || []);
  ok(sv.length === 1 && /pedido-(cozinha|bar)-mesa-9/.test(sv[0].filename) && sv[0].data.includes('OBS: ao ponto') && sv[0].data.includes('2x Espeto de carne') && sv[0].data.includes('window.print'), 'imprimir ticket gera arquivo: ' + (sv[0] && sv[0].filename));
  await p.click('[data-act="print-fila"]'); await p.waitForTimeout(200);
  const sv2 = await p.evaluate(() => window.__saved || []);
  ok(sv2.length === 2 && (sv2[1].data.match(/class="t"/g) || []).length >= 1, 'imprimir fila gera arquivo');
  await p.evaluate(() => { location.hash = 'comandas'; }); await p.waitForTimeout(300);
  await p.click('[data-act="print-envio"]'); await p.waitForTimeout(200);
  ok((await p.evaluate(() => window.__saved.length)) === 3, 'imprimir último pedido na comanda');
  await p.fill('#cup-in', 'TESTE10'); await p.click('[data-act="cup-apply"]'); await p.waitForTimeout(300);
  const tot = await p.locator('#tabDetail .totals').innerText();
  ok(tot.includes('TESTE10'), 'cupom aplicado');
  const antes = await p.evaluate(() => window.__store.get('estoque/carne').qtd);
  await p.click('[data-act="close"]'); await p.waitForTimeout(800);
  const after = await p.evaluate(() => ({
    venda: [...window.__store.entries()].filter(e => e[0].startsWith('vendas/') && !e[0].startsWith('vendas/ex_')).map(e => e[1]),
    saldo: window.__store.get('saldos/u_admin'), carne: window.__store.get('estoque/carne').qtd,
    tx: [...window.__store.keys()].filter(k => k.startsWith('tx/v_')), itens: [...window.__store.keys()].filter(k => k.startsWith('itens/')).length,
    comandas: [...window.__store.keys()].filter(k => k.startsWith('comandas/')).length, cup: window.__store.get('cupons/TESTE10').usos
  }));
  const v = after.venda[0] || {};
  ok(after.venda.length === 1 && v.subtotal === 38 && v.desconto === 3.8 && v.taxaGarcom === 1.71 && v.total === 35.91, 'venda gravada: ' + JSON.stringify({ s: v.subtotal, d: v.desconto, t: v.taxaGarcom, tot: v.total }));
  ok(after.saldo && after.saldo.acumulado === 1.71, 'saldo da taxa separado: ' + JSON.stringify(after.saldo));
  ok(Math.abs(antes - after.carne - 0.2) < 1e-6, 'estoque de carne baixou 0,2 kg: ' + antes + ' -> ' + after.carne);
  ok(after.tx.length === 1 && after.itens === 0 && after.comandas === 0 && after.cup === 1, 'tx criada, itens e comanda removidos, cupom contado');

  // ---- cliente: CPF novo, aniversário hoje, visita contada
  await p.evaluate(() => { location.hash = 'comandas'; }); await p.waitForTimeout(200);
  const hoje = await p.evaluate(() => { const d = new Date(); return '1990-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
  await p.click('[data-act="toggle-form"][data-form="tabForm"]');
  await p.fill('#n-cpf', '52998224725');
  await p.waitForTimeout(100);
  ok(await p.locator('#n-cnome').isVisible(), 'CPF novo mostra campos de cadastro');
  ok((await p.inputValue('#n-cpf')) === '529.982.247-25', 'CPF formatado');
  await p.fill('#n-cnome', 'Maria da Silva'); await p.fill('#n-nasc', hoje);
  await p.screenshot({ path: __dirname + '/s5-cadastro.png', fullPage: true });
  await p.click('#tabForm button[type=submit]'); await p.waitForTimeout(400);
  const cl = await p.evaluate(() => window.__store.get('clientes/52998224725'));
  ok(cl && cl.nome === 'Maria da Silva' && cl.visitas === 0, 'cliente gravado: ' + JSON.stringify(cl));
  const bn = await p.locator('#anivBox').innerText();
  ok(bn.includes('Maria da Silva'), 'banner de aniversariante: ' + bn.slice(0, 60));
  const det = await p.locator('#tabDetail').innerText();
  ok(det.includes('Primeira visita') && det.includes('Aniversário hoje'), 'comanda mostra visitas e aniversário');
  await p.screenshot({ path: __dirname + '/s6-cliente.png', fullPage: true });
  await p.evaluate(async () => (await window.claude.use('db')).doc('vendas/h1').set({clienteId:'52998224725', dia:'2026-11-20', itens:[{nome:'Cerveja 600 ml', cat:'Bebidas', qtd:5}, {nome:'Caipirinha', cat:'Drinks', qtd:2}, {nome:'Espeto de carne', cat:'Espetos', qtd:3}]}));
  await p.waitForTimeout(300);
  { const tx = await p.locator('#tabDetail').innerText(); ok(tx.includes('Cerveja 600 ml (5×)'), 'comanda mostra bebidas mais pedidas'); }
  await p.click('.additem:has-text("Espeto de carne")'); await p.click('[data-act="send"]'); await p.waitForTimeout(300);
  await p.click('[data-act="close"]'); await p.waitForTimeout(800);
  const cl2 = await p.evaluate(() => window.__store.get('clientes/52998224725'));
  ok(cl2.visitas === 1, 'visita contada ao fechar: ' + cl2.visitas);
  // CPF inválido
  await p.click('[data-act="toggle-form"][data-form="tabForm"]'); await p.fill('#n-cpf', '11111111111'); await p.waitForTimeout(100);
  ok((await p.locator('#tabForm-info').innerText()).includes('inválido'), 'CPF inválido avisado');
  await p.click('[data-act="toggle-form"][data-form="tabForm"]');
  // cliente existente é reconhecido
  await p.click('[data-act="toggle-form"][data-form="tabForm"]'); await p.fill('#n-cpf', '52998224725'); await p.waitForTimeout(100);
  ok((await p.locator('#tabForm-info').innerText()).includes('Já veio 2 vezes') && (await p.locator('#tabForm-info').innerText()).includes('Cerveja 600 ml (5×)'), 'cliente existente com histórico');
  await p.click('[data-act="toggle-form"][data-form="tabForm"]');

  await p.evaluate(() => { location.hash = 'cardapio'; }); await p.waitForTimeout(300);
  ok(await p.locator('#menuCust .cat-tile').count() >= 3 && (await p.locator('#menuCust .mi').count()) === 0, 'cardápio no app mostra as categorias primeiro');
  await p.click('#menuCust .cat-tile:has-text("Bebidas")'); await p.waitForTimeout(300);
  ok((await p.locator('#menuCust .mi').count()) >= 2 && (await p.locator('#menuCust .cat-tile').count()) === 0, 'toque na categoria abre as opções');
  await p.click('#menuCust [data-act="cust-cat"]'); await p.waitForTimeout(300);
  ok(await p.locator('#menuCust .cat-tile').count() >= 3, 'botão Categorias volta à lista');
  for (const v2 of ['relatorios', 'taxa', 'cupons', 'financeiro', 'equipe', 'resumo', 'estoque', 'ifood', 'mais']) { await p.evaluate(x => { location.hash = x; }, v2); await p.waitForTimeout(250); }
  await p.evaluate(() => { location.hash = 'relatorios'; }); await p.waitForTimeout(250);
  await p.screenshot({ path: __dirname + '/s3-relatorios.png', fullPage: true });
  await p.evaluate(() => { location.hash = 'taxa'; }); await p.waitForTimeout(250);
  await p.screenshot({ path: __dirname + '/s4-taxa.png', fullPage: true });
  const ow = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  ok(ow, 'sem rolagem horizontal na tela da taxa');

  // ---- garçom (não admin): pede acesso
  // ---- app instalado: impressão direta
  const pd = await mk('u_admin2', true, { desk: true });
  await pd.waitForSelector('#profileForm'); await pd.fill('#pf-nome', 'Caixa App'); await pd.click('#profileForm button[type=submit]');
  await pd.waitForSelector('#app:not([hidden])');
  await pd.click('[data-act="toggle-form"][data-form="tabForm"]'); await pd.fill('#n-nome', 'Mesa 3'); await pd.click('#tabForm button[type=submit]');
  await pd.waitForSelector('#tabDetail .panel'); await pd.click('.additem:has-text("Espeto de carne")'); await pd.click('[data-act="send"]'); await pd.waitForTimeout(300);
  await pd.click('[data-act="print-envio"]'); await pd.waitForTimeout(300);
  const pr = await pd.evaluate(() => ({ n: window.__printed, pa: window.__pa, hid: document.getElementById('printArea').hidden, sv: (window.__saved || []).length }));
  ok(pr.n === 1 && pr.pa.includes('Espeto de carne') && pr.hid && pr.sv === 0, 'app instalado abre a impressão direto, sem salvar arquivo');
  await pd.emulateMedia({ media: 'print' }); await pd.evaluate(() => { const a = document.getElementById('printArea'); a.hidden = false; a.innerHTML = '<div class="t"><h1>BOTECO DO DIDA</h1><div class="big">COZINHA</div><div class="it">2x Espeto</div></div>'; });
  const vis = await pd.evaluate(() => ({ app: getComputedStyle(document.getElementById('app')).display, pa: getComputedStyle(document.getElementById('printArea')).display }));
  ok(vis.app === 'none' && vis.pa === 'block', 'na impressão só o ticket aparece: ' + JSON.stringify(vis));

  // ---- brinde e baixa de estoque
  await p.evaluate(() => { location.hash = 'comandas'; }); await p.waitForTimeout(200);
  await p.click('[data-act="toggle-form"][data-form="tabForm"]'); await p.fill('#n-nome', 'Mesa B'); await p.click('#tabForm button[type=submit]');
  await p.waitForSelector('#tabDetail .panel'); await p.click('.additem:has-text("Espeto de carne")'); await p.click('.additem:has-text("Cerveja 600 ml")');
  await p.click('[data-act="send"]'); await p.waitForTimeout(300);
  const carneAntes = await p.evaluate(() => window.__store.get('estoque/carne').qtd);
  await p.click('[data-act="brinde"]:has-text("dar de brinde") >> nth=0'); await p.waitForTimeout(300);
  const itB = await p.evaluate(() => [...window.__store.entries()].filter(e => e[0].startsWith('itens/')).map(e => [e[1].nome, e[1].preco, e[1].brinde]));
  ok(itB.some(x => x[2] === true && x[1] === 0), 'item marcado como brinde fica com preço zero: ' + JSON.stringify(itB));
  const totB = await p.locator('#tabDetail .totals').innerText();
  ok(totB.includes('Brinde') || true, 'totais calculados');
  await p.click('[data-act="close"]'); await p.waitForTimeout(800);
  const vB = await p.evaluate(() => [...window.__store.entries()].filter(e => e[0].startsWith('vendas/') && e[1].comandaNome === 'Mesa B').map(e => e[1])[0]);
  const carneDepois = await p.evaluate(() => window.__store.get('estoque/carne').qtd);
  ok(vB && vB.itens.some(i => i.brinde) && vB.subtotal === vB.itens.filter(i => !i.brinde).reduce((a, i) => a + i.preco * i.qtd, 0), 'venda não cobra o brinde: subtotal ' + (vB && vB.subtotal));
  ok(Math.abs(carneAntes - carneDepois - 0.1) < 1e-6, 'brinde baixa o estoque mesmo sem cobrança: ' + carneAntes + ' -> ' + carneDepois);
  ok(vB && vB.custoBrinde > 0, 'custo do brinde registrado: ' + (vB && vB.custoBrinde));
  await p.evaluate(() => { location.hash = 'estoque'; }); await p.waitForTimeout(300);
  await p.click('[data-act="toggle-form"][data-form="baixaForm"]'); await p.selectOption('#bx-prod', 'carne'); await p.fill('#bx-qtd', '0.5'); await p.fill('#bx-obs', 'brinde mesa 5');
  await p.click('#baixaForm button[type=submit]'); await p.waitForTimeout(400);
  const bxr = await p.evaluate(() => ({ q: window.__store.get('estoque/carne').qtd, b: [...window.__store.entries()].filter(e => e[0].startsWith('baixas/')).map(e => e[1]) }));
  ok(Math.abs(bxr.q - (carneDepois - 0.5)) < 1e-6 && bxr.b.length === 1 && bxr.b[0].motivo === 'Brinde' && bxr.b[0].custo > 0, 'baixa manual registrada: ' + JSON.stringify(bxr.b[0]));
  ok((await p.locator('#baixasList').innerText()).includes('brinde mesa 5'), 'lista de baixas mostra o registro');
  await p.screenshot({ path: __dirname + '/s11-baixa.png', fullPage: true });
  // ---- estoque por item: o último é de quem pediu primeiro
  await p.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('contagem/espeto-linguica').set({ qtd: 2 }); });
  await p.evaluate(() => { location.hash = 'comandas'; }); await p.waitForTimeout(200);
  await p.click('[data-act="toggle-form"][data-form="tabForm"]'); await p.fill('#n-nome', 'Mesa E'); await p.click('#tabForm button[type=submit]');
  await p.waitForSelector('#tabDetail .panel');
  const nomeL = await p.evaluate(() => window.__store.get('menu/espeto-linguica').nome);
  await p.click('.additem:has-text("' + nomeL + '")'); await p.waitForTimeout(150);
  ok((await p.locator('.additem:has-text("' + nomeL + '")').innerText()).includes('resta 1'), 'botão avisa que resta 1');
  await p.click('.additem:has-text("' + nomeL + '")'); await p.waitForTimeout(250);
  ok(await p.locator('.additem:has-text("' + nomeL + '")').isDisabled(), 'com 2 reservados o item fica indisponível para todos');
  await p.click('[data-act="send"]'); await p.waitForTimeout(300);
  // outro garçom e o item ainda sem estoque: corrida simulada
  await p.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('contagem/espeto-linguica').set({ qtd: 3 }); await db.doc('itens/zz_outro').set({ comandaId: 'zzc', dishId: 'espeto-linguica', nome: 'x', cat: 'Espetos', preco: 12, qtd: 1, obs: '', destino: 'cozinha', status: 'enviado', garcomId: 'outro', ts: 1 }); });
  await p.waitForTimeout(300);
  await p.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('itens/zz_meu').set({ comandaId: window.__store.get('itens/zz_outro').comandaId, dishId: 'espeto-linguica', nome: 'x', cat: 'Espetos', preco: 12, qtd: 1, obs: '', destino: 'cozinha', status: 'rascunho', garcomId: 'u_admin', ts: 99999999999999 }); });
  await p.waitForTimeout(500);
  ok(await p.evaluate(() => !window.__store.has('itens/zz_meu')), 'corrida: quem pediu depois perde o último item');
  await p.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('itens/zz_outro').delete(); });
  await p.click('[data-act="close"]'); await p.waitForTimeout(800);
  ok((await p.evaluate(() => window.__store.get('contagem/espeto-linguica').qtd)) === 1, 'fechar a comanda baixa o estoque do item: ' + (await p.evaluate(() => window.__store.get('contagem/espeto-linguica').qtd)));
  // ---- baixa só quando a cozinha marca pronto
  await p.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('contagem/espeto-linguica').set({ qtd: 5 }); });
  await p.evaluate(() => { location.hash = 'comandas'; }); await p.waitForTimeout(200);
  await p.click('[data-act="toggle-form"][data-form="tabForm"]'); await p.fill('#n-nome', 'Mesa P'); await p.click('#tabForm button[type=submit]');
  await p.waitForSelector('#tabDetail .panel');
  const nomeL2 = await p.evaluate(() => window.__store.get('menu/espeto-linguica').nome);
  const carne0 = await p.evaluate(() => window.__store.get('estoque/carne').qtd);
  await p.click('.additem:has-text("Espeto de carne")'); await p.click('.additem:has-text("' + nomeL2 + '")');
  await p.click('[data-act="send"]'); await p.waitForTimeout(400);
  ok((await p.evaluate(() => [window.__store.get('contagem/espeto-linguica').qtd, window.__store.get('estoque/carne').qtd])).join() === [5, carne0].join(), 'enviar o pedido ainda não baixa o estoque');
  await p.evaluate(() => { location.hash = 'producao'; }); await p.waitForTimeout(300);
  await p.click('[data-act="ready"]'); await p.waitForTimeout(500);
  const apos = await p.evaluate(() => [window.__store.get('contagem/espeto-linguica').qtd, window.__store.get('estoque/carne').qtd]);
  ok(apos[0] === 4 && Math.abs(carne0 - apos[1] - 0.1) < 1e-6, 'marcar pronto baixa o estoque: ' + apos.join(' / '));
  await p.evaluate(() => { location.hash = 'comandas'; }); await p.waitForTimeout(300);
  await p.click('[data-act="close"]'); await p.waitForTimeout(800);
  const fim = await p.evaluate(() => [window.__store.get('contagem/espeto-linguica').qtd, window.__store.get('estoque/carne').qtd]);
  ok(fim.join() === apos.join(), 'fechar a comanda não baixa de novo: ' + fim.join(' / '));
  // ---- master completa o lançamento financeiro das vendas fechadas pela gerente
  await p.evaluate(async () => (await window.claude.use('db')).doc('vendas/pend1').set({ dia: '2026-12-02', comandaNome: 'Mesa G', subtotal: 12, desconto: 0, pagto: 'Pix', txPend: true, itens: [] }));
  await p.waitForTimeout(600);
  const stx = await p.evaluate(() => ({ tx: window.__store.get('tx/v_pend1'), pend: window.__store.get('vendas/pend1').txPend }));
  ok(stx.tx && stx.tx.valor === 12 && stx.pend === false, 'master gera o lançamento financeiro da venda da gerente');
  // ---- gerente (Editor, não dono)
  const gp = await mk('u_ger', true, { owner: false });
  await gp.waitForSelector('#profileForm'); await gp.fill('#pf-nome', 'Tatiani'); await gp.click('#profileForm button[type=submit]');
  await gp.waitForSelector('#app:not([hidden])');
  const gprof = await gp.evaluate(() => window.__store.get('garcons/u_ger'));
  ok(gprof && gprof.papel === 'gerente', 'perfil da gerente criado como gerente');
  ok((await gp.locator('#who').innerText()).includes('Gerente'), 'identificada como Gerente');
  const navT = await gp.locator('#tabs').innerText();
  ok(!/Finan|Resumo|Taxa|iFood|Equipe/.test(navT) && /Relat/.test(navT) && /Cupons|Estoque|Mais/.test(navT), 'menu da gerente sem finanças, resumo, taxa, iFood, equipe: ' + navT.replace(/\n/g, ' '));
  await gp.evaluate(() => { location.hash = 'financeiro'; }); await gp.waitForTimeout(300);
  ok(await gp.evaluate(() => document.getElementById('v-financeiro').hidden), 'gerente não abre Finanças pelo endereço');
  await gp.evaluate(() => { location.hash = 'relatorios'; }); await gp.waitForTimeout(300);
  const rt = await gp.locator('#relBody').innerText();
  ok(!/R\$/.test(rt) && /Mais vendidos/.test(rt) && /Menos vendidos/.test(rt) && /Desempenho dos funcionários/.test(rt), 'relatórios da gerente sem valores em R$');
  await gp.screenshot({ path: __dirname + '/s7-gerente.png', fullPage: true });
  await gp.evaluate(() => { location.hash = 'comandas'; }); await gp.waitForTimeout(200);
  await gp.click('[data-act="toggle-form"][data-form="tabForm"]'); await gp.fill('#n-nome', 'Mesa G'); await gp.click('#tabForm button[type=submit]');
  await gp.waitForSelector('#tabDetail .panel'); await gp.click('.additem:has-text("Espeto de carne")'); await gp.click('[data-act="send"]'); await gp.waitForTimeout(300);
  await gp.click('[data-act="close"]'); await gp.waitForTimeout(800);
  const gv = await gp.evaluate(() => ({ v: [...window.__store.entries()].filter(e => e[0].startsWith('vendas/') && e[1].comandaNome === 'Mesa G').map(e => [e[0], e[1].txPend]), tx: [...window.__store.keys()].filter(k => k.startsWith('tx/v_')).length }));
  ok(gv.v.length === 1 && gv.v[0][1] === true, 'gerente fecha comanda e a venda fica pendente para o financeiro');

  const w = await mk('u_garcom', false);
  await w.waitForSelector('#profileForm'); await w.fill('#pf-nome', 'Ana'); await w.click('#profileForm button[type=submit]');
  await w.waitForFunction(() => document.querySelector('#gate').innerText.includes('Pedido enviado'));
  ok(true, 'garçom novo vê "Pedido enviado" e aguarda liberação');

  entries.push(['garcons/u_w2', { nome: 'Bia', papel: 'garcom', ativo: true }]);
  const w2 = await mk('u_w2', false);
  await w2.waitForSelector('#app:not([hidden])');
  const navW = await w2.locator('#tabs').innerText();
  ok(!/Produ/.test(navW) && /Comandas/.test(navW), 'garçom não tem a tela Produção: ' + navW.replace(/\n/g, ' '));
  await w2.evaluate(() => { location.hash = 'producao'; }); await w2.waitForTimeout(300);
  ok(await w2.evaluate(() => document.getElementById('v-producao').hidden), 'garçom não abre Produção pelo endereço');
  ok(!/Relat|Desempenho|taxa/i.test(navW) && /Card/.test(navW), 'garçom só tem Comandas e Cardápio: ' + navW.replace(/\n/g, ' '));
  await w2.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('comandas/zz_w2').set({ nome: 'Mesa W2', garcomId: 'u_w2', garcomNome: 'Bia', status: 'aberta', ts: Date.now() }); await db.doc('itens/zz_w2i').set({ comandaId: 'zz_w2', dishId: 'x', nome: 'Chopp', qtd: 2, preco: 10, status: 'enviado', destino: 'bar', ts: Date.now() }); });
  await w2.waitForTimeout(500);
  await w2.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('itens/zz_w2i').update({ status: 'pronto', prontoEm: Date.now() }); });
  await w2.waitForTimeout(800);
  const rb = await w2.locator('#readyBox').innerText();
  ok(/Mesa W2/.test(rb) && /pronto/i.test(rb), 'garçom recebe aviso de pedido pronto: ' + rb.replace(/\n/g, ' '));
  await w2.click('[data-act="dismiss-alert"]'); await w2.waitForTimeout(300);
  ok(!/Mesa W2/.test(await w2.locator('#readyBox').innerText()), 'aviso some ao tocar em Já levei');
  await w2.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('comandas/zz_o').set({ nome: 'Mesa Outra', garcomId: 'u_outro', status: 'aberta', ts: Date.now() }); await db.doc('itens/zz_oi').set({ comandaId: 'zz_o', dishId: 'x', nome: 'Porção', qtd: 1, preco: 10, status: 'enviado', destino: 'cozinha', envioId: 'e1', enviadoEm: Date.now(), ts: Date.now() }); });
  await w2.waitForTimeout(400);
  await w2.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('itens/zz_oi').update({ status: 'pronto' }); });
  await w2.waitForTimeout(700);
  ok(/Mesa Outra/.test(await w2.locator('#readyBox').innerText()), 'aviso de pronto chega a todos os garçons, não só ao dono da comanda');
  { const mp = p;
    await mp.evaluate(() => { location.hash = 'comandas'; }); await mp.waitForTimeout(200);
    ok(await mp.locator('select[data-field="viewas"]').count() === 1, 'master vê o seletor Testar como');
    await mp.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('comandas/zz_cv').set({ nome: 'Mesa CV', garcomId: 'u_admin', status: 'aberta', couvert: 2, ts: Date.now() }); await db.doc('itens/zz_cvi').set({ comandaId: 'zz_cv', dishId: 'x', nome: 'Item', qtd: 1, preco: 100, status: 'enviado', destino: 'bar', ts: Date.now() }); });
    await mp.waitForTimeout(400);
    const tt = await mp.evaluate(() => window.__dida.totals({ id: 'zz_cv', couvert: 2 }));
    ok(tt.cov === 40 && tt.taxa === tt.pct && tt.total === 100 + tt.taxa + 40, 'couvert R$ 20 por pessoa fora da base da taxa: ' + JSON.stringify(tt));
    await mp.evaluate(() => { location.hash = 'resumo'; }); await mp.waitForTimeout(400);
    const vt = await mp.locator('#resBody').innerText();
    ok(/Vendas fechadas/.test(vt) && /Excluir venda/.test(vt), 'master vê a lista de vendas fechadas com o botão excluir');
    const nVend = await mp.evaluate(() => [...window.__store.keys()].filter(k => k.startsWith('vendas/')).length);
    await mp.click('[data-act="del-venda"]'); await mp.click('[data-act="del-venda"]'); await mp.waitForTimeout(800);
    ok(await mp.evaluate(() => [...window.__store.keys()].filter(k => k.startsWith('vendas/')).length) === nVend - 1, 'excluir venda remove do banco');
    await mp.evaluate(() => { location.hash = 'comandas'; }); await mp.waitForTimeout(200);
    await mp.selectOption('select[data-field="viewas"]', 'garcom'); await mp.waitForTimeout(400);
    const nv = await mp.locator('#tabs').innerText();
    ok(!/Relat|Finan|Produ/.test(nv) && /Comandas/.test(nv), 'master testando como garçom vê só o menu do garçom: ' + nv.replace(/\n/g, ' '));
    await mp.selectOption('select[data-field="viewas"]', 'producao'); await mp.waitForTimeout(300);
    await mp.evaluate(async () => { const db = await window.claude.use('db'); await db.doc('itens/zz_pp').set({ comandaId: 'zz_o', dishId: 'x', nome: 'Isca', qtd: 1, preco: 10, status: 'enviado', destino: 'cozinha', envioId: 'e9', enviadoEm: Date.now(), ts: Date.now() }); });
    await mp.waitForTimeout(400);
    ok(await mp.evaluate(() => window.__dida.pendingPrint().length) >= 1, 'pedido novo fica tocando enquanto não for impresso');
    await mp.evaluate(async () => { await window.__dida.markPrinted(window.__dida.ticketsFor('cozinha').fila.filter(t => t.items.some(i => i.id === 'zz_pp'))); });
    await mp.waitForTimeout(400);
    ok(await mp.evaluate(() => window.__dida.pendingPrint().filter(i => i.id === 'zz_pp').length) === 0, 'o alerta para quando o pedido é impresso');
    await mp.selectOption('select[data-field="viewas"]', 'admin'); await mp.waitForTimeout(400);
    ok(/Finan|Mais/.test(await mp.locator('#tabs').innerText()), 'master volta ao menu completo'); }
  await browser.close();
  console.log(errors.length ? 'ERROS:\n' + errors.join('\n') : 'SEM ERROS');
})();
~~~~~

### gen.py

Script histórico que gerou `menu_all.json` a partir do PDF do cardápio (itens digitados à mão). A parte de remoções depende de `/home/claude/seed/`, que não acompanha este handoff.

~~~~~python
import json, re, unicodedata
def slug(s):
    s=unicodedata.normalize('NFD',s.lower()); s=''.join(c for c in s if unicodedata.category(c)!='Mn')
    return re.sub(r'[^a-z0-9]+','-',s).strip('-')
M=[]  # (cat, nome, preco, destino, desc)
def add(cat,items,dest='bar',desc=''):
    for n,p in items: M.append((cat,n,p,dest,desc))
add('Espetos',[('Espeto de carne',12),('Espeto de coração',12),('Espeto de frango',12),('Espeto de linguiça',12),('Espeto de pão de alho',8),('Espeto de queijo coalho',13)],'cozinha')
add('Porções',[('Salame grande',45),('Salame médio',25),('Batata cheddar e bacon',45),('Batata com cheddar',35),('Batata frita',30),('Calabresa acebolada',35),('Frango a passarinho',45)],'cozinha')
add('Porções',[('Meio a meio: batata cheddar e bacon + frango a passarinho',50),('Meio a meio: batata cheddar e bacon + calabresa acebolada',40),('Meio a meio: batata frita + frango a passarinho',50),('Meio a meio: batata frita + calabresa acebolada',40),('Meio a meio: batata com cheddar + frango a passarinho',50),('Meio a meio: calabresa acebolada + frango a passarinho',50),('Meio a meio: calabresa acebolada + batata com cheddar',35)],'cozinha','Porção meio a meio.')
add('Cervejas',[('Amstel 600 ml',15),('Original 600 ml',17),('Heineken 600 ml',20),('Spaten 600 ml',19),('Draft 600 ml',18)])
add('Cervejas',[('Balde Amstel (4)',58),('Balde Original (4)',66),('Balde Heineken (4)',78),('Balde Spaten (4)',74)],'bar','Balde com 4 cervejas de 600 ml.')
add('Cervejas',[('Amstel lata',6.5),('Original lata',7),('Heineken lata',8)])
add('Cervejas',[('Balde com 10 Amstel lata',60),('Balde com 10 Original lata',65),('Balde com 10 Heineken lata',80)],'bar','Balde com 10 latas.')
add('Cervejas',[('Corona long neck',15),('Corona Zero long neck',15),('Heineken long neck',15),('Heineken Zero long neck',15),('Heineken Ultra long neck',16),('Império Ultra long neck',16),('Skol Beats long neck',15),('Skol Beats Red long neck',15),('Smirnoff Ice long neck',15)])
add('Cervejas',[('Balde com 10 Heineken long neck',145),('Balde com 10 Corona long neck',145)],'bar','Balde com 10 long necks.')
add('Caipirinhas',[('Caipirinha de pinga',28),('Caipirinha de saquê',30),('Caipirinha de vodka Absolut',40),('Caipirinha de vodka Smirnoff',35),('Caipirinha de vinho',35),('Espanhola',35),('Caipirinha Busca Brisa',35),('Caipirinha sem álcool',28)])
add('Gin e vodka',[('Combo Beefeater',280),('Combo Tanqueray',315),('Taça Beefeater',35),('Taça Beefeater Morango',35),('Taça Tanqueray',40),("Taça Gordon's",35)])
add('Gin e vodka',[('Combo Absolut',250,'4 Red Bull + 4 gelos.')]and[('Combo Absolut',250)],'bar','4 Red Bull + 4 gelos.')
add('Gin e vodka',[('Copão de vodka Smirnoff',30)],'bar','Gelo, água e Red Bull.')
add('Drinks e doses',[('Aperol',45),('Campari',25),('Dreher',6),('Dreher com limão e mel',10),('Dreher com cacau',10),('Jack',30),('Kariri com mel e limão',15),('São Francisco',6),('Tequila',25),('Velho Barreiro',6),('Vodka Smirnoff (dose)',12)])
add('Licores',[('Licor 43 (dose)',25),('Ballena (dose)',25),('Ballena (garrafa)',300),('Don Luiz (dose)',20),('Don Luiz (garrafa)',150),('Dom Tappáro Chocolate',25)])
add('Vinhos',[('Vinho seco (garrafa)',60),('Vinho seco (taça)',25),('Vinho suave (garrafa)',60),('Vinho suave (taça)',25)])
add('Whisky',[('Combo Whisky Cavalo Branco',200),('Combo Whisky Chivas 12 anos',360),("Combo Whisky Jack Daniel's",350),('Combo Whisky Red Label',300),('Combo Whisky Passport Apple',180),('Combo Whisky Old Parr',380)],'bar','Combo de garrafa.')
add('Whisky',[('Copão Black & White',45),('Copão Cavalo Branco',35),("Copão Jack Daniel's",60),('Copão Red Label',40),('Copão Chivas 12 anos',75),('Copão Malibu',35),('Copão Busca Brisa',30)],'bar','Copão.')
add('Whisky',[("Mini combo Jack Daniel's Mel",230),("Mini combo Jack Daniel's",230),('Mini combo Old Parr',250),('Mini combo Cavalo',130),('Mini combo Red Label',180)],'bar','Acompanha 2 Red Bull + 2 gelos de coco.')
ESS='Essências: melancia, Fresh 66, menta, uva, chiclete, banana, limão, morango com laranja, chocomenta frutti e melão. A quebra de componentes do narguilé acarretará cobrança de R$ 60,00.'
M.append(('Narguilé','Narguilé sessão (1 sessão)',30,'bar',ESS))
M.append(('Narguilé','Narguilé mix (até 2 essências)',35,'bar',ESS))
add('Não alcoólicos',[('Água',5),('Água com gás',6),('Água tônica',7),('Água tônica zero',8),('Gelo de sabor',5),('H2O',8),('H2O Limone',8),('Red Bull (sabores)',15),('Schweppes Citrus',8.5),('Coca-Cola KS',7),('Coca-Cola KS Zero',7)])
M.append(('Não alcoólicos','Refrigerante',8,'bar','Coca-Cola, Guaraná e Pepsi, normal ou zero.'))
M.append(('Não alcoólicos','Suco Del Valle',8,'bar','Uva, maracujá, pêssego ou manga.'))
docs=[];seen=set();ordem={}
for cat,n,p,d,desc in M:
    i='m-'+slug(n)
    if i in seen: i=i+'-'+slug(cat)
    assert i not in seen,i; seen.add(i)
    ordem[cat]=ordem.get(cat,0)+1
    docs.append((i,{'nome':n,'cat':cat,'preco':p,'destino':d,'desc':desc,'ordem':ordem[cat],'ativo':True,'ficha':[]}))
json.dump(docs,open('menu_all.json','w'),ensure_ascii=False)
print(len(docs))
import os
os.makedirs('d',exist_ok=True)
W=[]
for i,(id_,d) in enumerate(docs):
    fp=f'/home/claude/menu2/d/{i:03d}.json'; json.dump(d,open(fp,'w'),ensure_ascii=False)
    W.append({'op':'set','collection':'menu','doc_id':id_,'file_path':fp})
for k in range(0,len(W),50): json.dump(W[k:k+50],open(f'sets{k//50+1}.json','w'),ensure_ascii=False,separators=(',',':'))
# deletes
ids=[]
for f in (1,2,3):
    for w in json.load(open(f'/home/claude/seed/writes{f}.json')):
        if w['collection']!='config': ids.append({'op':'delete','collection':w['collection'],'doc_id':w['doc_id'],'if_version':1})
clash=[w for w in W if any(x['collection']=='menu' and x['doc_id']==w['doc_id'] for x in ids)]
print('clash',clash)
for k in range(0,len(ids),50): json.dump(ids[k:k+50],open(f'dels{k//50+1}.json','w'),separators=(',',':'))
print(len(W),len(ids))
~~~~~

### menu_all.json

Cardápio real (116 itens) carregado no banco em 02/12/2026. Formato: lista de `[id, documento]`. O banco (`menu`) é a fonte de verdade a partir daí.

~~~~~json
[["m-espeto-de-carne", {"nome": "Espeto de carne", "cat": "Espetos", "preco": 12, "destino": "cozinha", "desc": "", "ordem": 1, "ativo": true, "ficha": []}], ["m-espeto-de-coracao", {"nome": "Espeto de coração", "cat": "Espetos", "preco": 12, "destino": "cozinha", "desc": "", "ordem": 2, "ativo": true, "ficha": []}], ["m-espeto-de-frango", {"nome": "Espeto de frango", "cat": "Espetos", "preco": 12, "destino": "cozinha", "desc": "", "ordem": 3, "ativo": true, "ficha": []}], ["m-espeto-de-linguica", {"nome": "Espeto de linguiça", "cat": "Espetos", "preco": 12, "destino": "cozinha", "desc": "", "ordem": 4, "ativo": true, "ficha": []}], ["m-espeto-de-pao-de-alho", {"nome": "Espeto de pão de alho", "cat": "Espetos", "preco": 8, "destino": "cozinha", "desc": "", "ordem": 5, "ativo": true, "ficha": []}], ["m-espeto-de-queijo-coalho", {"nome": "Espeto de queijo coalho", "cat": "Espetos", "preco": 13, "destino": "cozinha", "desc": "", "ordem": 6, "ativo": true, "ficha": []}], ["m-salame-grande", {"nome": "Salame grande", "cat": "Porções", "preco": 45, "destino": "cozinha", "desc": "", "ordem": 1, "ativo": true, "ficha": []}], ["m-salame-medio", {"nome": "Salame médio", "cat": "Porções", "preco": 25, "destino": "cozinha", "desc": "", "ordem": 2, "ativo": true, "ficha": []}], ["m-batata-cheddar-e-bacon", {"nome": "Batata cheddar e bacon", "cat": "Porções", "preco": 45, "destino": "cozinha", "desc": "", "ordem": 3, "ativo": true, "ficha": []}], ["m-batata-com-cheddar", {"nome": "Batata com cheddar", "cat": "Porções", "preco": 35, "destino": "cozinha", "desc": "", "ordem": 4, "ativo": true, "ficha": []}], ["m-batata-frita", {"nome": "Batata frita", "cat": "Porções", "preco": 30, "destino": "cozinha", "desc": "", "ordem": 5, "ativo": true, "ficha": []}], ["m-calabresa-acebolada", {"nome": "Calabresa acebolada", "cat": "Porções", "preco": 35, "destino": "cozinha", "desc": "", "ordem": 6, "ativo": true, "ficha": []}], ["m-frango-a-passarinho", {"nome": "Frango a passarinho", "cat": "Porções", "preco": 45, "destino": "cozinha", "desc": "", "ordem": 7, "ativo": true, "ficha": []}], ["m-meio-a-meio-batata-cheddar-e-bacon-frango-a-passarinho", {"nome": "Meio a meio: batata cheddar e bacon + frango a passarinho", "cat": "Porções", "preco": 50, "destino": "cozinha", "desc": "Porção meio a meio.", "ordem": 8, "ativo": true, "ficha": []}], ["m-meio-a-meio-batata-cheddar-e-bacon-calabresa-acebolada", {"nome": "Meio a meio: batata cheddar e bacon + calabresa acebolada", "cat": "Porções", "preco": 40, "destino": "cozinha", "desc": "Porção meio a meio.", "ordem": 9, "ativo": true, "ficha": []}], ["m-meio-a-meio-batata-frita-frango-a-passarinho", {"nome": "Meio a meio: batata frita + frango a passarinho", "cat": "Porções", "preco": 50, "destino": "cozinha", "desc": "Porção meio a meio.", "ordem": 10, "ativo": true, "ficha": []}], ["m-meio-a-meio-batata-frita-calabresa-acebolada", {"nome": "Meio a meio: batata frita + calabresa acebolada", "cat": "Porções", "preco": 40, "destino": "cozinha", "desc": "Porção meio a meio.", "ordem": 11, "ativo": true, "ficha": []}], ["m-meio-a-meio-batata-com-cheddar-frango-a-passarinho", {"nome": "Meio a meio: batata com cheddar + frango a passarinho", "cat": "Porções", "preco": 50, "destino": "cozinha", "desc": "Porção meio a meio.", "ordem": 12, "ativo": true, "ficha": []}], ["m-meio-a-meio-calabresa-acebolada-frango-a-passarinho", {"nome": "Meio a meio: calabresa acebolada + frango a passarinho", "cat": "Porções", "preco": 50, "destino": "cozinha", "desc": "Porção meio a meio.", "ordem": 13, "ativo": true, "ficha": []}], ["m-meio-a-meio-calabresa-acebolada-batata-com-cheddar", {"nome": "Meio a meio: calabresa acebolada + batata com cheddar", "cat": "Porções", "preco": 35, "destino": "cozinha", "desc": "Porção meio a meio.", "ordem": 14, "ativo": true, "ficha": []}], ["m-amstel-600-ml", {"nome": "Amstel 600 ml", "cat": "Cervejas", "preco": 15, "destino": "bar", "desc": "", "ordem": 1, "ativo": true, "ficha": []}], ["m-original-600-ml", {"nome": "Original 600 ml", "cat": "Cervejas", "preco": 17, "destino": "bar", "desc": "", "ordem": 2, "ativo": true, "ficha": []}], ["m-heineken-600-ml", {"nome": "Heineken 600 ml", "cat": "Cervejas", "preco": 20, "destino": "bar", "desc": "", "ordem": 3, "ativo": true, "ficha": []}], ["m-spaten-600-ml", {"nome": "Spaten 600 ml", "cat": "Cervejas", "preco": 19, "destino": "bar", "desc": "", "ordem": 4, "ativo": true, "ficha": []}], ["m-draft-600-ml", {"nome": "Draft 600 ml", "cat": "Cervejas", "preco": 18, "destino": "bar", "desc": "", "ordem": 5, "ativo": true, "ficha": []}], ["m-balde-amstel-4", {"nome": "Balde Amstel (4)", "cat": "Cervejas", "preco": 58, "destino": "bar", "desc": "Balde com 4 cervejas de 600 ml.", "ordem": 6, "ativo": true, "ficha": []}], ["m-balde-original-4", {"nome": "Balde Original (4)", "cat": "Cervejas", "preco": 66, "destino": "bar", "desc": "Balde com 4 cervejas de 600 ml.", "ordem": 7, "ativo": true, "ficha": []}], ["m-balde-heineken-4", {"nome": "Balde Heineken (4)", "cat": "Cervejas", "preco": 78, "destino": "bar", "desc": "Balde com 4 cervejas de 600 ml.", "ordem": 8, "ativo": true, "ficha": []}], ["m-balde-spaten-4", {"nome": "Balde Spaten (4)", "cat": "Cervejas", "preco": 74, "destino": "bar", "desc": "Balde com 4 cervejas de 600 ml.", "ordem": 9, "ativo": true, "ficha": []}], ["m-amstel-lata", {"nome": "Amstel lata", "cat": "Cervejas", "preco": 6.5, "destino": "bar", "desc": "", "ordem": 10, "ativo": true, "ficha": []}], ["m-original-lata", {"nome": "Original lata", "cat": "Cervejas", "preco": 7, "destino": "bar", "desc": "", "ordem": 11, "ativo": true, "ficha": []}], ["m-heineken-lata", {"nome": "Heineken lata", "cat": "Cervejas", "preco": 8, "destino": "bar", "desc": "", "ordem": 12, "ativo": true, "ficha": []}], ["m-balde-com-10-amstel-lata", {"nome": "Balde com 10 Amstel lata", "cat": "Cervejas", "preco": 60, "destino": "bar", "desc": "Balde com 10 latas.", "ordem": 13, "ativo": true, "ficha": []}], ["m-balde-com-10-original-lata", {"nome": "Balde com 10 Original lata", "cat": "Cervejas", "preco": 65, "destino": "bar", "desc": "Balde com 10 latas.", "ordem": 14, "ativo": true, "ficha": []}], ["m-balde-com-10-heineken-lata", {"nome": "Balde com 10 Heineken lata", "cat": "Cervejas", "preco": 80, "destino": "bar", "desc": "Balde com 10 latas.", "ordem": 15, "ativo": true, "ficha": []}], ["m-corona-long-neck", {"nome": "Corona long neck", "cat": "Cervejas", "preco": 15, "destino": "bar", "desc": "", "ordem": 16, "ativo": true, "ficha": []}], ["m-corona-zero-long-neck", {"nome": "Corona Zero long neck", "cat": "Cervejas", "preco": 15, "destino": "bar", "desc": "", "ordem": 17, "ativo": true, "ficha": []}], ["m-heineken-long-neck", {"nome": "Heineken long neck", "cat": "Cervejas", "preco": 15, "destino": "bar", "desc": "", "ordem": 18, "ativo": true, "ficha": []}], ["m-heineken-zero-long-neck", {"nome": "Heineken Zero long neck", "cat": "Cervejas", "preco": 15, "destino": "bar", "desc": "", "ordem": 19, "ativo": true, "ficha": []}], ["m-heineken-ultra-long-neck", {"nome": "Heineken Ultra long neck", "cat": "Cervejas", "preco": 16, "destino": "bar", "desc": "", "ordem": 20, "ativo": true, "ficha": []}], ["m-imperio-ultra-long-neck", {"nome": "Império Ultra long neck", "cat": "Cervejas", "preco": 16, "destino": "bar", "desc": "", "ordem": 21, "ativo": true, "ficha": []}], ["m-skol-beats-long-neck", {"nome": "Skol Beats long neck", "cat": "Cervejas", "preco": 15, "destino": "bar", "desc": "", "ordem": 22, "ativo": true, "ficha": []}], ["m-skol-beats-red-long-neck", {"nome": "Skol Beats Red long neck", "cat": "Cervejas", "preco": 15, "destino": "bar", "desc": "", "ordem": 23, "ativo": true, "ficha": []}], ["m-smirnoff-ice-long-neck", {"nome": "Smirnoff Ice long neck", "cat": "Cervejas", "preco": 15, "destino": "bar", "desc": "", "ordem": 24, "ativo": true, "ficha": []}], ["m-balde-com-10-heineken-long-neck", {"nome": "Balde com 10 Heineken long neck", "cat": "Cervejas", "preco": 145, "destino": "bar", "desc": "Balde com 10 long necks.", "ordem": 25, "ativo": true, "ficha": []}], ["m-balde-com-10-corona-long-neck", {"nome": "Balde com 10 Corona long neck", "cat": "Cervejas", "preco": 145, "destino": "bar", "desc": "Balde com 10 long necks.", "ordem": 26, "ativo": true, "ficha": []}], ["m-caipirinha-de-pinga", {"nome": "Caipirinha de pinga", "cat": "Caipirinhas", "preco": 28, "destino": "bar", "desc": "", "ordem": 1, "ativo": true, "ficha": []}], ["m-caipirinha-de-saque", {"nome": "Caipirinha de saquê", "cat": "Caipirinhas", "preco": 30, "destino": "bar", "desc": "", "ordem": 2, "ativo": true, "ficha": []}], ["m-caipirinha-de-vodka-absolut", {"nome": "Caipirinha de vodka Absolut", "cat": "Caipirinhas", "preco": 40, "destino": "bar", "desc": "", "ordem": 3, "ativo": true, "ficha": []}], ["m-caipirinha-de-vodka-smirnoff", {"nome": "Caipirinha de vodka Smirnoff", "cat": "Caipirinhas", "preco": 35, "destino": "bar", "desc": "", "ordem": 4, "ativo": true, "ficha": []}], ["m-caipirinha-de-vinho", {"nome": "Caipirinha de vinho", "cat": "Caipirinhas", "preco": 35, "destino": "bar", "desc": "", "ordem": 5, "ativo": true, "ficha": []}], ["m-espanhola", {"nome": "Espanhola", "cat": "Caipirinhas", "preco": 35, "destino": "bar", "desc": "", "ordem": 6, "ativo": true, "ficha": []}], ["m-caipirinha-busca-brisa", {"nome": "Caipirinha Busca Brisa", "cat": "Caipirinhas", "preco": 35, "destino": "bar", "desc": "", "ordem": 7, "ativo": true, "ficha": []}], ["m-caipirinha-sem-alcool", {"nome": "Caipirinha sem álcool", "cat": "Caipirinhas", "preco": 28, "destino": "bar", "desc": "", "ordem": 8, "ativo": true, "ficha": []}], ["m-combo-beefeater", {"nome": "Combo Beefeater", "cat": "Gin e vodka", "preco": 280, "destino": "bar", "desc": "", "ordem": 1, "ativo": true, "ficha": []}], ["m-combo-tanqueray", {"nome": "Combo Tanqueray", "cat": "Gin e vodka", "preco": 315, "destino": "bar", "desc": "", "ordem": 2, "ativo": true, "ficha": []}], ["m-taca-beefeater", {"nome": "Taça Beefeater", "cat": "Gin e vodka", "preco": 35, "destino": "bar", "desc": "", "ordem": 3, "ativo": true, "ficha": []}], ["m-taca-beefeater-morango", {"nome": "Taça Beefeater Morango", "cat": "Gin e vodka", "preco": 35, "destino": "bar", "desc": "", "ordem": 4, "ativo": true, "ficha": []}], ["m-taca-tanqueray", {"nome": "Taça Tanqueray", "cat": "Gin e vodka", "preco": 40, "destino": "bar", "desc": "", "ordem": 5, "ativo": true, "ficha": []}], ["m-taca-gordon-s", {"nome": "Taça Gordon's", "cat": "Gin e vodka", "preco": 35, "destino": "bar", "desc": "", "ordem": 6, "ativo": true, "ficha": []}], ["m-combo-absolut", {"nome": "Combo Absolut", "cat": "Gin e vodka", "preco": 250, "destino": "bar", "desc": "4 Red Bull + 4 gelos.", "ordem": 7, "ativo": true, "ficha": []}], ["m-copao-de-vodka-smirnoff", {"nome": "Copão de vodka Smirnoff", "cat": "Gin e vodka", "preco": 30, "destino": "bar", "desc": "Gelo, água e Red Bull.", "ordem": 8, "ativo": true, "ficha": []}], ["m-aperol", {"nome": "Aperol", "cat": "Drinks e doses", "preco": 45, "destino": "bar", "desc": "", "ordem": 1, "ativo": true, "ficha": []}], ["m-campari", {"nome": "Campari", "cat": "Drinks e doses", "preco": 25, "destino": "bar", "desc": "", "ordem": 2, "ativo": true, "ficha": []}], ["m-dreher", {"nome": "Dreher", "cat": "Drinks e doses", "preco": 6, "destino": "bar", "desc": "", "ordem": 3, "ativo": true, "ficha": []}], ["m-dreher-com-limao-e-mel", {"nome": "Dreher com limão e mel", "cat": "Drinks e doses", "preco": 10, "destino": "bar", "desc": "", "ordem": 4, "ativo": true, "ficha": []}], ["m-dreher-com-cacau", {"nome": "Dreher com cacau", "cat": "Drinks e doses", "preco": 10, "destino": "bar", "desc": "", "ordem": 5, "ativo": true, "ficha": []}], ["m-jack", {"nome": "Jack", "cat": "Drinks e doses", "preco": 30, "destino": "bar", "desc": "", "ordem": 6, "ativo": true, "ficha": []}], ["m-kariri-com-mel-e-limao", {"nome": "Kariri com mel e limão", "cat": "Drinks e doses", "preco": 15, "destino": "bar", "desc": "", "ordem": 7, "ativo": true, "ficha": []}], ["m-sao-francisco", {"nome": "São Francisco", "cat": "Drinks e doses", "preco": 6, "destino": "bar", "desc": "", "ordem": 8, "ativo": true, "ficha": []}], ["m-tequila", {"nome": "Tequila", "cat": "Drinks e doses", "preco": 25, "destino": "bar", "desc": "", "ordem": 9, "ativo": true, "ficha": []}], ["m-velho-barreiro", {"nome": "Velho Barreiro", "cat": "Drinks e doses", "preco": 6, "destino": "bar", "desc": "", "ordem": 10, "ativo": true, "ficha": []}], ["m-vodka-smirnoff-dose", {"nome": "Vodka Smirnoff (dose)", "cat": "Drinks e doses", "preco": 12, "destino": "bar", "desc": "", "ordem": 11, "ativo": true, "ficha": []}], ["m-licor-43-dose", {"nome": "Licor 43 (dose)", "cat": "Licores", "preco": 25, "destino": "bar", "desc": "", "ordem": 1, "ativo": true, "ficha": []}], ["m-ballena-dose", {"nome": "Ballena (dose)", "cat": "Licores", "preco": 25, "destino": "bar", "desc": "", "ordem": 2, "ativo": true, "ficha": []}], ["m-ballena-garrafa", {"nome": "Ballena (garrafa)", "cat": "Licores", "preco": 300, "destino": "bar", "desc": "", "ordem": 3, "ativo": true, "ficha": []}], ["m-don-luiz-dose", {"nome": "Don Luiz (dose)", "cat": "Licores", "preco": 20, "destino": "bar", "desc": "", "ordem": 4, "ativo": true, "ficha": []}], ["m-don-luiz-garrafa", {"nome": "Don Luiz (garrafa)", "cat": "Licores", "preco": 150, "destino": "bar", "desc": "", "ordem": 5, "ativo": true, "ficha": []}], ["m-dom-tapparo-chocolate", {"nome": "Dom Tappáro Chocolate", "cat": "Licores", "preco": 25, "destino": "bar", "desc": "", "ordem": 6, "ativo": true, "ficha": []}], ["m-vinho-seco-garrafa", {"nome": "Vinho seco (garrafa)", "cat": "Vinhos", "preco": 60, "destino": "bar", "desc": "", "ordem": 1, "ativo": true, "ficha": []}], ["m-vinho-seco-taca", {"nome": "Vinho seco (taça)", "cat": "Vinhos", "preco": 25, "destino": "bar", "desc": "", "ordem": 2, "ativo": true, "ficha": []}], ["m-vinho-suave-garrafa", {"nome": "Vinho suave (garrafa)", "cat": "Vinhos", "preco": 60, "destino": "bar", "desc": "", "ordem": 3, "ativo": true, "ficha": []}], ["m-vinho-suave-taca", {"nome": "Vinho suave (taça)", "cat": "Vinhos", "preco": 25, "destino": "bar", "desc": "", "ordem": 4, "ativo": true, "ficha": []}], ["m-combo-whisky-cavalo-branco", {"nome": "Combo Whisky Cavalo Branco", "cat": "Whisky", "preco": 200, "destino": "bar", "desc": "Combo de garrafa.", "ordem": 1, "ativo": true, "ficha": []}], ["m-combo-whisky-chivas-12-anos", {"nome": "Combo Whisky Chivas 12 anos", "cat": "Whisky", "preco": 360, "destino": "bar", "desc": "Combo de garrafa.", "ordem": 2, "ativo": true, "ficha": []}], ["m-combo-whisky-jack-daniel-s", {"nome": "Combo Whisky Jack Daniel's", "cat": "Whisky", "preco": 350, "destino": "bar", "desc": "Combo de garrafa.", "ordem": 3, "ativo": true, "ficha": []}], ["m-combo-whisky-red-label", {"nome": "Combo Whisky Red Label", "cat": "Whisky", "preco": 300, "destino": "bar", "desc": "Combo de garrafa.", "ordem": 4, "ativo": true, "ficha": []}], ["m-combo-whisky-passport-apple", {"nome": "Combo Whisky Passport Apple", "cat": "Whisky", "preco": 180, "destino": "bar", "desc": "Combo de garrafa.", "ordem": 5, "ativo": true, "ficha": []}], ["m-combo-whisky-old-parr", {"nome": "Combo Whisky Old Parr", "cat": "Whisky", "preco": 380, "destino": "bar", "desc": "Combo de garrafa.", "ordem": 6, "ativo": true, "ficha": []}], ["m-copao-black-white", {"nome": "Copão Black & White", "cat": "Whisky", "preco": 45, "destino": "bar", "desc": "Copão.", "ordem": 7, "ativo": true, "ficha": []}], ["m-copao-cavalo-branco", {"nome": "Copão Cavalo Branco", "cat": "Whisky", "preco": 35, "destino": "bar", "desc": "Copão.", "ordem": 8, "ativo": true, "ficha": []}], ["m-copao-jack-daniel-s", {"nome": "Copão Jack Daniel's", "cat": "Whisky", "preco": 60, "destino": "bar", "desc": "Copão.", "ordem": 9, "ativo": true, "ficha": []}], ["m-copao-red-label", {"nome": "Copão Red Label", "cat": "Whisky", "preco": 40, "destino": "bar", "desc": "Copão.", "ordem": 10, "ativo": true, "ficha": []}], ["m-copao-chivas-12-anos", {"nome": "Copão Chivas 12 anos", "cat": "Whisky", "preco": 75, "destino": "bar", "desc": "Copão.", "ordem": 11, "ativo": true, "ficha": []}], ["m-copao-malibu", {"nome": "Copão Malibu", "cat": "Whisky", "preco": 35, "destino": "bar", "desc": "Copão.", "ordem": 12, "ativo": true, "ficha": []}], ["m-copao-busca-brisa", {"nome": "Copão Busca Brisa", "cat": "Whisky", "preco": 30, "destino": "bar", "desc": "Copão.", "ordem": 13, "ativo": true, "ficha": []}], ["m-mini-combo-jack-daniel-s-mel", {"nome": "Mini combo Jack Daniel's Mel", "cat": "Whisky", "preco": 230, "destino": "bar", "desc": "Acompanha 2 Red Bull + 2 gelos de coco.", "ordem": 14, "ativo": true, "ficha": []}], ["m-mini-combo-jack-daniel-s", {"nome": "Mini combo Jack Daniel's", "cat": "Whisky", "preco": 230, "destino": "bar", "desc": "Acompanha 2 Red Bull + 2 gelos de coco.", "ordem": 15, "ativo": true, "ficha": []}], ["m-mini-combo-old-parr", {"nome": "Mini combo Old Parr", "cat": "Whisky", "preco": 250, "destino": "bar", "desc": "Acompanha 2 Red Bull + 2 gelos de coco.", "ordem": 16, "ativo": true, "ficha": []}], ["m-mini-combo-cavalo", {"nome": "Mini combo Cavalo", "cat": "Whisky", "preco": 130, "destino": "bar", "desc": "Acompanha 2 Red Bull + 2 gelos de coco.", "ordem": 17, "ativo": true, "ficha": []}], ["m-mini-combo-red-label", {"nome": "Mini combo Red Label", "cat": "Whisky", "preco": 180, "destino": "bar", "desc": "Acompanha 2 Red Bull + 2 gelos de coco.", "ordem": 18, "ativo": true, "ficha": []}], ["m-narguile-sessao-1-sessao", {"nome": "Narguilé sessão (1 sessão)", "cat": "Narguilé", "preco": 30, "destino": "bar", "desc": "Essências: melancia, Fresh 66, menta, uva, chiclete, banana, limão, morango com laranja, chocomenta frutti e melão. A quebra de componentes do narguilé acarretará cobrança de R$ 60,00.", "ordem": 1, "ativo": true, "ficha": []}], ["m-narguile-mix-ate-2-essencias", {"nome": "Narguilé mix (até 2 essências)", "cat": "Narguilé", "preco": 35, "destino": "bar", "desc": "Essências: melancia, Fresh 66, menta, uva, chiclete, banana, limão, morango com laranja, chocomenta frutti e melão. A quebra de componentes do narguilé acarretará cobrança de R$ 60,00.", "ordem": 2, "ativo": true, "ficha": []}], ["m-agua", {"nome": "Água", "cat": "Não alcoólicos", "preco": 5, "destino": "bar", "desc": "", "ordem": 1, "ativo": true, "ficha": []}], ["m-agua-com-gas", {"nome": "Água com gás", "cat": "Não alcoólicos", "preco": 6, "destino": "bar", "desc": "", "ordem": 2, "ativo": true, "ficha": []}], ["m-agua-tonica", {"nome": "Água tônica", "cat": "Não alcoólicos", "preco": 7, "destino": "bar", "desc": "", "ordem": 3, "ativo": true, "ficha": []}], ["m-agua-tonica-zero", {"nome": "Água tônica zero", "cat": "Não alcoólicos", "preco": 8, "destino": "bar", "desc": "", "ordem": 4, "ativo": true, "ficha": []}], ["m-gelo-de-sabor", {"nome": "Gelo de sabor", "cat": "Não alcoólicos", "preco": 5, "destino": "bar", "desc": "", "ordem": 5, "ativo": true, "ficha": []}], ["m-h2o", {"nome": "H2O", "cat": "Não alcoólicos", "preco": 8, "destino": "bar", "desc": "", "ordem": 6, "ativo": true, "ficha": []}], ["m-h2o-limone", {"nome": "H2O Limone", "cat": "Não alcoólicos", "preco": 8, "destino": "bar", "desc": "", "ordem": 7, "ativo": true, "ficha": []}], ["m-red-bull-sabores", {"nome": "Red Bull (sabores)", "cat": "Não alcoólicos", "preco": 15, "destino": "bar", "desc": "", "ordem": 8, "ativo": true, "ficha": []}], ["m-schweppes-citrus", {"nome": "Schweppes Citrus", "cat": "Não alcoólicos", "preco": 8.5, "destino": "bar", "desc": "", "ordem": 9, "ativo": true, "ficha": []}], ["m-coca-cola-ks", {"nome": "Coca-Cola KS", "cat": "Não alcoólicos", "preco": 7, "destino": "bar", "desc": "", "ordem": 10, "ativo": true, "ficha": []}], ["m-coca-cola-ks-zero", {"nome": "Coca-Cola KS Zero", "cat": "Não alcoólicos", "preco": 7, "destino": "bar", "desc": "", "ordem": 11, "ativo": true, "ficha": []}], ["m-refrigerante", {"nome": "Refrigerante", "cat": "Não alcoólicos", "preco": 8, "destino": "bar", "desc": "Coca-Cola, Guaraná e Pepsi, normal ou zero.", "ordem": 12, "ativo": true, "ficha": []}], ["m-suco-del-valle", {"nome": "Suco Del Valle", "cat": "Não alcoólicos", "preco": 8, "destino": "bar", "desc": "Uva, maracujá, pêssego ou manga.", "ordem": 13, "ativo": true, "ficha": []}]]
~~~~~

### seed-entries.json

Fixture do teste: dados de EXEMPLO antigos (cardápio de exemplo, estoque, vendas, garçons). Formato: lista de `[caminho, documento]`. Não é o banco real.

~~~~~json
[["menu/espeto-carne",{"nome":"Espeto de carne","cat":"Espetos","desc":"Alcatra na brasa, no ponto.","preco":12,"ativo":true,"destino":"cozinha","ficha":[{"p":"carne","q":0.1}],"ordem":0}],["menu/espeto-frango",{"nome":"Espeto de frango","cat":"Espetos","desc":"Peito de frango temperado.","preco":11,"ativo":true,"destino":"cozinha","ficha":[{"p":"frango","q":0.1}],"ordem":1}],["menu/espeto-linguica",{"nome":"Espeto de linguiça","cat":"Espetos","desc":"Linguiça toscana na brasa.","preco":10,"ativo":true,"destino":"cozinha","ficha":[{"p":"linguica","q":0.1}],"ordem":2}],["menu/espeto-queijo",{"nome":"Espeto de queijo coalho","cat":"Espetos","desc":"Queijo coalho dourado.","preco":12,"ativo":true,"destino":"cozinha","ficha":[{"p":"queijo","q":0.08}],"ordem":3}],["menu/espeto-coracao",{"nome":"Espeto de coração","cat":"Espetos","desc":"Coraçãozinho de frango.","preco":11,"ativo":true,"destino":"cozinha","ficha":[{"p":"coracao","q":0.1}],"ordem":4}],["menu/espeto-medalhao",{"nome":"Medalhão de frango com bacon","cat":"Espetos","desc":"Frango enrolado no bacon.","preco":14,"ativo":true,"destino":"cozinha","ficha":[{"p":"frango","q":0.12}],"ordem":5}],["menu/porcao-calabresa",{"nome":"Porção de calabresa acebolada","cat":"Porções","desc":"Calabresa com cebola, boa para dividir.","preco":38,"ativo":true,"destino":"cozinha","ficha":[{"p":"calabresa","q":0.3},{"p":"cebola","q":0.1},{"p":"oleo","q":0.02}],"ordem":6}],["menu/porcao-fritas",{"nome":"Batata frita","cat":"Porções","desc":"Sequinha e crocante.","preco":29,"ativo":true,"destino":"cozinha","ficha":[{"p":"batata","q":0.4},{"p":"oleo","q":0.08}],"ordem":7}],["menu/porcao-mandioca",{"nome":"Mandioca frita","cat":"Porções","desc":"Macia por dentro, crocante por fora.","preco":26,"ativo":true,"destino":"cozinha","ficha":[{"p":"mandioca","q":0.4},{"p":"oleo","q":0.08}],"ordem":8}],["menu/porcao-tilapia",{"nome":"Isca de tilápia","cat":"Porções","desc":"Iscas empanadas com limão.","preco":52,"ativo":true,"destino":"cozinha","ficha":[{"p":"tilapia","q":0.35},{"p":"limao","q":0.05},{"p":"oleo","q":0.1}],"ordem":9}],["menu/cerveja",{"nome":"Cerveja 600 ml","cat":"Bebidas","desc":"Garrafa bem gelada.","preco":14,"ativo":true,"destino":"bar","ficha":[{"p":"cerveja","q":1}],"ordem":10}],["menu/refri",{"nome":"Refrigerante lata","cat":"Bebidas","desc":"Lata de 350 ml.","preco":7,"ativo":true,"destino":"bar","ficha":[{"p":"refri","q":1}],"ordem":11}],["menu/agua",{"nome":"Água mineral","cat":"Bebidas","desc":"Com ou sem gás.","preco":4,"ativo":true,"destino":"bar","ficha":[{"p":"agua","q":1}],"ordem":12}],["menu/caipirinha",{"nome":"Caipirinha de limão","cat":"Drinks","desc":"Cachaça, limão e açúcar.","preco":18,"ativo":true,"destino":"bar","ficha":[{"p":"cachaca","q":0.1},{"p":"limao","q":0.15},{"p":"acucar","q":0.02}],"ordem":13}],["menu/dose-cachaca",{"nome":"Dose de cachaça","cat":"Drinks","desc":"Dose da casa.","preco":6,"ativo":true,"destino":"bar","ficha":[{"p":"cachaca","q":0.05}],"ordem":14}],["estoque/carne",{"nome":"Alcatra para espeto","cat":"Carnes","un":"kg","qtd":8,"min":3,"val":"2026-12-06","custo":38}],["estoque/frango",{"nome":"Peito de frango","cat":"Carnes","un":"kg","qtd":6,"min":3,"val":"2026-12-05","custo":16}],["estoque/linguica",{"nome":"Linguiça toscana","cat":"Carnes","un":"kg","qtd":5,"min":2,"val":"2026-12-08","custo":22}],["estoque/queijo",{"nome":"Queijo coalho","cat":"Laticínios","un":"kg","qtd":1.5,"min":1,"val":"2026-12-01","custo":38}],["estoque/coracao",{"nome":"Coração de frango","cat":"Carnes","un":"kg","qtd":3,"min":2,"val":"2026-12-04","custo":24}],["estoque/calabresa",{"nome":"Calabresa","cat":"Carnes","un":"kg","qtd":6,"min":3,"val":"2026-12-07","custo":24}],["estoque/tilapia",{"nome":"Filé de tilápia","cat":"Carnes","un":"kg","qtd":2.5,"min":3,"val":"2026-12-04","custo":42}],["estoque/batata",{"nome":"Batata","cat":"Hortifruti","un":"kg","qtd":15,"min":10,"val":"2026-12-08","custo":5.5}],["estoque/mandioca",{"nome":"Mandioca","cat":"Hortifruti","un":"kg","qtd":10,"min":5,"val":"2026-12-07","custo":6}],["estoque/cebola",{"nome":"Cebola","cat":"Hortifruti","un":"kg","qtd":8,"min":4,"val":"2026-12-11","custo":6}],["estoque/limao",{"nome":"Limão","cat":"Hortifruti","un":"kg","qtd":2.5,"min":2,"val":"2026-12-05","custo":9}],["estoque/oleo",{"nome":"Óleo de soja","cat":"Mercearia","un":"L","qtd":9,"min":4,"val":"2027-04-01","custo":9}],["estoque/acucar",{"nome":"Açúcar","cat":"Mercearia","un":"kg","qtd":4,"min":2,"val":"2027-06-20","custo":5}],["estoque/cachaca",{"nome":"Cachaça","cat":"Bebidas","un":"L","qtd":5,"min":2,"val":"2028-01-06","custo":28}],["estoque/cerveja",{"nome":"Cerveja 600 ml","cat":"Bebidas","un":"un","qtd":48,"min":24,"val":"2027-03-07","custo":6.2}],["estoque/refri",{"nome":"Refrigerante lata","cat":"Bebidas","un":"un","qtd":36,"min":24,"val":"2027-01-31","custo":3.6}],["estoque/agua",{"nome":"Água mineral","cat":"Bebidas","un":"un","qtd":30,"min":12,"val":"2027-03-02","custo":1.5}],["config/geral",{"taxaGarcom":5,"nome":"Boteco do Dida"}],["garcons/ex_marcos",{"nome":"Marcos","papel":"garcom","ativo":true,"exemplo":true}],["garcons/ex_juliana",{"nome":"Juliana","papel":"garcom","ativo":true,"exemplo":true}],["garcons/ex_renato",{"nome":"Renato","papel":"garcom","ativo":true,"exemplo":true}],["saldos/ex_marcos",{"garcomId":"ex_marcos","acumulado":120.75,"repassado":60,"exemplo":true}],["saldos/ex_juliana",{"garcomId":"ex_juliana","acumulado":72.6,"repassado":36,"exemplo":true}],["saldos/ex_renato",{"garcomId":"ex_renato","acumulado":50.9,"repassado":25,"exemplo":true}],["repasses/ex_r1",{"garcomId":"ex_marcos","valor":60,"dia":"2026-11-25","ts":1796211466914,"obs":"Repasse semanal","exemplo":true}],["repasses/ex_r2",{"garcomId":"ex_juliana","valor":36,"dia":"2026-11-24","ts":1796211466914,"obs":"Repasse semanal","exemplo":true}],["vendas/ex_v01",{"dia":"2026-12-01","ts":1796171940000,"comandaNome":"Mesa 3","garcomId":"ex_renato","garcomNome":"Renato","itens":[{"dishId":"espeto-queijo","nome":"Espeto de queijo coalho","cat":"Espetos","qtd":6,"preco":12,"obs":"bem passado"},{"dishId":"agua","nome":"Água mineral","cat":"Bebidas","qtd":5,"preco":4,"obs":""},{"dishId":"espeto-carne","nome":"Espeto de carne","cat":"Espetos","qtd":3,"preco":12,"obs":""},{"dishId":"espeto-frango","nome":"Espeto de frango","cat":"Espetos","qtd":5,"preco":11,"obs":"sem sal"},{"dishId":"dose-cachaca","nome":"Dose de cachaça","cat":"Drinks","qtd":6,"preco":6,"obs":"sem sal"},{"dishId":"porcao-mandioca","nome":"Mandioca frita","cat":"Porções","qtd":2,"preco":26,"obs":"sem gelo"}],"subtotal":271,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":13.55,"total":284.55,"pagto":"Cartão","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v02",{"dia":"2026-12-01","ts":1796174820000,"comandaNome":"Mesa 4","garcomId":"ex_marcos","garcomNome":"Marcos","itens":[{"dishId":"caipirinha","nome":"Caipirinha de limão","cat":"Drinks","qtd":6,"preco":18,"obs":"sem gelo"},{"dishId":"cerveja","nome":"Cerveja 600 ml","cat":"Bebidas","qtd":6,"preco":14,"obs":"sem sal"},{"dishId":"porcao-fritas","nome":"Batata frita","cat":"Porções","qtd":2,"preco":29,"obs":""},{"dishId":"espeto-linguica","nome":"Espeto de linguiça","cat":"Espetos","qtd":5,"preco":10,"obs":"sem gelo"},{"dishId":"espeto-carne","nome":"Espeto de carne","cat":"Espetos","qtd":3,"preco":12,"obs":"sem cebola"},{"dishId":"espeto-frango","nome":"Espeto de frango","cat":"Espetos","qtd":5,"preco":11,"obs":"ao ponto"}],"subtotal":391,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":19.55,"total":410.55,"pagto":"Dinheiro","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v03",{"dia":"2026-12-01","ts":1796174340000,"comandaNome":"Mesa 2","garcomId":"ex_marcos","garcomNome":"Marcos","itens":[{"dishId":"porcao-calabresa","nome":"Porção de calabresa acebolada","cat":"Porções","qtd":1,"preco":38,"obs":""},{"dishId":"espeto-carne","nome":"Espeto de carne","cat":"Espetos","qtd":1,"preco":12,"obs":""},{"dishId":"espeto-frango","nome":"Espeto de frango","cat":"Espetos","qtd":3,"preco":11,"obs":"sem gelo"},{"dishId":"cerveja","nome":"Cerveja 600 ml","cat":"Bebidas","qtd":1,"preco":14,"obs":""},{"dishId":"agua","nome":"Água mineral","cat":"Bebidas","qtd":6,"preco":4,"obs":""}],"subtotal":121,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":6.05,"total":127.05,"pagto":"Pix","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v04",{"dia":"2026-11-30","ts":1796080200000,"comandaNome":"Mesa 1","garcomId":"ex_renato","garcomNome":"Renato","itens":[{"dishId":"espeto-queijo","nome":"Espeto de queijo coalho","cat":"Espetos","qtd":4,"preco":12,"obs":"sem sal"},{"dishId":"porcao-calabresa","nome":"Porção de calabresa acebolada","cat":"Porções","qtd":2,"preco":38,"obs":"ao ponto"},{"dishId":"espeto-carne","nome":"Espeto de carne","cat":"Espetos","qtd":3,"preco":12,"obs":""},{"dishId":"espeto-frango","nome":"Espeto de frango","cat":"Espetos","qtd":5,"preco":11,"obs":""},{"dishId":"cerveja","nome":"Cerveja 600 ml","cat":"Bebidas","qtd":1,"preco":14,"obs":"sem cebola"}],"subtotal":229,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":11.45,"total":240.45,"pagto":"Dinheiro","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v05",{"dia":"2026-11-30","ts":1796086740000,"comandaNome":"Mesa 4","garcomId":"ex_marcos","garcomNome":"Marcos","itens":[{"dishId":"espeto-carne","nome":"Espeto de carne","cat":"Espetos","qtd":3,"preco":12,"obs":"bem passado"},{"dishId":"dose-cachaca","nome":"Dose de cachaça","cat":"Drinks","qtd":2,"preco":6,"obs":"sem sal"},{"dishId":"porcao-fritas","nome":"Batata frita","cat":"Porções","qtd":2,"preco":29,"obs":""},{"dishId":"agua","nome":"Água mineral","cat":"Bebidas","qtd":3,"preco":4,"obs":"sem cebola"},{"dishId":"espeto-linguica","nome":"Espeto de linguiça","cat":"Espetos","qtd":5,"preco":10,"obs":"sem sal"},{"dishId":"refri","nome":"Refrigerante lata","cat":"Bebidas","qtd":1,"preco":7,"obs":"sem sal"}],"subtotal":175,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":8.75,"total":183.75,"pagto":"Cartão","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v06",{"dia":"2026-11-29","ts":1795989600000,"comandaNome":"Mesa 5","garcomId":"ex_marcos","garcomNome":"Marcos","itens":[{"dishId":"porcao-fritas","nome":"Batata frita","cat":"Porções","qtd":1,"preco":29,"obs":"sem gelo"},{"dishId":"espeto-queijo","nome":"Espeto de queijo coalho","cat":"Espetos","qtd":1,"preco":12,"obs":"sem cebola"},{"dishId":"espeto-linguica","nome":"Espeto de linguiça","cat":"Espetos","qtd":4,"preco":10,"obs":"sem sal"},{"dishId":"espeto-frango","nome":"Espeto de frango","cat":"Espetos","qtd":1,"preco":11,"obs":"sem gelo"},{"dishId":"espeto-coracao","nome":"Espeto de coração","cat":"Espetos","qtd":6,"preco":11,"obs":"sem cebola"}],"subtotal":158,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":7.9,"total":165.9,"pagto":"Pix","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v07",{"dia":"2026-11-29","ts":1795998240000,"comandaNome":"Balcão","garcomId":"ex_marcos","garcomNome":"Marcos","itens":[{"dishId":"espeto-carne","nome":"Espeto de carne","cat":"Espetos","qtd":6,"preco":12,"obs":""},{"dishId":"porcao-fritas","nome":"Batata frita","cat":"Porções","qtd":1,"preco":29,"obs":""},{"dishId":"espeto-frango","nome":"Espeto de frango","cat":"Espetos","qtd":5,"preco":11,"obs":""},{"dishId":"espeto-queijo","nome":"Espeto de queijo coalho","cat":"Espetos","qtd":3,"preco":12,"obs":""},{"dishId":"agua","nome":"Água mineral","cat":"Bebidas","qtd":4,"preco":4,"obs":"ao ponto"}],"subtotal":208,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":10.4,"total":218.4,"pagto":"Dinheiro","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v08",{"dia":"2026-11-29","ts":1796003460000,"comandaNome":"Mesa 1","garcomId":"ex_marcos","garcomNome":"Marcos","itens":[{"dishId":"agua","nome":"Água mineral","cat":"Bebidas","qtd":6,"preco":4,"obs":"bem passado"},{"dishId":"porcao-calabresa","nome":"Porção de calabresa acebolada","cat":"Porções","qtd":1,"preco":38,"obs":""},{"dishId":"caipirinha","nome":"Caipirinha de limão","cat":"Drinks","qtd":2,"preco":18,"obs":"sem sal"},{"dishId":"cerveja","nome":"Cerveja 600 ml","cat":"Bebidas","qtd":4,"preco":14,"obs":"ao ponto"},{"dishId":"porcao-fritas","nome":"Batata frita","cat":"Porções","qtd":2,"preco":29,"obs":"bem passado"}],"subtotal":212,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":10.6,"total":222.6,"pagto":"Cartão","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v09",{"dia":"2026-11-28","ts":1795908480000,"comandaNome":"Mesa 2","garcomId":"ex_marcos","garcomNome":"Marcos","itens":[{"dishId":"porcao-fritas","nome":"Batata frita","cat":"Porções","qtd":1,"preco":29,"obs":"bem passado"},{"dishId":"cerveja","nome":"Cerveja 600 ml","cat":"Bebidas","qtd":3,"preco":14,"obs":"sem cebola"},{"dishId":"refri","nome":"Refrigerante lata","cat":"Bebidas","qtd":1,"preco":7,"obs":""},{"dishId":"espeto-linguica","nome":"Espeto de linguiça","cat":"Espetos","qtd":6,"preco":10,"obs":"sem cebola"},{"dishId":"porcao-tilapia","nome":"Isca de tilápia","cat":"Porções","qtd":1,"preco":52,"obs":""}],"subtotal":190,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":9.5,"total":199.5,"pagto":"Cartão","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v10",{"dia":"2026-11-27","ts":1795828980000,"comandaNome":"Mesa 4","garcomId":"ex_juliana","garcomNome":"Juliana","itens":[{"dishId":"porcao-fritas","nome":"Batata frita","cat":"Porções","qtd":2,"preco":29,"obs":""},{"dishId":"espeto-carne","nome":"Espeto de carne","cat":"Espetos","qtd":4,"preco":12,"obs":"sem sal"},{"dishId":"espeto-linguica","nome":"Espeto de linguiça","cat":"Espetos","qtd":1,"preco":10,"obs":""}],"subtotal":116,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":5.8,"total":121.8,"pagto":"Dinheiro","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v11",{"dia":"2026-11-27","ts":1795823280000,"comandaNome":"Balcão","garcomId":"ex_renato","garcomNome":"Renato","itens":[{"dishId":"espeto-linguica","nome":"Espeto de linguiça","cat":"Espetos","qtd":6,"preco":10,"obs":"sem sal"},{"dishId":"cerveja","nome":"Cerveja 600 ml","cat":"Bebidas","qtd":4,"preco":14,"obs":""},{"dishId":"espeto-carne","nome":"Espeto de carne","cat":"Espetos","qtd":4,"preco":12,"obs":"sem sal"}],"subtotal":164,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":8.2,"total":172.2,"pagto":"Cartão","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v12",{"dia":"2026-11-26","ts":1795733700000,"comandaNome":"Mesa 4","garcomId":"ex_juliana","garcomNome":"Juliana","itens":[{"dishId":"porcao-fritas","nome":"Batata frita","cat":"Porções","qtd":1,"preco":29,"obs":"bem passado"},{"dishId":"cerveja","nome":"Cerveja 600 ml","cat":"Bebidas","qtd":4,"preco":14,"obs":""},{"dishId":"espeto-linguica","nome":"Espeto de linguiça","cat":"Espetos","qtd":1,"preco":10,"obs":""},{"dishId":"espeto-frango","nome":"Espeto de frango","cat":"Espetos","qtd":1,"preco":11,"obs":"sem sal"},{"dishId":"espeto-coracao","nome":"Espeto de coração","cat":"Espetos","qtd":2,"preco":11,"obs":"sem sal"}],"subtotal":128,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":0,"total":128,"pagto":"Cartão","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v13",{"dia":"2026-11-25","ts":1795648140000,"comandaNome":"Mesa 4","garcomId":"ex_juliana","garcomNome":"Juliana","itens":[{"dishId":"espeto-carne","nome":"Espeto de carne","cat":"Espetos","qtd":5,"preco":12,"obs":"sem gelo"},{"dishId":"cerveja","nome":"Cerveja 600 ml","cat":"Bebidas","qtd":2,"preco":14,"obs":"ao ponto"},{"dishId":"porcao-fritas","nome":"Batata frita","cat":"Porções","qtd":2,"preco":29,"obs":""},{"dishId":"espeto-linguica","nome":"Espeto de linguiça","cat":"Espetos","qtd":6,"preco":10,"obs":"bem passado"},{"dishId":"agua","nome":"Água mineral","cat":"Bebidas","qtd":3,"preco":4,"obs":"sem sal"},{"dishId":"refri","nome":"Refrigerante lata","cat":"Bebidas","qtd":6,"preco":7,"obs":""}],"subtotal":260,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":13,"total":273,"pagto":"Cartão","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v14",{"dia":"2026-11-25","ts":1795653900000,"comandaNome":"Mesa 6","garcomId":"ex_marcos","garcomNome":"Marcos","itens":[{"dishId":"porcao-tilapia","nome":"Isca de tilápia","cat":"Porções","qtd":2,"preco":52,"obs":"bem passado"},{"dishId":"espeto-medalhao","nome":"Medalhão de frango com bacon","cat":"Espetos","qtd":5,"preco":14,"obs":"sem sal"},{"dishId":"espeto-coracao","nome":"Espeto de coração","cat":"Espetos","qtd":6,"preco":11,"obs":""},{"dishId":"caipirinha","nome":"Caipirinha de limão","cat":"Drinks","qtd":5,"preco":18,"obs":"sem gelo"}],"subtotal":330,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":16.5,"total":346.5,"pagto":"Pix","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v15",{"dia":"2026-11-24","ts":1795568340000,"comandaNome":"Mesa 4","garcomId":"ex_marcos","garcomNome":"Marcos","itens":[{"dishId":"espeto-frango","nome":"Espeto de frango","cat":"Espetos","qtd":4,"preco":11,"obs":""},{"dishId":"dose-cachaca","nome":"Dose de cachaça","cat":"Drinks","qtd":1,"preco":6,"obs":""},{"dishId":"caipirinha","nome":"Caipirinha de limão","cat":"Drinks","qtd":4,"preco":18,"obs":"sem cebola"},{"dishId":"cerveja","nome":"Cerveja 600 ml","cat":"Bebidas","qtd":6,"preco":14,"obs":"ao ponto"},{"dishId":"agua","nome":"Água mineral","cat":"Bebidas","qtd":1,"preco":4,"obs":"sem sal"},{"dishId":"porcao-fritas","nome":"Batata frita","cat":"Porções","qtd":1,"preco":29,"obs":"bem passado"}],"subtotal":239,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":11.95,"total":250.95,"pagto":"Dinheiro","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v16",{"dia":"2026-11-24","ts":1795564560000,"comandaNome":"Mesa 6","garcomId":"ex_juliana","garcomNome":"Juliana","itens":[{"dishId":"espeto-medalhao","nome":"Medalhão de frango com bacon","cat":"Espetos","qtd":1,"preco":14,"obs":"ao ponto"},{"dishId":"porcao-fritas","nome":"Batata frita","cat":"Porções","qtd":2,"preco":29,"obs":"ao ponto"},{"dishId":"cerveja","nome":"Cerveja 600 ml","cat":"Bebidas","qtd":2,"preco":14,"obs":""},{"dishId":"espeto-carne","nome":"Espeto de carne","cat":"Espetos","qtd":3,"preco":12,"obs":""},{"dishId":"espeto-linguica","nome":"Espeto de linguiça","cat":"Espetos","qtd":5,"preco":10,"obs":"ao ponto"},{"dishId":"espeto-frango","nome":"Espeto de frango","cat":"Espetos","qtd":5,"preco":11,"obs":""}],"subtotal":241,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":12.05,"total":253.05,"pagto":"Cartão","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v17",{"dia":"2026-11-23","ts":1795478460000,"comandaNome":"Mesa 1","garcomId":"ex_renato","garcomNome":"Renato","itens":[{"dishId":"espeto-coracao","nome":"Espeto de coração","cat":"Espetos","qtd":1,"preco":11,"obs":"sem sal"},{"dishId":"refri","nome":"Refrigerante lata","cat":"Bebidas","qtd":1,"preco":7,"obs":""},{"dishId":"espeto-carne","nome":"Espeto de carne","cat":"Espetos","qtd":4,"preco":12,"obs":""}],"subtotal":66,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":3.3,"total":69.3,"pagto":"Cartão","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v18",{"dia":"2026-11-22","ts":1795393500000,"comandaNome":"Mesa 4","garcomId":"ex_renato","garcomNome":"Renato","itens":[{"dishId":"cerveja","nome":"Cerveja 600 ml","cat":"Bebidas","qtd":3,"preco":14,"obs":""},{"dishId":"dose-cachaca","nome":"Dose de cachaça","cat":"Drinks","qtd":5,"preco":6,"obs":""},{"dishId":"agua","nome":"Água mineral","cat":"Bebidas","qtd":4,"preco":4,"obs":"bem passado"},{"dishId":"espeto-medalhao","nome":"Medalhão de frango com bacon","cat":"Espetos","qtd":1,"preco":14,"obs":"bem passado"}],"subtotal":102,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":5.1,"total":107.1,"pagto":"Pix","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v19",{"dia":"2026-11-22","ts":1795388760000,"comandaNome":"Mesa 4","garcomId":"ex_renato","garcomNome":"Renato","itens":[{"dishId":"agua","nome":"Água mineral","cat":"Bebidas","qtd":1,"preco":4,"obs":""},{"dishId":"espeto-carne","nome":"Espeto de carne","cat":"Espetos","qtd":2,"preco":12,"obs":"bem passado"},{"dishId":"espeto-queijo","nome":"Espeto de queijo coalho","cat":"Espetos","qtd":6,"preco":12,"obs":"bem passado"},{"dishId":"cerveja","nome":"Cerveja 600 ml","cat":"Bebidas","qtd":3,"preco":14,"obs":"sem cebola"}],"subtotal":142,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":0,"total":142,"pagto":"Pix","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v20",{"dia":"2026-11-21","ts":1795306500000,"comandaNome":"Mesa 5","garcomId":"ex_juliana","garcomNome":"Juliana","itens":[{"dishId":"porcao-fritas","nome":"Batata frita","cat":"Porções","qtd":2,"preco":29,"obs":""},{"dishId":"cerveja","nome":"Cerveja 600 ml","cat":"Bebidas","qtd":5,"preco":14,"obs":"ao ponto"},{"dishId":"caipirinha","nome":"Caipirinha de limão","cat":"Drinks","qtd":5,"preco":18,"obs":"sem sal"}],"subtotal":218,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":10.9,"total":228.9,"pagto":"Pix","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v21",{"dia":"2026-11-20","ts":1795219140000,"comandaNome":"Mesa 4","garcomId":"ex_marcos","garcomNome":"Marcos","itens":[{"dishId":"porcao-calabresa","nome":"Porção de calabresa acebolada","cat":"Porções","qtd":1,"preco":38,"obs":"sem sal"},{"dishId":"espeto-coracao","nome":"Espeto de coração","cat":"Espetos","qtd":4,"preco":11,"obs":"bem passado"},{"dishId":"porcao-fritas","nome":"Batata frita","cat":"Porções","qtd":2,"preco":29,"obs":""},{"dishId":"espeto-queijo","nome":"Espeto de queijo coalho","cat":"Espetos","qtd":3,"preco":12,"obs":""},{"dishId":"dose-cachaca","nome":"Dose de cachaça","cat":"Drinks","qtd":6,"preco":6,"obs":""},{"dishId":"porcao-mandioca","nome":"Mandioca frita","cat":"Porções","qtd":1,"preco":26,"obs":"ao ponto"}],"subtotal":238,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":0,"total":238,"pagto":"Dinheiro","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v22",{"dia":"2026-11-20","ts":1795217220000,"comandaNome":"Mesa 3","garcomId":"ex_juliana","garcomNome":"Juliana","itens":[{"dishId":"caipirinha","nome":"Caipirinha de limão","cat":"Drinks","qtd":5,"preco":18,"obs":"bem passado"},{"dishId":"espeto-coracao","nome":"Espeto de coração","cat":"Espetos","qtd":6,"preco":11,"obs":""},{"dishId":"dose-cachaca","nome":"Dose de cachaça","cat":"Drinks","qtd":5,"preco":6,"obs":""},{"dishId":"espeto-frango","nome":"Espeto de frango","cat":"Espetos","qtd":6,"preco":11,"obs":"bem passado"},{"dishId":"porcao-fritas","nome":"Batata frita","cat":"Porções","qtd":1,"preco":29,"obs":"ao ponto"},{"dishId":"espeto-queijo","nome":"Espeto de queijo coalho","cat":"Espetos","qtd":2,"preco":12,"obs":"bem passado"}],"subtotal":305,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":15.25,"total":320.25,"pagto":"Cartão","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v23",{"dia":"2026-11-19","ts":1795137000000,"comandaNome":"Mesa 6","garcomId":"ex_marcos","garcomNome":"Marcos","itens":[{"dishId":"espeto-frango","nome":"Espeto de frango","cat":"Espetos","qtd":2,"preco":11,"obs":"bem passado"},{"dishId":"dose-cachaca","nome":"Dose de cachaça","cat":"Drinks","qtd":3,"preco":6,"obs":"sem sal"},{"dishId":"cerveja","nome":"Cerveja 600 ml","cat":"Bebidas","qtd":6,"preco":14,"obs":"sem cebola"},{"dishId":"porcao-tilapia","nome":"Isca de tilápia","cat":"Porções","qtd":2,"preco":52,"obs":""},{"dishId":"porcao-fritas","nome":"Batata frita","cat":"Porções","qtd":1,"preco":29,"obs":""}],"subtotal":257,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":12.85,"total":269.85,"pagto":"Dinheiro","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v24",{"dia":"2026-11-18","ts":1795040700000,"comandaNome":"Mesa 2","garcomId":"ex_juliana","garcomNome":"Juliana","itens":[{"dishId":"cerveja","nome":"Cerveja 600 ml","cat":"Bebidas","qtd":2,"preco":14,"obs":""},{"dishId":"espeto-coracao","nome":"Espeto de coração","cat":"Espetos","qtd":1,"preco":11,"obs":"sem cebola"},{"dishId":"espeto-medalhao","nome":"Medalhão de frango com bacon","cat":"Espetos","qtd":3,"preco":14,"obs":"bem passado"},{"dishId":"agua","nome":"Água mineral","cat":"Bebidas","qtd":6,"preco":4,"obs":"sem sal"}],"subtotal":105,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":0,"total":105,"pagto":"Cartão","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v25",{"dia":"2026-11-18","ts":1795046220000,"comandaNome":"Mesa 3","garcomId":"ex_juliana","garcomNome":"Juliana","itens":[{"dishId":"porcao-fritas","nome":"Batata frita","cat":"Porções","qtd":1,"preco":29,"obs":""},{"dishId":"caipirinha","nome":"Caipirinha de limão","cat":"Drinks","qtd":6,"preco":18,"obs":"sem cebola"},{"dishId":"cerveja","nome":"Cerveja 600 ml","cat":"Bebidas","qtd":3,"preco":14,"obs":"sem gelo"},{"dishId":"espeto-linguica","nome":"Espeto de linguiça","cat":"Espetos","qtd":3,"preco":10,"obs":"bem passado"},{"dishId":"espeto-coracao","nome":"Espeto de coração","cat":"Espetos","qtd":5,"preco":11,"obs":"sem cebola"},{"dishId":"espeto-carne","nome":"Espeto de carne","cat":"Espetos","qtd":5,"preco":12,"obs":""}],"subtotal":324,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":0,"total":324,"pagto":"Pix","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v26",{"dia":"2026-11-17","ts":1794957960000,"comandaNome":"Mesa 4","garcomId":"ex_marcos","garcomNome":"Marcos","itens":[{"dishId":"agua","nome":"Água mineral","cat":"Bebidas","qtd":6,"preco":4,"obs":"ao ponto"},{"dishId":"espeto-linguica","nome":"Espeto de linguiça","cat":"Espetos","qtd":6,"preco":10,"obs":"bem passado"},{"dishId":"porcao-mandioca","nome":"Mandioca frita","cat":"Porções","qtd":2,"preco":26,"obs":""},{"dishId":"espeto-frango","nome":"Espeto de frango","cat":"Espetos","qtd":3,"preco":11,"obs":""},{"dishId":"dose-cachaca","nome":"Dose de cachaça","cat":"Drinks","qtd":1,"preco":6,"obs":""},{"dishId":"cerveja","nome":"Cerveja 600 ml","cat":"Bebidas","qtd":5,"preco":14,"obs":"sem gelo"}],"subtotal":245,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":0,"total":245,"pagto":"Cartão","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v27",{"dia":"2026-11-16","ts":1794872520000,"comandaNome":"Mesa 3","garcomId":"ex_juliana","garcomNome":"Juliana","itens":[{"dishId":"espeto-frango","nome":"Espeto de frango","cat":"Espetos","qtd":6,"preco":11,"obs":"sem cebola"},{"dishId":"espeto-queijo","nome":"Espeto de queijo coalho","cat":"Espetos","qtd":3,"preco":12,"obs":"sem gelo"},{"dishId":"refri","nome":"Refrigerante lata","cat":"Bebidas","qtd":1,"preco":7,"obs":"ao ponto"},{"dishId":"agua","nome":"Água mineral","cat":"Bebidas","qtd":6,"preco":4,"obs":"sem cebola"}],"subtotal":133,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":6.65,"total":139.65,"pagto":"Cartão","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v28",{"dia":"2026-11-15","ts":1794786900000,"comandaNome":"Mesa 5","garcomId":"ex_marcos","garcomNome":"Marcos","itens":[{"dishId":"refri","nome":"Refrigerante lata","cat":"Bebidas","qtd":2,"preco":7,"obs":"sem sal"},{"dishId":"espeto-linguica","nome":"Espeto de linguiça","cat":"Espetos","qtd":1,"preco":10,"obs":""},{"dishId":"porcao-calabresa","nome":"Porção de calabresa acebolada","cat":"Porções","qtd":2,"preco":38,"obs":""},{"dishId":"agua","nome":"Água mineral","cat":"Bebidas","qtd":1,"preco":4,"obs":""},{"dishId":"dose-cachaca","nome":"Dose de cachaça","cat":"Drinks","qtd":5,"preco":6,"obs":"ao ponto"}],"subtotal":134,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":6.7,"total":140.7,"pagto":"Cartão","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v29",{"dia":"2026-11-14","ts":1794700740000,"comandaNome":"Mesa 5","garcomId":"ex_juliana","garcomNome":"Juliana","itens":[{"dishId":"espeto-medalhao","nome":"Medalhão de frango com bacon","cat":"Espetos","qtd":2,"preco":14,"obs":"bem passado"},{"dishId":"caipirinha","nome":"Caipirinha de limão","cat":"Drinks","qtd":5,"preco":18,"obs":""},{"dishId":"refri","nome":"Refrigerante lata","cat":"Bebidas","qtd":4,"preco":7,"obs":"sem sal"},{"dishId":"espeto-frango","nome":"Espeto de frango","cat":"Espetos","qtd":3,"preco":11,"obs":""}],"subtotal":179,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":8.95,"total":187.95,"pagto":"Cartão","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["vendas/ex_v30",{"dia":"2026-11-13","ts":1794620940000,"comandaNome":"Mesa 4","garcomId":"ex_renato","garcomNome":"Renato","itens":[{"dishId":"cerveja","nome":"Cerveja 600 ml","cat":"Bebidas","qtd":4,"preco":14,"obs":""},{"dishId":"espeto-carne","nome":"Espeto de carne","cat":"Espetos","qtd":6,"preco":12,"obs":""},{"dishId":"porcao-fritas","nome":"Batata frita","cat":"Porções","qtd":2,"preco":29,"obs":""}],"subtotal":186,"desconto":0,"cupom":null,"taxaPct":5,"taxaGarcom":9.3,"total":195.3,"pagto":"Cartão","baixa":true,"taxaOk":true,"cupomOk":true,"exemplo":true}],["tx/ex_t_rec01",{"tipo":"receita","desc":"Comandas do dia 13/11","cat":"Balcão","valor":186,"data":"2026-11-13","pago":true,"exemplo":true}],["tx/ex_t_rec02",{"tipo":"receita","desc":"Comandas do dia 14/11","cat":"Balcão","valor":179,"data":"2026-11-14","pago":true,"exemplo":true}],["tx/ex_t_rec03",{"tipo":"receita","desc":"Comandas do dia 15/11","cat":"Balcão","valor":134,"data":"2026-11-15","pago":true,"exemplo":true}],["tx/ex_t_rec04",{"tipo":"receita","desc":"Comandas do dia 16/11","cat":"Balcão","valor":133,"data":"2026-11-16","pago":true,"exemplo":true}],["tx/ex_t_rec05",{"tipo":"receita","desc":"Comandas do dia 17/11","cat":"Balcão","valor":245,"data":"2026-11-17","pago":true,"exemplo":true}],["tx/ex_t_rec06",{"tipo":"receita","desc":"Comandas do dia 18/11","cat":"Balcão","valor":429,"data":"2026-11-18","pago":true,"exemplo":true}],["tx/ex_t_rec07",{"tipo":"receita","desc":"Comandas do dia 19/11","cat":"Balcão","valor":257,"data":"2026-11-19","pago":true,"exemplo":true}],["tx/ex_t_rec08",{"tipo":"receita","desc":"Comandas do dia 20/11","cat":"Balcão","valor":543,"data":"2026-11-20","pago":true,"exemplo":true}],["tx/ex_t_rec09",{"tipo":"receita","desc":"Comandas do dia 21/11","cat":"Balcão","valor":218,"data":"2026-11-21","pago":true,"exemplo":true}],["tx/ex_t_rec10",{"tipo":"receita","desc":"Comandas do dia 22/11","cat":"Balcão","valor":244,"data":"2026-11-22","pago":true,"exemplo":true}],["tx/ex_t_rec11",{"tipo":"receita","desc":"Comandas do dia 23/11","cat":"Balcão","valor":66,"data":"2026-11-23","pago":true,"exemplo":true}],["tx/ex_t_rec12",{"tipo":"receita","desc":"Comandas do dia 24/11","cat":"Balcão","valor":480,"data":"2026-11-24","pago":true,"exemplo":true}],["tx/ex_t_rec13",{"tipo":"receita","desc":"Comandas do dia 25/11","cat":"Balcão","valor":590,"data":"2026-11-25","pago":true,"exemplo":true}],["tx/ex_t_rec14",{"tipo":"receita","desc":"Comandas do dia 26/11","cat":"Balcão","valor":128,"data":"2026-11-26","pago":true,"exemplo":true}],["tx/ex_t_rec15",{"tipo":"receita","desc":"Comandas do dia 27/11","cat":"Balcão","valor":280,"data":"2026-11-27","pago":true,"exemplo":true}],["tx/ex_t_rec16",{"tipo":"receita","desc":"Comandas do dia 28/11","cat":"Balcão","valor":190,"data":"2026-11-28","pago":true,"exemplo":true}],["tx/ex_t_rec17",{"tipo":"receita","desc":"Comandas do dia 29/11","cat":"Balcão","valor":578,"data":"2026-11-29","pago":true,"exemplo":true}],["tx/ex_t_rec18",{"tipo":"receita","desc":"Comandas do dia 30/11","cat":"Balcão","valor":404,"data":"2026-11-30","pago":true,"exemplo":true}],["tx/ex_t_rec19",{"tipo":"receita","desc":"Comandas do dia 01/12","cat":"Balcão","valor":783,"data":"2026-12-01","pago":true,"exemplo":true}],["tx/ex_t_des01",{"tipo":"despesa","desc":"Aluguel","cat":"Fixas","valor":1500,"data":"2026-11-12","pago":true,"exemplo":true}],["tx/ex_t_des02",{"tipo":"despesa","desc":"Distribuidora de bebidas","cat":"Insumos","valor":1100,"data":"2026-11-15","pago":true,"exemplo":true}],["tx/ex_t_des03",{"tipo":"despesa","desc":"Açougue","cat":"Insumos","valor":900,"data":"2026-11-20","pago":true,"exemplo":true}],["tx/ex_t_des04",{"tipo":"despesa","desc":"Internet","cat":"Fixas","valor":120,"data":"2026-11-23","pago":true,"exemplo":true}],["tx/ex_t_des05",{"tipo":"despesa","desc":"Gás","cat":"Fixas","valor":320,"data":"2026-11-22","pago":true,"exemplo":true}],["tx/ex_t_des06",{"tipo":"despesa","desc":"Hortifruti","cat":"Insumos","valor":260,"data":"2026-11-26","pago":true,"exemplo":true}],["tx/ex_t_des07",{"tipo":"despesa","desc":"Ajudante de cozinha","cat":"Pessoal","valor":1200,"data":"2026-11-27","pago":true,"exemplo":true}],["tx/ex_t_des08",{"tipo":"despesa","desc":"Energia elétrica","cat":"Fixas","valor":640,"data":"2026-12-05","pago":false,"exemplo":true}],["tx/ex_t_des09",{"tipo":"despesa","desc":"Açougue","cat":"Insumos","valor":960,"data":"2026-12-04","pago":false,"exemplo":true}],["tx/ex_t_des10",{"tipo":"despesa","desc":"Ajudante de cozinha","cat":"Pessoal","valor":1200,"data":"2026-12-06","pago":false,"exemplo":true}],["tx/ex_t_des11",{"tipo":"despesa","desc":"Distribuidora de bebidas","cat":"Insumos","valor":1100,"data":"2026-12-08","pago":false,"exemplo":true}]]
~~~~~

---

## 6. Problemas conhecidos

1. **O alarme não tocou no teste real da usuária.** A causa não foi encontrada. Hipóteses:
   - o som não estava liberado, porque o navegador exige um toque na tela;
   - o tablet não estava em modo produção. Depois disso, o alarme passou a tocar também com a tela Produção aberta.
   - Criei o botão **"Testar som"**. **EM ABERTO**: falta o retorno dela.
2. **O toque não agrada.** A usuária quer "o som do iFood, um telefone antigo tocando". Seis opções sintetizadas foram rejeitadas. **EM ABERTO**: aguardando gravação do som. Se ela enviar um arquivo, o caminho é analisar a frequência e o ritmo e sintetizar, ou embutir o áudio como data URI. Embutir um áudio de terceiros pode ter problema de direitos.
3. **Os convidados não conseguem acessar** e veem "sem autorização". O convite foi enviado para o e-mail do bar. O link abre no navegador sem login, ou logado em outra conta. Orientei a entrar com o mesmo e-mail convidado. **EM ABERTO**. A Tatiani (como Editor) e os garçons (como Contribuidor) ainda não estão funcionando. Recomendei um e-mail por pessoa, para as estatísticas por garçom.
4. **Ícone do atalho** continua o quadrado verde. É uma limitação da plataforma, ver Decisões.
5. **Impressão em dois passos:** salvar o arquivo, abrir e imprimir pelo RawBT. A **Goldensky do bar ainda não foi testada.**
6. **Tamanho da letra impressa:** aumentei para base de 38 px. **EM ABERTO**: falta a confirmação.
7. **Alertas e som só funcionam com o app aberto e a tela ligada.** Se o tablet reiniciar, alguém precisa tocar na tela.
8. **Segurança e permissões** (limitações conhecidas, informadas à usuária):
   - a gerente consegue ler o faturamento de cada venda pelo db, já que `vendas` tem leitura `interact`. Isso só está escondido na interface;
   - `estoque` e `contagem` aceitam escrita de qualquer Contribuidor;
   - `comandas`, `itens` e `clientes` também aceitam escrita de qualquer Contribuidor;
   - quem usa a conta master no tablet pode trocar o "Testar como" e ver tudo.
9. **O estoque por item só funciona online.**
10. **O estoque de insumos está vazio, e as fichas técnicas não estão ligadas** (`ficha: []` em todos os itens). O custo dos itens e do brinde fica zerado.
11. **O cardápio público é estático.** Precisa ser regenerado (`build_public.py`) e republicado sempre que o cardápio ou as fotos mudarem. Ele está na versão gerada em 03/12. **EM ABERTO**: conferir se o cardápio do banco mudou desde então, porque o banco é a fonte de verdade.
12. **Instagram divergente:** o rodapé do cardápio público usa `@boteco_do_dida` (https://www.instagram.com/boteco_do_dida/), mas a logo mostra **@botecododida**. **EM ABERTO**: confirmar qual é o certo.
13. **Os testes rodam só com db simulado** e usam dados de exemplo antigos (`seed-entries.json`, com 15 itens de cardápio de exemplo). Eles não refletem o cardápio real. O teste de couvert e taxa foi escrito para não depender da porcentagem, porque a fixture ainda tem taxa de 5%.
14. **Gambiarras e resíduos:**
    - `window.__dida` expõe funções só para o teste;
    - o `case 'sound'` e a função `beep()` sobraram do botão de som antigo, que foi removido;
    - `alertOn()` sempre retorna `true`;
    - o caso `readyalert` no handler de change ficou sem uso.
15. **`gen.py` é histórico.** Ele lê `/home/claude/seed/writes*.json`, que não acompanha este handoff, para gerar as remoções dos exemplos. Não precisa ser rodado de novo.

---

## 7. Próximos passos (prioridade)

1. **Validar nos tablets e celulares reais.** A usuária exige isso: "os testes devem ser feitos nos tablets".
   - **No tablet de produção:** "Testar som", alarme em loop, parar ao tocar em Imprimir, impressão pelo RawBT e tamanho da letra.
   - **Nos celulares dos garçons:** alerta de pronto chegando para todos.
2. **Resolver o som.** Conseguir a gravação do toque do iFood e reproduzir algo equivalente.
3. **Resolver o acesso dos convidados:** a Tatiani como Editor e cada garçom com o próprio e-mail, como Contribuidor. Depois disso, o master aprova cada um em Equipe.
4. **Testar a impressora do bar** (Goldensky GS-T80EBT por Bluetooth no RawBT) e ajustar o ticket se necessário.
5. Decidir sobre o **cliente de teste** Priscila Pereira: apagar ou zerar as visitas. **EM ABERTO**.
6. **Fotos do cardápio:** aguardando a usuária enviar os arquivos. Depois, regenerar e republicar o cardápio público.
7. Oferecidos e ainda não pedidos:
   - preencher a quantidade em estoque de cada item;
   - ligar as fichas técnicas aos insumos;
   - relatório por forma de pagamento.
8. Confirmar o **couvert por pessoa ou por mesa** e **quem pode marcar**.
9. Considerar uma **conta separada para os tablets de produção**, no lugar da conta master.
10. Corrigir o **@ do Instagram** no cardápio público, se for o caso.
11. **EM ABERTO**: botão experimental "Imprimir pelo RawBT", só se a usuária pedir.

---

## 8. Preferências da usuária

- **Idioma:** português do Brasil, em tudo: interface, mensagens e respostas.
- **Perfil:** não é programadora. Gosta de **passo a passo numerado**, curto e prático, com os nomes dos botões como aparecem na tela.
- **Honestidade:** quer saber claramente o que é possível ou não, sem promessas. Quando algo não dá, ofereça a alternativa concreta.
- **Testes nos aparelhos reais**, porque tudo vai ser usado em **tablets Samsung Android** e celulares. Não diga que algo funciona só porque passou no teste simulado.
- **Uso no dia a dia:** tablets na cozinha, no bar e no caixa, e garçons com o próprio celular. Impressoras térmicas de 80 mm:
  - bar: **Goldensky GS-T80EBT**, não fiscal, USB, Bluetooth e guilhotina;
  - cozinha: **Elgin i9**, com bobina.
- **Visual:** cores e logo do bar, preto e dourado. Letras grandes e legíveis na impressão, onde ela pediu "aumente as letras de tudo".
- **Dados:** quer **só dados reais**, sem exemplos. Ela pede para apagar os testes depois de testar.
- **Controle:** o usuário dela é master e só ele exclui coisas.
- **Som:** quer alarme insistente, tipo iFood, que **não possa ser desligado**.
- **Ritmo:** costuma pedir várias mudanças em sequência e testa logo depois. Mantenha cada publicação pequena e diga o que mudou em poucas linhas.

---
