# FornoLab — Caderno de Fórmulas de Panificação e Confeitaria

Aplicação full-stack monolítica construída com **Next.js (App Router)**, **TypeScript**, **Tailwind CSS** e **Prisma ORM** conectada a **PostgreSQL (Neon)**.

## Funcionalidades do MVP

- **Dashboard de Receitas**: listagem com busca, filtro por categoria (Pães, Fermentação Natural, Confeitaria, Viennoiserie, etc.), indicador de versão atual (`v1`, `v2`, `v3`) e último resultado de fornada.
- **Criador / Editor de Fórmulas**:
  - Título, categoria e mensagem de versão (*commit message*).
  - Tabela dinâmica de ingredientes com marcação de **Farinha Base (100%)** (suporta uma ou múltiplas farinhas base) e cálculo automático da **Porcentagem do Padeiro** em tempo real.
  - **Escala de Bancada (Multiplicador / Peso Total Desejado)**: escala proporcionalmente todos os ingredientes na tela sem alterar a versão salva.
  - Editor Markdown para modo de preparo e notas de fermentação com abas *Escrever / Pré-visualizar*.
- **Histórico de Versões e Diff**:
  - Aba **Histórico** listando todos os commits (`v1`, `v2`, `v3`) com data, resumo e mensagem.
  - Comparação **lado a lado** entre quaisquer duas versões para ingredientes (gramas, `%` e variação Δ) e modo de preparo (diff de linhas estilo GitHub).
- **Diário de Fornada**: área abaixo da receita para registrar notas rápidas sobre resultados reais vinculados a cada versão.

## Ambiente de desenvolvimento (Docker + Neon/PostgreSQL)

1. Instale as dependências:
   ```bash
   npm install
   ```

2. Configure o arquivo `.env` (use `.env.example` como base) com os dados do PostgreSQL e, para testar e-mails localmente com o **MailCatcher**, aponte o SMTP para:
   ```env
   SMTP_HOST="127.0.0.1"
   SMTP_PORT="1025"
   EMAIL_FROM="FornoLab <noreply@fornolab.local>"
   APP_URL="http://localhost:3000"
   ```

3. Suba os serviços locais (`postgres` e `mailcatcher`) ou inicie diretamente com `npm run dev` (que sobe os containers e aguarda ambos responderem antes de abrir o Next.js):
   ```bash
   npm run services:up   # sobe os containers e aguarda ficarem saudáveis
   npm run services:stop # pausa os containers sem removê-los
   npm run services:down # encerra e remove os containers (mantendo o volume do banco)
   ```

4. Sincronize o schema Prisma e gere o Prisma Client:
   ```bash
   npx prisma generate
   npx prisma db push
   ```

5. (Opcional) Popule o banco com 3 receitas de exemplo (com múltiplas versões e diário de fornada):
   ```bash
   npm run db:seed
   ```

6. Inicie o servidor de desenvolvimento (sobe PostgreSQL + MailCatcher, aguarda responderem e executa `next dev`):
   ```bash
   npm run dev
   ```
   A interface web do MailCatcher fica acessível em `http://localhost:1080`.
