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

## Configuração com Neon PostgreSQL

1. Instale as dependências:
   ```bash
   npm install
   ```

2. Configure o arquivo `.env` com a sua *connection string* do **Neon**:
   ```env
   DATABASE_URL="postgresql://USER:PASSWORD@ep-example-pooler.region.aws.neon.tech/neondb?sslmode=require"
   ```

3. Sincronize o schema Prisma e gere o Prisma Client:
   ```bash
   npx prisma generate
   npx prisma db push
   ```

4. (Opcional) Popule o banco com 3 receitas de exemplo (com múltiplas versões e diário de fornada):
   ```bash
   npm run db:seed
   ```

5. Inicie o servidor de desenvolvimento:
   ```bash
   npm run dev
   ```
