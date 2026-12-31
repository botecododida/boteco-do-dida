# Sistema Boteco do Dida (versão instalável, com Supabase)

App de gestão do bar: comandas, cozinha e bar, estoque, financeiro, taxa dos garçons, couvert,
cupons, clientes e relatórios. Roda no navegador e pode ser instalado na tela inicial do
Android (Chrome) e do iPhone (Safari).

A versão anterior, que rodava dentro do claude.ai, está guardada em `../sistema-boteco/`
(handoff de 09/12/2026). Esta pasta é a continuação dela.

## Arquivos

| Arquivo | O que é |
|---|---|
| `index.html` | O app inteiro (telas, estilo e lógica). Veio de `sistema-boteco/boteco-do-dida.html`, com poucas mudanças. |
| `ponte.js` | Liga o app ao Supabase: login, tempo real, fila de alterações sem internet e cópia dos dados no aparelho. Oferece a mesma interface do banco antigo (`window.claude.use('db'...)`), por isso as telas quase não mudaram. |
| `config.js` | Endereço do projeto Supabase e a chave **pública** (pode ficar no app). |
| `sw.js`, `manifest.json`, ícones | Tornam o app instalável e fazem ele abrir rápido com internet fraca. |
| `vendor/` | Bibliotecas copiadas (Supabase 2.120.0 e gerador de QR Code), para não depender de outro site. |
| `supabase/01-estrutura.sql` | Estrutura do banco e regras de acesso (registro do que foi aplicado). |
| `testes/` | Testes automáticos (Playwright). |

## Banco (Supabase)

- Projeto `sistema-boteco` (id `djbqqeqkkimejudfpmgz`), região São Paulo, plano grátis.
- Uma tabela `docs` (coleção, id, dados em JSON, versão). Mesmas coleções do app antigo.
- Papéis vêm do banco, não do aparelho:
  - **master**: quem está na tabela `donos` (preenchida à mão, uma vez);
  - **gerente**: `garcons/{id}` com `papel: 'gerente'`;
  - **garçom** e **cozinha e bar**: `garcons/{id}` com `papel: 'garcom'` ou `'producao'`;
  - conta criada e ainda não liberada: só consegue pedir acesso.
- Quem libera as pessoas é o master, em **Mais → Equipe** (só o master grava em `garcons`).
- Regras por coleção: tabela `regras` (mesmas do app antigo; `garcons` passou a ser só do master).

### Tornar alguém master

Depois que a pessoa criar a conta no app, rode no SQL Editor do Supabase:

```sql
insert into public.donos (uid)
select id from auth.users where email = 'email-da-pessoa@exemplo.com';
```

## Como funciona sem internet

- Cada alteração aparece na hora na tela e entra numa fila guardada no aparelho (`dida_fila`).
- Quando a internet volta, a fila é enviada na ordem, e o app recarrega os dados que mudaram.
- Os dados ficam copiados no aparelho (IndexedDB), então o app abre mesmo sem sinal, com o aviso
  "Sem conexão com os dados no momento".
- Se o banco recusar uma alteração (falta de permissão), ela é desfeita na tela.
- Limite: a primeira entrada (login) precisa de internet.

## Testes

```bash
node testes/teste-app.js
```

```bash
node testes/teste-ponte.js
```

- `teste-app.js`: o teste de fumaça antigo, com o banco simulado na memória.
- `teste-ponte.js`: simula o Supabase com as mesmas regras de acesso e dois aparelhos ao mesmo tempo
  (login, liberação de acesso, tempo real, queda de internet, recusa do banco, sair).
- Nenhum dos dois usa o Supabase de verdade. **O teste que vale é nos tablets e celulares do bar.**

## Notas de entrada e contas a pagar (só o master)

- **Notas de entrada** (Mais → Notas de entrada): lança cupom fiscal, nota fiscal ou recibo de compra de três jeitos: **📷 Lançar pela foto** ou **📄 Lançar pelo PDF** (o arquivo é lido e preenche o formulário, inclusive forma de pagamento, se já foi paga e vencimentos) ou **+ Lançar manualmente**. Em qualquer um dá para anexar fotos e PDFs da nota (PDF até 10 MB), que ficam arquivados com ela (botões **Ver foto** e **Abrir PDF** na lista). Sempre dá para conferir e corrigir antes de salvar. A foto fica no arquivo privado `notas` do Supabase (só o master abre, por link que vale 1 hora).
- A leitura é feita pela função `ler-nota` do Supabase (`supabase/functions/ler-nota/index.ts`), que manda a foto para a API do Claude (modelo `claude-opus-5-6`). Só o master pode chamar. Precisa do segredo `ANTHROPIC_API_KEY` em Supabase → Edge Functions → Secrets; sem ele o app avisa e deixa preencher à mão. Custo aproximado: alguns centavos de dólar por nota, cobrados na conta da API do Claude.
- Cada item da nota soma no estoque: se o nome já existe (sem ligar para acento ou maiúscula), soma a quantidade e atualiza o custo; se não existe, cria o item (validade padrão de 30 dias se não informada).
- Pagamento: "Já foi paga" cria uma despesa paga no Financeiro; "Ainda vai ser paga" cria uma conta por parcela (até 12, vencimentos mês a mês, editáveis).
- **Contas a pagar** (Mais → Contas a pagar): todas as despesas não pagas do Financeiro, com atrasadas, que vencem hoje, 7 e 30 dias. Dá para lançar conta avulsa (luz, aluguel), marcar como paga e desfazer.
- Apagar uma nota apaga as contas dela, tira as quantidades do estoque e apaga as fotos.
- Coleção `notas` (regra 3/3). Cada conta fica em `tx` com `notaId`, `venc` (vencimento original) e `forma`.

## Backup

- Todo dia às 3h (Brasília) o Supabase copia todos os dados do app (`public.docs`) para `privado.backups`, uma linha por dia, e guarda os últimos 30 dias. Isso roda sozinho (pg_cron, tarefa `backup-diario`).
- Não vai para o GitHub porque o repositório é público.
- As fotos (cardápio e notas) não entram no backup; só os dados.
- O backup protege contra apagar ou mudar algo por engano. Não protege se o projeto do Supabase inteiro for apagado.
- Ver os backups (SQL Editor do Supabase): `select dia, feito, docs from privado.backups order by dia desc;`
- Fazer um backup na hora: `select privado.fazer_backup();`
- Recuperar um registro apagado: pegar em `privado.backups` (coluna `dados`, lista de `{col, id, v, data}`) e gravar de volta em `public.docs`. Peça ao Claude, dizendo o dia e o que sumiu.

## Pendências conhecidas

- Leitura automática da foto: só funciona depois de guardar a chave `ANTHROPIC_API_KEY` no Supabase. Não foi testada com notas reais.
- Não dá para editar uma nota depois de salva: apague e lance de novo.

- A coleção `itens` cresce sem parar (o app carrega todos os itens já lançados). Com o tempo, vale
  limpar ou arquivar itens de comandas fechadas.
- "Esqueci a senha" depende do e-mail do Supabase, que no plano grátis só envia para os e-mails da
  equipe do projeto. Para os garçons, o caminho é criar uma conta nova ou um ajuste futuro.
- O cardápio público (`sistema-boteco/build_public.py`) ainda é o estático do claude.ai.
