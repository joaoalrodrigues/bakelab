import dotenv from "dotenv";
import { expand } from "dotenv-expand";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password";

expand(dotenv.config());

const prisma = new PrismaClient();

function daysAgo(days: number, hourUtc = 10, minuteUtc = 0): Date {
  const date = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  date.setUTCHours(hourUtc, minuteUtc, 0, 0);
  return date;
}

async function main() {
  console.log("Semeando caderno de fórmulas FornoLab...");

  const existing = await prisma.recipe.count();
  if (existing > 0) {
    console.log(`Banco já possui ${existing} receitas. Pulando seed.`);
    return;
  }

  const demoPasswordHash = await hashPassword("fornolab123");

  // Datas de criação de conta sempre anteriores às receitas, versões e diários
  const claraCreatedAt = daysAgo(45, 9, 0);
  const lucasCreatedAt = daysAgo(38, 11, 0);

  const clara = await prisma.user.upsert({
    where: { email: "clara@fornolab.app" },
    update: {},
    create: {
      name: "Clara Mendes",
      username: "clara_levain",
      email: "clara@fornolab.app",
      passwordHash: demoPasswordHash,
      createdAt: claraCreatedAt,
      updatedAt: claraCreatedAt,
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
      createdAt: lucasCreatedAt,
      updatedAt: lucasCreatedAt,
    },
  });

  // 1. Pão Campagne de Fermentação Natural (v1 -> v2 -> v3)
  const campagneV1At = daysAgo(32, 9, 0);
  const campagneLog1At = daysAgo(30, 10, 30);
  const campagneV2At = daysAgo(22, 14, 30);
  const campagneLog2At = daysAgo(20, 8, 45);
  const campagneV3At = daysAgo(12, 11, 15);
  const campagneLog3At = daysAgo(10, 9, 15);

  const campagne = await prisma.recipe.create({
    data: {
      authorId: clara.id,
      title: "Pão Campagne Rústico (Levain)",
      category: "sourdough",
      contentLocale: "pt",
      isPublic: true,
      currentVersionNumber: 3,
      createdAt: campagneV1At,
      updatedAt: campagneV3At,
    },
  });

  const cV1 = await prisma.recipeVersion.create({
    data: {
      recipeId: campagne.id,
      versionNumber: 1,
      title: "Pão Campagne Rústico (Levain)",
      category: "sourdough",
      commitMessage: "Fórmula base inicial com 70% de hidratação",
      yieldUnits: 1,
      yieldUnitWeightGrams: 960,
      yieldPanSize: "Panela de ferro 24 cm",
      createdAt: campagneV1At,
      instructions: `### Autólise e Mistura
1. Misture as farinhas com a água a **26°C** e deixe descansar por **45 min**.
2. Incorpore o levain maduro e o sal; sove em velocidade baixa por 4 minutos.

### Fermentação em Massa (Bulk)
- Temperatura alvo da massa: **25°C**.
- 3 séries de dobras (*coil folds*) a cada 35 minutos.
- Fermentação total em bancada: ~4h até crescer 40%.
- Modele **1 pão de 960 g** em banneton enfarinhado.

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
      category: "sourdough",
      commitMessage: "Aumento de integral para 20% e hidratação para 75%",
      yieldUnits: 1,
      yieldUnitWeightGrams: 985,
      yieldPanSize: "Panela de ferro 24 cm",
      createdAt: campagneV2At,
      instructions: `### Autólise e Mistura
1. Misture as farinhas com **350 g** de água (guarde 25 g para o bassinage) e deixe em autólise por **60 min**.
2. Incorpore o levain maduro, o sal e adicione os **25 g restantes de água** aos poucos.

### Fermentação em Massa (Bulk)
- Temperatura alvo da massa: **25°C**.
- 4 séries de dobras (*coil folds*) a cada 30 minutos.
- Fermentação em bancada: ~4h30 até crescer 50%.
- Modele **1 pão de 985 g** e leve ao retardo a frio por **14h a 4°C** em banneton enfarinhado.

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
      category: "sourdough",
      commitMessage: "Toque de centeio (10%), 77% hidratação e mel de florada",
      yieldUnits: 1,
      yieldUnitWeightGrams: 1005.5,
      yieldPanSize: "Panela de ferro 24 cm",
      createdAt: campagneV3At,
      instructions: `### Autólise e Mistura
1. Misture as farinhas (T65, Integral e Centeio) com **360 g** de água (guarde 25 g para o bassinage) por **60 min**.
2. Incorpore o levain maduro, o mel, o sal e adicione os **25 g restantes de água** aos poucos até massa lisa.

### Fermentação em Massa (Bulk)
- Temperatura alvo da massa: **24,5°C – 25,5°C**.
- 4 séries de dobras (*coil folds*) a cada 30 minutos.
- Fermentação em bancada: ~4h15 até bolhas laterais visíveis e +45% de volume.
- Modele **1 pão de ~1 kg** e leve ao retardo a frio por **16h a 4°C** em banneton com mistura 50/50 de farinha de arroz e trigo.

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
        bakedAt: campagneLog1At,
      },
      {
        recipeId: campagne.id,
        authorId: clara.id,
        versionId: cV2.id,
        versionNumber: 2,
        outcome: "sucesso",
        notes: "Salto de forno muito melhor! Alvéolos abertos nas bordas e acidez equilibrada com 14h de geladeira.",
        bakedAt: campagneLog2At,
      },
      {
        recipeId: campagne.id,
        authorId: clara.id,
        versionId: cV3.id,
        versionNumber: 3,
        outcome: "excelente",
        notes: "Melhor fornada até agora. O centeio + mel deu uma cor âmbar incrível na casca e aroma complexo. Pestana abriu limpa.",
        bakedAt: campagneLog3At,
      },
    ],
  });

  // 2. Brioche Nanterre Tradicional (v1 -> v2)
  const briocheV1At = daysAgo(27, 16, 0);
  const briocheLog1At = daysAgo(26, 15, 0);
  const briocheV2At = daysAgo(15, 10, 0);
  const briocheLog2At = daysAgo(14, 17, 20);

  const brioche = await prisma.recipe.create({
    data: {
      authorId: clara.id,
      title: "Brioche Nanterre de Manteiga",
      category: "viennoiserie",
      contentLocale: "pt",
      isPublic: true,
      currentVersionNumber: 2,
      createdAt: briocheV1At,
      updatedAt: briocheV2At,
    },
  });

  // Massa v1 = 500 + 250 + 64 + 250 + 60 + 6 + 10 = 1140 g (2 formas de 570 g = 12 bolas de 95 g)
  // Finalização v1 = 50 g (ovo batido para pincelar)
  const bV1 = await prisma.recipeVersion.create({
    data: {
      recipeId: brioche.id,
      versionNumber: 1,
      title: "Brioche Nanterre de Manteiga",
      category: "viennoiserie",
      commitMessage: "Receita clássica 50% manteiga (rendimento de 2 formas)",
      yieldUnits: 2,
      yieldUnitWeightGrams: 570,
      yieldPanSize: "2 formas inglesas de 22 cm (6 bolas de 95 g cada)",
      createdAt: briocheV1At,
      instructions: `### Sova (Batedeira Planetária)
1. Misture farinha, açúcar, sal, fermento, ovos gelados e leite até formar véu parcial (10 min).
2. Adicione a manteiga em cubos gelados aos poucos até ponto de véu perfeito (~12 min).

### Fermentação e Modelagem
- 1h em temperatura ambiente + 12h em geladeira (4°C).
- Porcione os **1,14 kg de massa** em **12 bolas de 95 g** e distribua em **2 formas inglesas de 22 cm** untadas (6 bolas / 570 g por forma).
- Fermentação final: 2h a 26°C.

### Forno
- Pincele com o **ovo batido** da seção de finalização e asse a **175°C por 30 minutos**.`,
      ingredients: {
        create: [
          { name: "Farinha de Trigo Forte (W320)", weightGrams: 500, groupName: "Massa", isBaseFlour: true, sortOrder: 0 },
          { name: "Ovos Gelados", weightGrams: 250, groupName: "Massa", isBaseFlour: false, sortOrder: 1 },
          { name: "Leite Integral Gelado", weightGrams: 64, groupName: "Massa", isBaseFlour: false, sortOrder: 2 },
          { name: "Manteiga Extra Sem Sal", weightGrams: 250, groupName: "Massa", isBaseFlour: false, sortOrder: 3 },
          { name: "Açúcar Refinado", weightGrams: 60, groupName: "Massa", isBaseFlour: false, sortOrder: 4 },
          { name: "Fermento Biológico Seco", weightGrams: 6, groupName: "Massa", isBaseFlour: false, sortOrder: 5 },
          { name: "Sal Fino", weightGrams: 10, groupName: "Massa", isBaseFlour: false, sortOrder: 6 },
          { name: "Ovo Batido (para pincelar)", weightGrams: 50, groupName: "Finalização", isBaseFlour: false, sortOrder: 7 },
        ],
      },
    },
  });

  // Massa v2 = 500 + 300 + 34 + 275 + 70 + 6 + 10 + 5 = 1200 g (2 formas de 600 g = 16 bolas de 75 g)
  // Finalização v2 = 20 g gema + 15 g creme de leite = 35 g
  const bV2 = await prisma.recipeVersion.create({
    data: {
      recipeId: brioche.id,
      versionNumber: 2,
      title: "Brioche Nanterre de Manteiga",
      category: "viennoiserie",
      commitMessage: "Mais ovos (60%), redução do leite e toque de baunilha",
      yieldUnits: 2,
      yieldUnitWeightGrams: 600,
      yieldPanSize: "2 formas inglesas de 25 cm (8 bolas de 75 g cada)",
      createdAt: briocheV2At,
      instructions: `### Sova (Batedeira Planetária)
1. Misture farinha, açúcar, sal, fermento, **ovos gelados (300 g)**, leite e pasta de baunilha até desenvolver glúten firme (10–12 min).
2. Incorpore a manteiga em ponto de pomada firme (14°C) em 4 adições até ponto de véu translúcido.
- **Importante:** não deixar a massa passar de **24°C** na batedeira!

### Fermentação e Modelagem
- 45 min em bancada + 14h em geladeira (4°C) coberta com filme em contato.
- Porcione os **1,2 kg de massa** em **16 bolas de 75 g** e disponha em **2 formas de 25 cm** (8 bolas em 2 filas / 600 g por forma).
- Fermentação final: 2h15 a 26°C até dobrar e quase atingir a borda.

### Forno
- Pincele com a mistura da seção de finalização (**20 g de gema + 15 g de creme de leite**).
- Asse a **170°C por 32 minutos** (temperatura interna alvo: **92°C**).`,
      ingredients: {
        create: [
          { name: "Farinha de Trigo Forte (W320)", weightGrams: 500, groupName: "Massa", isBaseFlour: true, sortOrder: 0 },
          { name: "Ovos Gelados", weightGrams: 300, groupName: "Massa", isBaseFlour: false, sortOrder: 1 },
          { name: "Leite Integral Gelado", weightGrams: 34, groupName: "Massa", isBaseFlour: false, sortOrder: 2 },
          { name: "Manteiga Extra Sem Sal", weightGrams: 275, groupName: "Massa", isBaseFlour: false, sortOrder: 3 },
          { name: "Açúcar Refinado", weightGrams: 70, groupName: "Massa", isBaseFlour: false, sortOrder: 4 },
          { name: "Fermento Biológico Seco", weightGrams: 6, groupName: "Massa", isBaseFlour: false, sortOrder: 5 },
          { name: "Sal Fino", weightGrams: 10, groupName: "Massa", isBaseFlour: false, sortOrder: 6 },
          { name: "Pasta de Baunilha", weightGrams: 5, groupName: "Massa", isBaseFlour: false, sortOrder: 7 },
          { name: "Gema de Ovo (para pincelar)", weightGrams: 20, groupName: "Finalização", isBaseFlour: false, sortOrder: 8 },
          { name: "Creme de Leite (para pincelar)", weightGrams: 15, groupName: "Finalização", isBaseFlour: false, sortOrder: 9 },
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
        bakedAt: briocheLog1At,
      },
      {
        recipeId: brioche.id,
        authorId: clara.id,
        versionId: bV2.id,
        versionNumber: 2,
        outcome: "excelente",
        notes: "Miolo desfiando em fibras longas, super aromático com a baunilha. Temperatura interna 92°C deixou extremamente úmido.",
        bakedAt: briocheLog2At,
      },
    ],
  });

  // 3. Financier de Amêndoas & Beurre Noisette (Confeitaria - v1)
  const financierV1At = daysAgo(11, 13, 10);
  const financierLog1At = daysAgo(10, 16, 40);

  const financier = await prisma.recipe.create({
    data: {
      authorId: lucas.id,
      title: "Financier de Amêndoas e Beurre Noisette",
      category: "pastry",
      contentLocale: "pt",
      isPublic: true,
      currentVersionNumber: 1,
      createdAt: financierV1At,
      updatedAt: financierV1At,
    },
  });

  // Total cru = 741,5 g; ao dourar 165 g de manteiga evaporam ~30 g de água -> ~711 g de massa (18 unidades × ~39,5 g)
  const fV1 = await prisma.recipeVersion.create({
    data: {
      recipeId: financier.id,
      versionNumber: 1,
      title: "Financier de Amêndoas e Beurre Noisette",
      category: "pastry",
      commitMessage: "Versão inicial equilibrada com farinha de amêndoas tostada",
      yieldUnits: 18,
      yieldUnitWeightGrams: 40,
      yieldPanSize: "18 formas de financier médias",
      createdAt: financierV1At,
      instructions: `### Preparo da Manteiga Noisette
1. Derreta a manteiga em fogo médio até espumar, dourar os sólidos do leite e soltar aroma de avelã (**~145°C**).
2. Coe em peneira fina e deixe amornar até **45°C** (a evaporação da água reduz a manteiga para ~135 g).

### Massa
1. Misture açúcar de confeiteiro, farinha de amêndoas, farinha de trigo e sal.
2. Adicione as claras em temperatura ambiente (sem bater em neve) e o mel apenas para homogeneizar.
3. Incorpore a manteiga noisette morna em duas vezes (massa final de ~710 g).
4. **Descanso obrigatório:** refrigerar a massa por **4h a 12h** para melhor estrutura.

### Cocção
- Distribua cerca de **40 g de massa** por forminha (rendimento de **18 unidades**, até 85% da altura).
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
      notes: "12 minutos no forno com convecção deram borda crocante e centro úmido. Renderam 18 unidades de ~40 g em formas médias.",
      bakedAt: financierLog1At,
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
