// Função "ler-nota" (Supabase Edge Function): lê a foto ou o PDF de uma nota ou cupom fiscal de compra
// com o Claude e devolve os campos para o app preencher o formulário. Só o master pode usar.
// A chave da API do Claude fica no segredo ANTHROPIC_API_KEY do Supabase (nunca no app).
import Anthropic from "npm:@anthropic-ai/sdk@1.25.0";
import { createClient } from "npm:@supabase/supabase-js@2.121.0";
import { encodeBase64 } from "jsr:@std/encoding@1/base64";

const SUPA_URL = Deno.env.get("SUPABASE_URL") ?? "https://djbqqeqkkimejudfpmgz.supabase.co";
// chave pública do app (a mesma do config.js); serve só para identificar o projeto
const SUPA_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "sb_publishable_oIvL8yF3XWjOGvjZwZaKUw_lxKJE8yW";
const MODEL = "claude-opus-5-6";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const resp = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const FORMAS = ["Boleto", "Pix", "Dinheiro", "Cartão de débito", "Cartão de crédito", "Transferência"];
const CATS = ["Bebidas", "Carnes", "Hortifruti", "Laticínios", "Mercearia", "Outros"];
const strN = { type: ["string", "null"] };
const numN = { type: ["number", "null"] };
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["legivel", "tipo", "fornecedor", "cnpj", "numero", "data", "total", "situacao_pagamento", "forma_pagamento", "data_pagamento", "parcelas", "itens", "observacao"],
  properties: {
    legivel: { type: "boolean" },
    tipo: { type: "string", enum: ["cupom", "nfe", "recibo"] },
    fornecedor: strN,
    cnpj: strN,
    numero: strN,
    data: strN,
    total: numN,
    situacao_pagamento: { type: "string", enum: ["pago", "a_pagar", "nao_sei"] },
    forma_pagamento: { anyOf: [{ type: "string", enum: FORMAS }, { type: "null" }] },
    data_pagamento: strN,
    parcelas: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["vencimento", "valor"], properties: { vencimento: strN, valor: numN } },
    },
    itens: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["nome", "quantidade", "unidade", "valor_total", "categoria"],
        properties: {
          nome: { type: "string" },
          quantidade: numN,
          unidade: { type: "string", enum: ["un", "kg", "L"] },
          valor_total: numN,
          categoria: { type: "string", enum: CATS },
        },
      },
    },
    observacao: strN,
  },
};

const PROMPT = `Você vai ler a(s) foto(s) e/ou o(s) PDF(s) de UM documento de compra de um bar no Brasil (cupom fiscal NFC-e, DANFE de NF-e, nota de serviço ou recibo). Se houver vários arquivos, são partes ou cópias do mesmo documento (fotos de cima para baixo). Preencha os campos do esquema só com o que está escrito no documento; quando algo não aparece ou não dá para ler, use null (nunca invente).

- legivel: false se o arquivo não for de um documento de compra ou estiver ilegível demais para ler fornecedor e total.
- tipo: "cupom" para cupom fiscal/NFC-e/extrato SAT; "nfe" para DANFE/NF-e; "recibo" para o resto.
- fornecedor: nome fantasia do emitente se houver, senão a razão social, em letras normais (não tudo maiúsculo).
- cnpj: CNPJ do emitente no formato 00.000.000/0000-00. numero: número da nota/cupom, sem zeros à esquerda.
- data: data de emissão, no formato AAAA-MM-DD (as datas no documento estão em DD/MM/AAAA).
- total: valor total a pagar do documento (depois de descontos e com frete), como número.
- Pagamento — leia a seção "FORMA DE PAGAMENTO", "Valor pago", "FATURA/DUPLICATAS" ou "Condição de pagamento":
  - forma_pagamento: a forma escrita no documento, convertida para uma das opções. "Cartão de crédito", "Crédito" → "Cartão de crédito"; "Débito" → "Cartão de débito"; "PIX", "Pagamento instantâneo" → "Pix"; "Dinheiro", "Espécie" → "Dinheiro"; "Boleto", "Duplicata", "Boleto bancário" → "Boleto"; "TED", "DOC", "Depósito", "Transferência" → "Transferência". Se tiver mais de uma forma, use a de maior valor e cite as outras em observacao. "Outros", "Sem pagamento", "A prazo" sem detalhe → null.
  - situacao_pagamento: "pago" quando o documento mostra pagamento feito na hora (Dinheiro, Pix, Cartão de débito ou de crédito, "Valor pago", troco). "a_pagar" quando há duplicatas/fatura com vencimento, boleto, "a prazo", "faturado" ou condição como "28 dias". "nao_sei" se não der para saber.
  - data_pagamento: quando "pago", a data do pagamento se aparecer, senão a data de emissão.
  - parcelas: quando "a_pagar", uma entrada por duplicata/vencimento (vencimento AAAA-MM-DD e valor). Se o documento indicar só um prazo ("28 dias"), calcule o vencimento a partir da emissão. Se não houver nenhuma informação de vencimento, deixe a lista vazia. Quando "pago", lista vazia.
- itens: uma entrada por produto comprado. nome: nome curto e legível em português, sem abreviações nem códigos (ex.: "CERV BRAHMA LT 350ML" → "Cerveja Brahma lata 350ml"). Se o produto for o mesmo de um destes itens que o bar já tem no estoque, use exatamente o nome da lista: {ESTOQUE}. quantidade e unidade como estão na linha ("UN", "CX", "PC", "FD" → "un"; "KG" → "kg"; "LT", "L" → "L"). valor_total: o valor total da linha. categoria: a que melhor descreve o produto.
- observacao: algo importante que não coube nos outros campos (ex.: desconto, frete, mais de uma forma de pagamento), ou null.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return resp({ ok: false, erro: "metodo" }, 405);
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return resp({ ok: false, erro: "sem_login" }, 401);

  // cliente com o login de quem chamou: o banco aplica as mesmas regras de acesso do app
  const sb = createClient(SUPA_URL, SUPA_KEY, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const nv = await sb.rpc("meu_nivel");
  if (nv.error || nv.data !== 3) return resp({ ok: false, erro: "sem_permissao" }, 403);

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return resp({ ok: false, erro: "sem_chave" });

  let body: { fotos?: unknown; estoque?: unknown };
  try { body = await req.json(); } catch { return resp({ ok: false, erro: "pedido" }, 400); }
  const fotos = Array.isArray(body.fotos) ? body.fotos.filter((x) => typeof x === "string").slice(0, 6) as string[] : [];
  if (!fotos.length) return resp({ ok: false, erro: "sem_foto" }, 400);
  const nomes = Array.isArray(body.estoque) ? (body.estoque.filter((x) => typeof x === "string") as string[]).slice(0, 400).map((s) => s.slice(0, 60)) : [];

  const imgs: Array<Anthropic.Beta.Messages.BetaImageBlockParam | Anthropic.Beta.Messages.BetaRequestDocumentBlock> = [];
  for (const id of fotos) {
    const d = await sb.storage.from("notas").download(id);
    if (d.error || !d.data) return resp({ ok: false, erro: "foto" });
    const b64 = encodeBase64(new Uint8Array(await d.data.arrayBuffer()));
    if (d.data.type === "application/pdf" || id.toLowerCase().endsWith(".pdf")) {
      imgs.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } });
    } else {
      const type = d.data.type === "image/png" || d.data.type === "image/webp" ? d.data.type : "image/jpeg";
      imgs.push({ type: "image", source: { type: "base64", media_type: type, data: b64 } });
    }
  }

  const client = new Anthropic({ apiKey });
  const texto = PROMPT.replace("{ESTOQUE}", nomes.length ? JSON.stringify(nomes) : "(estoque vazio)");
  try {
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      const r = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
        messages: [{ role: "user", content: [...imgs, { type: "text", text: texto }] }],
      });
      if (r.stop_reason === "schema_enforcement_failed") continue;
      if (r.stop_reason === "refusal") return resp({ ok: false, erro: "nao_leu" });
      if (r.stop_reason !== "end_turn") return resp({ ok: false, erro: "nao_leu" });
      const blocos = r.content.filter((b) => b.type === "text");
      const ultimo = blocos[blocos.length - 1];
      if (!ultimo || ultimo.type !== "text") return resp({ ok: false, erro: "nao_leu" });
      let dados;
      try { dados = JSON.parse(ultimo.text); } catch { continue; }
      if (!dados.legivel) return resp({ ok: false, erro: "ilegivel" });
      return resp({ ok: true, dados });
    }
    return resp({ ok: false, erro: "nao_leu" });
  } catch (e) {
    console.error(e);
    if (e instanceof Anthropic.AuthenticationError) return resp({ ok: false, erro: "chave_invalida" });
    if (e instanceof Anthropic.PermissionDeniedError) return resp({ ok: false, erro: "conta" });
    if (e instanceof Anthropic.RateLimitError) return resp({ ok: false, erro: "ocupado" });
    if (e instanceof Anthropic.BadRequestError) return resp({ ok: false, erro: "conta" });
    if (e instanceof Anthropic.APIError) return resp({ ok: false, erro: "servico" });
    return resp({ ok: false, erro: "servico" });
  }
});
