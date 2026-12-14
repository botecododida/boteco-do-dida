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

## Pendências conhecidas

- A coleção `itens` cresce sem parar (o app carrega todos os itens já lançados). Com o tempo, vale
  limpar ou arquivar itens de comandas fechadas.
- "Esqueci a senha" depende do e-mail do Supabase, que no plano grátis só envia para os e-mails da
  equipe do projeto. Para os garçons, o caminho é criar uma conta nova ou um ajuste futuro.
- O cardápio público (`sistema-boteco/build_public.py`) ainda é o estático do claude.ai.
