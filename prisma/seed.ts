import dotenv from "dotenv";
import { expand } from "dotenv-expand";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password";

expand(dotenv.config());

const prisma = new PrismaClient();

async function main() {
  console.log("Semeando caderno de fórmulas FornoLab...");

  const existing = await prisma.recipe.count();
  if (existing > 0) {
    console.log(`Banco já possui ${existing} receitas. Pulando seed.`);
    return;
  }

  const demoPasswordHash = await hashPassword("fornolab123");

  const clara = await prisma.user.upsert({
    where: { email: "clara@fornolab.app" },
    update: {},
    create: {
      name: "Clara Mendes",
      username: "clara_levain",
      email: "clara@fornolab.app",
      passwordHash: demoPasswordHash,
    },
  });

  const lucas = await prisma.user.upsert({
    where: { email: "lucas@fornolab.app" },
    update: {},
    create: {
      name: "Lucas Ferraz",
      username: "lucas_confeitaria",
      email: "lucas@fornolab.app",
      passwordHash: demoPasswordHash,
    },
  });

  // 1. Pão Campagne de Fermentação Natural (v1 -> v2 -> v3)
  const campagne = await prisma.recipe.create({
    data: {
      authorId: clara.id,
      title: "Pão Campagne Rústico (Levain)",
      category: "Fermentação Natural",
      isPublic: true,
      currentVersionNumber: 3,
    },
  });

  const cV1 = await prisma.recipeVersion.create({
    data: {
      recipeId: campagne.id,
      versionNumber: 1,
      title: "Pão Campagne Rústico (Levain)",
      category: "Fermentação Natural",
      commitMessage: "Fórmula base inicial com 70% de hidratação",
      createdAt: new Date("2026-11-10T09:00:00Z"),
      instructions: `### Autólise e Mistura
1. Misture as farinhas com a água a **26°C** e deixe descansar por **45 min**.
2. Incorpore o levain maduro e o sal; sove em velocidade baixa por 4 minutos.

### Fermentação em Massa (Bulk)
- Temperatura alvo da massa: **25°C**.
- 3 séries de dobras (*coil folds*) a cada 35 minutos.
- Fermentação total em bancada: ~4h até crescer 40%.

### Cocção
- Pré-aquecer panela de ferro a **250°C** por 45 minutos.
- Assar 20 min tampado a 240°C + 22 min destampado a 220°C.`,
      ingredients: {
        create: [
          { name: "Farinha de Trigo T65", weightGrams: 450, isBaseFlour: true, sortOrder: 0 },
          { name: "Farinha Integral Moída em Pedra", weightGrams: 50, isBaseFlour: true, sortOrder: 1 },
          { name: "Água Filtrada", weightGrams: 350, isBaseFlour: false, sortOrder: 2 },
          { name: "Levain Líquido (100%)", weightGrams: 100, isBaseFlour: false, sortOrder: 3 },
          { name: "Sal Marinho", weightGrams: 10, isBaseFlour: false, sortOrder: 4 },
        ],
      },
    },
  });

  const cV2 = await prisma.recipeVersion.create({
    data: {
      recipeId: campagne.id,
      versionNumber: 2,
      title: "Pão Campagne Rústico (Levain)",
      category: "Fermentação Natural",
      commitMessage: "Aumento de integral para 20% e hidratação para 75%",
      createdAt: new Date("2026-11-18T14:30:00Z"),
      instructions: `### Autólise e Mistura
1. Misture as farinhas com **350 g** de água (guarde 25 g para o bassinage) e deixe em autólise por **60 min**.
2. Incorpore o levain maduro, o sal e adicione os **25 g restantes de água** aos poucos.

### Fermentação em Massa (Bulk)
- Temperatura alvo da massa: **25°C**.
- 4 séries de dobras (*coil folds*) a cada 30 minutos.
- Fermentação em bancada: ~4h30 até crescer 50%.
- Retardo a frio: **14h a 4°C** em banneton enfarinhado.

### Cocção
- Pré-aquecer panela de ferro a **250°C** por 45 minutos.
- Assar 20 min tampado a 245°C + 24 min destampado a 220°C.`,
      ingredients: {
        create: [
          { name: "Farinha de Trigo T65", weightGrams: 400, isBaseFlour: true, sortOrder: 0 },
          { name: "Farinha Integral Moída em Pedra", weightGrams: 100, isBaseFlour: true, sortOrder: 1 },
          { name: "Água Filtrada", weightGrams: 375, isBaseFlour: false, sortOrder: 2 },
          { name: "Levain Líquido (100%)", weightGrams: 100, isBaseFlour: false, sortOrder: 3 },
          { name: "Sal Marinho", weightGrams: 10, isBaseFlour: false, sortOrder: 4 },
        ],
      },
    },
  });

  const cV3 = await prisma.recipeVersion.create({
    data: {
      recipeId: campagne.id,
      versionNumber: 3,
      title: "Pão Campagne Rústico (Levain)",
      category: "Fermentação Natural",
      commitMessage: "Toque de centeio (10%), 77% hidratação e mel de florada",
      createdAt: new Date("2026-11-28T11:15:00Z"),
      instructions: `### Autólise e Mistura
1. Misture as farinhas (T65, Integral e Centeio) com **360 g** de água (guarde 25 g para o bassinage) por **60 min**.
2. Incorpore o levain maduro, o mel, o sal e adicione os **25 g restantes de água** aos poucos até massa lisa.

### Fermentação em Massa (Bulk)
- Temperatura alvo da massa: **24,5°C – 25,5°C**.
- 4 séries de dobras (*coil folds*) a cada 30 minutos.
- Fermentação em bancada: ~4h15 até bolhas laterais visíveis e +45% de volume.
- Retardo a frio: **16h a 4°C** em banneton com mistura 50/50 de farinha de arroz e trigo.

### Cocção
- Pré-aquecer panela de ferro a **255°C** por 50 minutos.
- Corte em ângulo de 30° com lâmina curva.
- Assar **20 min tampado a 245°C** + **25 min destampado a 215°C** para crosta caramelizada.`,
      ingredients: {
        create: [
          { name: "Farinha de Trigo T65", weightGrams: 350, isBaseFlour: true, sortOrder: 0 },
          { name: "Farinha Integral Moída em Pedra", weightGrams: 100, isBaseFlour: true, sortOrder: 1 },
          { name: "Farinha de Centeio Clara", weightGrams: 50, isBaseFlour: true, sortOrder: 2 },
          { name: "Água Filtrada", weightGrams: 385, isBaseFlour: false, sortOrder: 3 },
          { name: "Levain Líquido (100%)", weightGrams: 100, isBaseFlour: false, sortOrder: 4 },
          { name: "Mel Silvestre", weightGrams: 10, isBaseFlour: false, sortOrder: 5 },
          { name: "Sal Marinho", weightGrams: 10.5, isBaseFlour: false, sortOrder: 6 },
        ],
      },
    },
  });

  await prisma.bakeLog.createMany({
    data: [
      {
        recipeId: campagne.id,
        authorId: clara.id,
        versionId: cV1.id,
        versionNumber: 1,
        outcome: "ajuste",
        notes: "Miolo uniforme, mas um pouco fechado e casca pálida. Faltou hidratação e mais tempo destampado no forno.",
        bakedAt: new Date("2026-11-12T10:30:00Z"),
      },
      {
        recipeId: campagne.id,
        authorId: clara.id,
        versionId: cV2.id,
        versionNumber: 2,
        outcome: "sucesso",
        notes: "Salto de forno muito melhor! Alvéolos abertos nas bordas e acidez equilibrada com 14h de geladeira.",
        bakedAt: new Date("2026-11-20T08:45:00Z"),
      },
      {
        recipeId: campagne.id,
        authorId: clara.id,
        versionId: cV3.id,
        versionNumber: 3,
        outcome: "excelente",
        notes: "Melhor fornada até agora. O centeio + mel deu uma cor âmbar incrível na casca e aroma complexo. Pestana abriu limpa.",
        bakedAt: new Date("2026-11-30T09:15:00Z"),
      },
    ],
  });

  // 2. Brioche Nanterre Tradicional (v1 -> v2)
  const brioche = await prisma.recipe.create({
    data: {
      authorId: clara.id,
      title: "Brioche Nanterre de Manteiga",
      category: "Viennoiserie",
      isPublic: true,
      currentVersionNumber: 2,
    },
  });

  const bV1 = await prisma.recipeVersion.create({
    data: {
      recipeId: brioche.id,
      versionNumber: 1,
      title: "Brioche Nanterre de Manteiga",
      category: "Viennoiserie",
      commitMessage: "Receita clássica 50% manteiga",
      createdAt: new Date("2026-11-15T16:00:00Z"),
      instructions: `### Sova (Batedeira Planetária)
1. Misture farinha, açúcar, sal, fermento, ovos gelados e leite até formar véu parcial (10 min).
2. Adicione a manteiga em cubos gelados aos poucos até ponto de véu perfeito (~12 min).

### Fermentação
- 1h em temperatura ambiente + 12h em geladeira (4°C).
- Modelar 6 bolas de 85 g em forma inglesa untada.
- Fermentação final: 2h a 26°C.

### Forno
- Pincelar ovo batido e assar a **175°C por 30 minutos**.`,
      ingredients: {
        create: [
          { name: "Farinha de Trigo Forte (W320)", weightGrams: 500, isBaseFlour: true, sortOrder: 0 },
          { name: "Ovos Gelados", weightGrams: 250, isBaseFlour: false, sortOrder: 1 },
          { name: "Leite Integral Gelado", weightGrams: 50, isBaseFlour: false, sortOrder: 2 },
          { name: "Manteiga Extra Sem Sal", weightGrams: 250, isBaseFlour: false, sortOrder: 3 },
          { name: "Açúcar Refinado", weightGrams: 60, isBaseFlour: false, sortOrder: 4 },
          { name: "Fermento Biológico Seco", weightGrams: 6, isBaseFlour: false, sortOrder: 5 },
          { name: "Sal Fino", weightGrams: 10, isBaseFlour: false, sortOrder: 6 },
        ],
      },
    },
  });

  const bV2 = await prisma.recipeVersion.create({
    data: {
      recipeId: brioche.id,
      versionNumber: 2,
      title: "Brioche Nanterre de Manteiga",
      category: "Viennoiserie",
      commitMessage: "Mais ovos (60%), redução do leite e toque de baunilha",
      createdAt: new Date("2026-11-25T10:00:00Z"),
      instructions: `### Sova (Batedeira Planetária)
1. Misture farinha, açúcar, sal, fermento, **ovos gelados (300 g)**, leite e pasta de baunilha até desenvolver glúten firme (10–12 min).
2. Incorpore a manteiga em ponto de pomada firme (14°C) em 4 adições até ponto de véu translúcido.
- **Importante:** não deixar a massa passar de **24°C** na batedeira!

### Fermentação
- 45 min em bancada + 14h em geladeira (4°C) coberta com filme em contato.
- Porcionar 8 bolas de ~115 g e dispor em 2 filas na forma de 25 cm.
- Fermentação final: 2h15 a 26°C até dobrar e quase atingir a borda.

### Forno
- Pincelar mistura de 1 gema + 15 g de creme de leite.
- Assar a **170°C por 32 minutos** (temperatura interna alvo: **92°C**).`,
      ingredients: {
        create: [
          { name: "Farinha de Trigo Forte (W320)", weightGrams: 500, isBaseFlour: true, sortOrder: 0 },
          { name: "Ovos Gelados", weightGrams: 300, isBaseFlour: false, sortOrder: 1 },
          { name: "Leite Integral Gelado", weightGrams: 25, isBaseFlour: false, sortOrder: 2 },
          { name: "Manteiga Extra Sem Sal", weightGrams: 275, isBaseFlour: false, sortOrder: 3 },
          { name: "Açúcar Refinado", weightGrams: 65, isBaseFlour: false, sortOrder: 4 },
          { name: "Fermento Biológico Seco", weightGrams: 6, isBaseFlour: false, sortOrder: 5 },
          { name: "Sal Fino", weightGrams: 10, isBaseFlour: false, sortOrder: 6 },
          { name: "Pasta de Baunilha", weightGrams: 5, isBaseFlour: false, sortOrder: 7 },
        ],
      },
    },
  });

  await prisma.bakeLog.createMany({
    data: [
      {
        recipeId: brioche.id,
        authorId: clara.id,
        versionId: bV1.id,
        versionNumber: 1,
        outcome: "sucesso",
        notes: "Fio bonito, mas poderia ter cor mais dourada no miolo e um pouco mais de riqueza.",
        bakedAt: new Date("2026-11-16T15:00:00Z"),
      },
      {
        recipeId: brioche.id,
        authorId: clara.id,
        versionId: bV2.id,
        versionNumber: 2,
        outcome: "excelente",
        notes: "Miolo desfiando em fibras longas, super aromático com a baunilha. Temperatura interna 92°C deixou extremamente úmido.",
        bakedAt: new Date("2026-11-26T17:20:00Z"),
      },
    ],
  });

  // 3. Financier de Amêndoas & Beurre Noisette (Confeitaria - v1)
  const financier = await prisma.recipe.create({
    data: {
      authorId: lucas.id,
      title: "Financier de Amêndoas e Beurre Noisette",
      category: "Confeitaria",
      isPublic: true,
      currentVersionNumber: 1,
    },
  });

  const fV1 = await prisma.recipeVersion.create({
    data: {
      recipeId: financier.id,
      versionNumber: 1,
      title: "Financier de Amêndoas e Beurre Noisette",
      category: "Confeitaria",
      commitMessage: "Versão inicial equilibrada com farinha de amêndoas tostada",
      createdAt: new Date("2026-11-29T13:10:00Z"),
      instructions: `### Preparo da Manteiga Noisette
1. Derreta a manteiga em fogo médio até espumar, dourar os sólidos do leite e soltar aroma de avelã (**~145°C**).
2. Coe em peneira fina e deixe amornar até **45°C**.

### Massa
1. Misture açúcar de confeiteiro, farinha de amêndoas, farinha de trigo e sal.
2. Adicione as claras em temperatura ambiente (sem bater em neve) e o mel apenas para homogeneizar.
3. Incorpore a manteiga noisette morna em duas vezes.
4. **Descanso obrigatório:** refrigerar a massa por **4h a 12h** para melhor estrutura.

### Cocção
- Preencher forminhas até 85% da altura.
- Assar a **200°C por 12–14 minutos** até bordas bem douradas e centro macio.`,
      ingredients: {
        create: [
          { name: "Farinha de Trigo T45 / Comum", weightGrams: 75, isBaseFlour: true, sortOrder: 0 },
          { name: "Farinha de Amêndoas", weightGrams: 110, isBaseFlour: false, sortOrder: 1 },
          { name: "Açúcar de Confeiteiro", weightGrams: 190, isBaseFlour: false, sortOrder: 2 },
          { name: "Claras de Ovo", weightGrams: 180, isBaseFlour: false, sortOrder: 3 },
          { name: "Manteiga Sem Sal (p/ Noisette)", weightGrams: 165, isBaseFlour: false, sortOrder: 4 },
          { name: "Mel de Florada", weightGrams: 20, isBaseFlour: false, sortOrder: 5 },
          { name: "Flor de Sal", weightGrams: 1.5, isBaseFlour: false, sortOrder: 6 },
        ],
      },
    },
  });

  await prisma.bakeLog.create({
    data: {
      recipeId: financier.id,
      authorId: lucas.id,
      versionId: fV1.id,
      versionNumber: 1,
      outcome: "excelente",
      notes: "12 minutos no forno com convecção deram borda crocante e centro úmido. Renderam 18 unidades em formas médias.",
      bakedAt: new Date("2026-11-30T16:40:00Z"),
    },
  });

  console.log("Seed concluído com sucesso! 2 contas e 3 receitas criadas.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
