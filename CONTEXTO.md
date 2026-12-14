# Contexto · CRM Union (agenciaunionmkt.com.br)

Leia antes de mexer neste projeto. Projeto da Union (agência do JR com o sócio Ale): está na lista de publicação automática, sempre pelo agente `ops`. Mudança em auth, API, Supabase ou formulário público passa pelo `seguranca` antes.

## O que é
CRM da agência Union Marketing. Duas áreas:
- Equipe (`src/pages/admin`): clientes, demandas, calendário de conteúdo, financeiro, leads, reuniões, solicitações, chat, relatórios, assistente e agente de conteúdo.
- Portal do cliente (`src/pages/client`): calendário com aprovação de posts, solicitações, contratos, pagamentos, materiais, reuniões e chat.
O Ale cria as demandas aqui; o painel do JR (painel-jr) espelha as demandas e a rotina do time produz os posts.

## Stack
Vite + React (JS) + React Query + Tailwind 4, Supabase projeto `viijluufnradsjgqctac` (chaves novas `sb_publishable_`/`sb_secret_`). Funções serverless em `api/` na Vercel (`vercel.json` tira `/api` do rewrite do SPA).

## Mapa
- `api/painel-jr.js`: ponte com o painel do JR (Bearer `PAINEL_JR_TOKEN`) e com o agente Muse (Bearer `MUSE_TOKEN`, mesma API): lista, lê, muda status, assina upload e anexa no bucket `anexos`.
- `api/agente-prompts.js`: leitura para a rotina `union-prompts-demandas` (Bearer `AGENTE_PROMPTS_TOKEN`).
- `api/asaas.js` e `asaas-webhook.js`: cobranças em produção (PIX, boleto, assinatura). O webhook valida o pagamento direto na API do Asaas.
- `api/contratos.js` e `contratos-webhook.js`: contratos pelo Autentique.
- `api/sugerir.js`, `criar-demanda-ia.js`, `assistente.js`, `agente-conteudo.js`: IA via Groq (grátis). Nada de API paga.
- `api/notificar-demanda.js`, `limpar-arquivos.js`.
- `supabase/migration_*.sql`: migrações; o JR roda no SQL Editor. RLS em tudo: `is_staff()` e `my_cliente_id()`; equipe vê tudo, cliente só o dele, anônimo nada.

## Rodar
`npm run dev` (Vite). As funções de `api/` só rodam com `vercel dev`; no ar funcionam direto.

## Publicar
- Push em `main` do GitHub `agenciaunionmkt/crm-union` publica no projeto Vercel `crm-union` (time `union-marketing-s-projects`), domínio www.agenciaunionmkt.com.br.
- O `gh` costuma estar em outra conta e o push dá 403. Use só no comando: `GH_TOKEN="$(gh auth token --user agenciaunionmkt)" git -c credential.helper= -c credential.helper='!gh auth git-credential' push`.
- Env var do dashboard da Vercel sobrescreve o `.env` no build. Sempre colar chave, nunca digitar.
- DNS do domínio fica na Vercel. E-mail do Auth sai pelo SMTP do Resend (`acesso@agenciaunionmkt.com.br`).

## Regras
- Nunca guardar senha de terceiro (a coluna `instagram_senha` foi removida de propósito).
- Datas `YYYY-MM-DD`: formatar sem `new Date().toLocaleDateString` (fuso tira um dia).
- Teste de acesso ao portal: e-mail secundário vinculado ao cliente, nunca o e-mail admin (converteria a conta).
- Autocadastro desativado; trigger `handle_new_user` força papel `cliente`.
