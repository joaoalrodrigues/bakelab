import crypto from "node:crypto";
import dotenv from "dotenv";
import { expand } from "dotenv-expand";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password";

expand(dotenv.config());

const prisma = new PrismaClient();

const CURATOR_NAME = "FornoLab";
const CURATOR_USERNAME = "fornolab";
const CURATOR_EMAIL = "acervo@fornolab.app";
const CURATOR_BIO =
  "Acervo oficial de fórmulas-base da comunidade FornoLab. Receitas clássicas em gramas e porcentagem do padeiro, com histórico de versões e notas práticas de fornada para estudar e adaptar.";

function daysAgo(days: number, hourUtc = 10, minuteUtc = 0): Date {
  const date = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  date.setUTCHours(hourUtc, minuteUtc, 0, 0);
  return date;
}

interface SeedIngredient {
  name: string;
  weightGrams: number;
  groupName?: string | null;
  ingredientType?: string | null;
  isBaseFlour: boolean;
  isPreferment?: boolean;
  prefermentType?: string | null;
  prefermentHydrationPct?: number | null;
  prefermentFlourGrams?: number | null;
  prefermentWaterGrams?: number | null;
  hydrationContributionPct?: number | null;
  isSalt?: boolean | null;
}

interface SeedVersion {
  versionNumber: number;
  title: string;
  category: string;
  commitMessage: string;
  instructions: string;
  yieldUnits: number | null;
  yieldUnitWeightGrams: number | null;
  yieldPanSize: string | null;
  percentageBaseMode: "total_flour" | "custom_base" | "total_weight";
  showHydration: boolean;
  prefermentGroups?: string[];
  createdAt: Date;
  ingredients: SeedIngredient[];
}

interface SeedBakeLog {
  versionNumber: number;
  outcome: "excelente" | "sucesso" | "ajuste" | "falha";
  ovenTempC: number | null;
  bakeTimeMinutes: number | null;
  fermentationTime: string | null;
  ambientTempC: number | null;
  doughTempC: number | null;
  scaleUsed: string | null;
  notes: string;
  bakedAt: Date;
}

interface SeedRecipe {
  title: string;
  category: string;
  versions: SeedVersion[];
  bakeLogs: SeedBakeLog[];
}

const COMMUNITY_RECIPES: SeedRecipe[] = [
  // =========================================================================
  // 1. PANIFICAÇÃO NATURAL — Pão de Campanha (75% hidratação) [v1 + v2 + 2 logs]
  // =========================================================================
  {
    title: "Pão de Campanha (75% hidratação)",
    category: "sourdough",
    versions: [
      {
        versionNumber: 1,
        title: "Pão de Campanha (75% hidratação)",
        category: "sourdough",
        commitMessage:
          "Fórmula-base com 70% de hidratação total e 9% de farinha integral",
        yieldUnits: 1,
        yieldUnitWeightGrams: 946,
        yieldPanSize: "Panela de ferro 24 cm",
        percentageBaseMode: "total_flour",
        showHydration: true,
        prefermentGroups: [],
        createdAt: daysAgo(40, 9, 0),
        instructions: `### Autólise e Mistura
1. Misture as farinhas com a água a **26°C** até hidratar totalmente e deixe em autólise por **45 min**.
2. Incorpore o levain maduro (no pico de volume) e o sal; misture até a massa ficar homogênea e lisa.

### Fermentação em Massa
- Temperatura alvo da massa: **25°C**.
- Realize **3 séries de dobras** a cada **35 min**.
- Mantenha em bancada por cerca de **4h** no total, até crescer **40%**.
- Pré-modele, descanse **20 min** e modele **1 pão de 946 g** em banneton enfarinhado.
- Leve à geladeira por **12h a 4°C**.

### Forno
- Pré-aqueça a panela de ferro a **250°C** por **45 min**.
- Faça um corte longitudinal em ângulo de 30°.
- Asse **20 min tampado a 240°C** e mais **22 min destampado a 220°C**.
- Deixe esfriar sobre grade por pelo menos **2h** antes de fatiar.`,
        // Total farinha: 450 + 50 + 50 (levain) = 550 g
        // Total água: 335 + 50 (levain) = 385 g -> 70,0% exato
        // Sal: 11 / 550 = 2,0% exato | Peso total: 946 g
        ingredients: [
          {
            name: "Farinha de Trigo T65",
            weightGrams: 450,
            ingredientType: "flour",
            isBaseFlour: true,
          },
          {
            name: "Farinha de Trigo Integral",
            weightGrams: 50,
            ingredientType: "flour",
            isBaseFlour: true,
          },
          {
            name: "Água Filtrada",
            weightGrams: 335,
            ingredientType: "liquid",
            hydrationContributionPct: 100,
            isBaseFlour: false,
          },
          {
            name: "Levain Líquido (100%)",
            weightGrams: 100,
            ingredientType: "preferment",
            isBaseFlour: false,
            isPreferment: true,
            prefermentType: "levain",
            prefermentHydrationPct: 100,
            prefermentFlourGrams: 50,
            prefermentWaterGrams: 50,
          },
          {
            name: "Sal Marinho",
            weightGrams: 11,
            ingredientType: "salt",
            isBaseFlour: false,
            isSalt: true,
          },
        ],
      },
      {
        versionNumber: 2,
        title: "Pão de Campanha (75% hidratação)",
        category: "sourdough",
        commitMessage:
          "Ajuste para 75% de hidratação total, 18% de integral e 16h a frio",
        yieldUnits: 1,
        yieldUnitWeightGrams: 991,
        yieldPanSize: "Panela de ferro 24 cm",
        percentageBaseMode: "total_flour",
        showHydration: true,
        prefermentGroups: [],
        createdAt: daysAgo(28, 11, 0),
        instructions: `### Autólise e Mistura
1. Misture as farinhas com **335 g** de água (reserve **25 g** para o ajuste final) e descanse por **60 min**.
2. Adicione o levain maduro, o sal e incorpore os **25 g restantes de água** aos poucos até massa elástica.

### Fermentação em Massa
- Temperatura alvo da massa: **24,5°C – 25,5°C**.
- Realize **4 séries de dobras** a cada **30 min**.
- Complete cerca de **4h30** em temperatura ambiente até notar bolhas nas laterais e aumento de **45–50%** no volume.
- Modele com boa tensão (**1 pão de 991 g**) e transfira para banneton enfarinhado com mistura 50/50 de farinha de arroz e trigo.
- Retardo a frio: **16h a 4°C**.

### Forno
- Pré-aqueça a panela de ferro a **255°C** por **50 min**.
- Corte com lâmina inclinada a 30° e borrife leve névoa de água antes de tampar.
- Asse **20 min tampado a 245°C** e **24 min destampado a 215°C** até crosta castanha intensa.
- Aguarde esfriar completamente sobre grade antes de cortar.`,
        // Total farinha: 400 + 100 + 60 (levain) = 560 g
        // Total água: 360 + 60 (levain) = 420 g -> 75,0% exato
        // Sal: 11 / 560 = 1,96% | Peso total: 991 g
        ingredients: [
          {
            name: "Farinha de Trigo T65",
            weightGrams: 400,
            ingredientType: "flour",
            isBaseFlour: true,
          },
          {
            name: "Farinha de Trigo Integral",
            weightGrams: 100,
            ingredientType: "flour",
            isBaseFlour: true,
          },
          {
            name: "Água Filtrada",
            weightGrams: 360,
            ingredientType: "liquid",
            hydrationContributionPct: 100,
            isBaseFlour: false,
          },
          {
            name: "Levain Líquido (100%)",
            weightGrams: 120,
            ingredientType: "preferment",
            isBaseFlour: false,
            isPreferment: true,
            prefermentType: "levain",
            prefermentHydrationPct: 100,
            prefermentFlourGrams: 60,
            prefermentWaterGrams: 60,
          },
          {
            name: "Sal Marinho",
            weightGrams: 11,
            ingredientType: "salt",
            isBaseFlour: false,
            isSalt: true,
          },
        ],
      },
    ],
    bakeLogs: [
      {
        versionNumber: 1,
        outcome: "ajuste",
        ovenTempC: 240,
        bakeTimeMinutes: 42,
        fermentationTime: "4h em bancada + 12h a 4°C",
        ambientTempC: 24,
        doughTempC: 25,
        scaleUsed: "1x",
        notes:
          "Miolo macio e sabor equilibrado, porém um pouco fechado para pão de campanha e crosta clara nas laterais. Vale subir a hidratação para 75% e prolongar o forno destampado.",
        bakedAt: daysAgo(38, 10, 30),
      },
      {
        versionNumber: 2,
        outcome: "excelente",
        ovenTempC: 245,
        bakeTimeMinutes: 44,
        fermentationTime: "4h30 em bancada + 16h a 4°C",
        ambientTempC: 23.5,
        doughTempC: 25,
        scaleUsed: "1x",
        notes:
          "Salto de forno muito superior e pestana bem definida. Miolo aerado e elástico, com ótima umidade no dia seguinte. Crosta fina e crocante de cor âmbar escura.",
        bakedAt: daysAgo(26, 9, 15),
      },
    ],
  },

  // =========================================================================
  // 2. PANIFICAÇÃO NATURAL — Pão de Forma Rústico [v1]
  // =========================================================================
  {
    title: "Pão de Forma Rústico",
    category: "sourdough",
    versions: [
      {
        versionNumber: 1,
        title: "Pão de Forma Rústico",
        category: "sourdough",
        commitMessage:
          "Fórmula macia com leite, manteiga e mel para forma inglesa de 25 cm",
        yieldUnits: 1,
        yieldUnitWeightGrams: 1011,
        yieldPanSize: "Forma inglesa 25 × 11 × 8 cm",
        percentageBaseMode: "total_flour",
        showHydration: true,
        prefermentGroups: [],
        createdAt: daysAgo(35, 10, 0),
        instructions: `### Mistura e Sova
1. Misture as farinhas, a água, o leite e o levain maduro; deixe descansar por **30 min**.
2. Acrescente o mel e o sal e sove até formar massa coesa (cerca de **6 min** na batedeira em velocidade baixa).
3. Com a massa em estrutura, incorpore a manteiga em cubos gelados aos poucos até atingir ponto de véu.

### Fermentação e Modelagem
- Temperatura alvo da massa: **25°C – 26°C**.
- Faça **2 dobras** nos primeiros **60 min**.
- Fermente em bancada até crescer **60%** (~3h30 a 4h).
- Abra em retângulo, enrole com firmeza em formato de cilindro (**1011 g**) e acomode na forma untada com a emenda para baixo.
- Fermentação final: **12h a 4°C** ou **3h a 26°C**, até a massa ultrapassar **1,5 cm** acima da borda da forma.

### Forno
- Asse em forno pré-aquecido a **195°C por 38–42 min**, até cor dourada uniforme e temperatura interna de **94°C**.
- Desenforme após **5 min** e deixe esfriar completamente sobre grade antes de fatiar.`,
        // Total farinha: 450 + 50 + 50 (levain) = 550 g
        // Água efetiva: 280 + 50 (levain) + 60,9 (leite 87%) + 4,8 (manteiga 16%) + 3,4 (mel 17%) = 399,1 g -> ~72,6%
        // Sal: 11 / 550 = 2,0% | Peso total: 1011 g
        ingredients: [
          {
            name: "Farinha de Trigo Forte",
            weightGrams: 450,
            ingredientType: "flour",
            isBaseFlour: true,
          },
          {
            name: "Farinha de Trigo Integral",
            weightGrams: 50,
            ingredientType: "flour",
            isBaseFlour: true,
          },
          {
            name: "Água Filtrada",
            weightGrams: 280,
            ingredientType: "liquid",
            hydrationContributionPct: 100,
            isBaseFlour: false,
          },
          {
            name: "Leite Integral",
            weightGrams: 70,
            ingredientType: "dairy",
            hydrationContributionPct: 87,
            isBaseFlour: false,
          },
          {
            name: "Levain Líquido (100%)",
            weightGrams: 100,
            ingredientType: "preferment",
            isBaseFlour: false,
            isPreferment: true,
            prefermentType: "levain",
            prefermentHydrationPct: 100,
            prefermentFlourGrams: 50,
            prefermentWaterGrams: 50,
          },
          {
            name: "Manteiga Sem Sal",
            weightGrams: 30,
            ingredientType: "fat",
            hydrationContributionPct: 16,
            isBaseFlour: false,
          },
          {
            name: "Mel Silvestre",
            weightGrams: 20,
            ingredientType: "sugar",
            hydrationContributionPct: 17,
            isBaseFlour: false,
          },
          {
            name: "Sal Marinho",
            weightGrams: 11,
            ingredientType: "salt",
            isBaseFlour: false,
            isSalt: true,
          },
        ],
      },
    ],
    bakeLogs: [],
  },

  // =========================================================================
  // 3. PANIFICAÇÃO NATURAL — Focaccia de Alta Hidratação (80%) [v1 + v2 + 2 logs]
  // =========================================================================
  {
    title: "Focaccia de Alta Hidratação (80%)",
    category: "sourdough",
    versions: [
      {
        versionNumber: 1,
        title: "Focaccia de Alta Hidratação (80%)",
        category: "sourdough",
        commitMessage:
          "Versão base com 75% de hidratação e fermentação fria de 16h",
        yieldUnits: 1,
        yieldUnitWeightGrams: 905,
        yieldPanSize: "Assadeira retangular 30 × 40 cm",
        percentageBaseMode: "total_flour",
        showHydration: true,
        prefermentGroups: [],
        createdAt: daysAgo(34, 14, 0),
        instructions: `### Mistura e Desenvolvimento
1. Misture a farinha com **300 g** de água gelada e descanse por **40 min**.
2. Incorpore o levain maduro, o sal e os **25 g restantes de água** aos poucos.
3. Adicione o azeite da massa por último, apertando e dobrando até absorver completamente.

### Fermentação
- Faça **3 séries de dobras** suaves a cada **30 min**.
- Mantenha em bancada por mais **2h** a **25°C** e leve à geladeira por **16h a 4°C**.
- Transfira para a assadeira untada com parte do azeite de finalização e deixe crescer em temperatura ambiente por **2h30** até preencher os cantos e formar bolhas.

### Finalização e Forno
- Regue com o restante do azeite, pressione com a ponta dos dedos formando cavidades e finalize com alecrim e flor de sal.
- Asse a **230°C por 22–25 min** até dourar por cima e embaixo.`,
        // Total farinha: 450 + 50 (levain) = 500 g
        // Total água: 325 + 50 (levain) = 375 g -> 75,0% exato
        // Massa: 905 g | Finalização: 32 g
        ingredients: [
          {
            name: "Farinha de Trigo Forte",
            weightGrams: 450,
            groupName: "Massa",
            ingredientType: "flour",
            isBaseFlour: true,
          },
          {
            name: "Água Gelada",
            weightGrams: 325,
            groupName: "Massa",
            ingredientType: "liquid",
            hydrationContributionPct: 100,
            isBaseFlour: false,
          },
          {
            name: "Levain Líquido (100%)",
            weightGrams: 100,
            groupName: "Massa",
            ingredientType: "preferment",
            isBaseFlour: false,
            isPreferment: true,
            prefermentType: "levain",
            prefermentHydrationPct: 100,
            prefermentFlourGrams: 50,
            prefermentWaterGrams: 50,
          },
          {
            name: "Azeite de Oliva Extravirgem",
            weightGrams: 20,
            groupName: "Massa",
            ingredientType: "fat",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Sal Marinho",
            weightGrams: 10,
            groupName: "Massa",
            ingredientType: "salt",
            isBaseFlour: false,
            isSalt: true,
          },
          {
            name: "Azeite de Oliva (forma e cobertura)",
            weightGrams: 25,
            groupName: "Finalização",
            ingredientType: "fat",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Alecrim Fresco",
            weightGrams: 4,
            groupName: "Finalização",
            ingredientType: "other",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Flor de Sal",
            weightGrams: 3,
            groupName: "Finalização",
            ingredientType: "salt",
            hydrationContributionPct: 0,
            isBaseFlour: false,
            isSalt: true,
          },
        ],
      },
      {
        versionNumber: 2,
        title: "Focaccia de Alta Hidratação (80%)",
        category: "sourdough",
        commitMessage:
          "Elevação para 80% de hidratação, 10% de sêmola e 24h a frio",
        yieldUnits: 1,
        yieldUnitWeightGrams: 935,
        yieldPanSize: "Assadeira retangular 30 × 40 cm",
        percentageBaseMode: "total_flour",
        showHydration: true,
        prefermentGroups: [],
        createdAt: daysAgo(22, 15, 0),
        instructions: `### Mistura e Autólise
1. Misture a farinha forte e a sêmola com **320 g** de água gelada e descanse por **45 min**.
2. Incorpore o levain maduro, o sal e adicione os **30 g restantes de água** aos poucos até a massa ficar brilhante e bem extensível.
3. Incorpore o azeite da massa gradualmente com dobras vigorosas.

### Fermentação Longa
- Faça **4 séries de dobras** a cada **30 min** (temperatura da massa: **24°C – 25°C**).
- Refrigere em recipiente untado por **24h a 4°C** para desenvolver bolhas e aroma mais intenso.
- Despeje na assadeira bem untada, dobre em envelope sem rasgar e deixe crescer por **3h a 25°C** até encher de bolhas na superfície.

### Finalização e Forno
- Regue com o azeite restante, pressione com dedos firmes e distribua alecrim e flor de sal.
- Asse no terço inferior do forno a **245°C por 20–22 min** para garantir base bem crocante e topo dourado.`,
        // Total farinha: 400 + 50 + 50 (levain) = 500 g
        // Total água: 350 + 50 (levain) = 400 g -> 80,0% exato
        // Massa: 935 g | Finalização: 37 g
        ingredients: [
          {
            name: "Farinha de Trigo Forte",
            weightGrams: 400,
            groupName: "Massa",
            ingredientType: "flour",
            isBaseFlour: true,
          },
          {
            name: "Farinha de Sêmola de Trigo Duro",
            weightGrams: 50,
            groupName: "Massa",
            ingredientType: "flour",
            isBaseFlour: true,
          },
          {
            name: "Água Gelada",
            weightGrams: 350,
            groupName: "Massa",
            ingredientType: "liquid",
            hydrationContributionPct: 100,
            isBaseFlour: false,
          },
          {
            name: "Levain Líquido (100%)",
            weightGrams: 100,
            groupName: "Massa",
            ingredientType: "preferment",
            isBaseFlour: false,
            isPreferment: true,
            prefermentType: "levain",
            prefermentHydrationPct: 100,
            prefermentFlourGrams: 50,
            prefermentWaterGrams: 50,
          },
          {
            name: "Azeite de Oliva Extravirgem",
            weightGrams: 25,
            groupName: "Massa",
            ingredientType: "fat",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Sal Marinho",
            weightGrams: 10,
            groupName: "Massa",
            ingredientType: "salt",
            isBaseFlour: false,
            isSalt: true,
          },
          {
            name: "Azeite de Oliva (forma e cobertura)",
            weightGrams: 30,
            groupName: "Finalização",
            ingredientType: "fat",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Alecrim Fresco",
            weightGrams: 4,
            groupName: "Finalização",
            ingredientType: "other",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Flor de Sal",
            weightGrams: 3,
            groupName: "Finalização",
            ingredientType: "salt",
            hydrationContributionPct: 0,
            isBaseFlour: false,
            isSalt: true,
          },
        ],
      },
    ],
    bakeLogs: [
      {
        versionNumber: 1,
        outcome: "ajuste",
        ovenTempC: 230,
        bakeTimeMinutes: 25,
        fermentationTime: "3h30 em bancada + 16h a 4°C",
        ambientTempC: 23,
        doughTempC: 24.5,
        scaleUsed: "1x",
        notes:
          "Bom sabor e fundo crocante, mas o miolo ficou mais denso que o esperado no centro. Aumentar a água para 80% e assar mais quente deve abrir melhor a estrutura.",
        bakedAt: daysAgo(32, 16, 0),
      },
      {
        versionNumber: 2,
        outcome: "excelente",
        ovenTempC: 245,
        bakeTimeMinutes: 21,
        fermentationTime: "4h em bancada + 24h a 4°C",
        ambientTempC: 25,
        doughTempC: 25,
        scaleUsed: "1x",
        notes:
          "Alvéolos grandes e leves por toda a assadeira. A sêmola ajudou na crocância da base sem ressecar o miolo. Melhor resultado no terço inferior do forno.",
        bakedAt: daysAgo(20, 17, 15),
      },
    ],
  },

  // =========================================================================
  // 4. PANIFICAÇÃO / MASSAS — Pizza Napolitana (Poolish) [v1 + v2 + 2 logs]
  // =========================================================================
  {
    title: "Pizza Napolitana (Poolish)",
    category: "pasta_pizza",
    versions: [
      {
        versionNumber: 1,
        title: "Pizza Napolitana (Poolish)",
        category: "pasta_pizza",
        commitMessage:
          "Poolish de 30% da farinha com 65% de hidratação total (3 discos)",
        yieldUnits: 3,
        yieldUnitWeightGrams: 280,
        yieldPanSize: "3 discos de ~28 cm",
        percentageBaseMode: "total_flour",
        showHydration: true,
        prefermentGroups: ["poolish"],
        createdAt: daysAgo(31, 18, 0),
        instructions: `### Poolish (Véspera)
1. Misture a farinha, a água, o fermento e o mel em pote tampado.
2. Deixe **1h em temperatura ambiente** (22–24°C) e transfira para a geladeira por **16h a 4°C**, até ficar bem borbulhante.

### Massa Final
1. Dissolva todo o poolish na água gelada e adicione a farinha Tipo 00.
2. Misture até incorporar, acrescente o sal e sove por **8 min** até superfície lisa.
3. Descanse **30 min**, faça uma dobra rápida para tensionar e leve à geladeira por **24h a 4°C** em pote fechado.

### Boleamento e Forno
- Retire da geladeira **3h antes** de assar e boleie **3 esferas de 280 g**.
- Abra à mão preservando a borda aerada.
- Em forno doméstico com pedra/chapa: pré-aqueça a **260°C (ou temperatura máxima)** por **50 min** e asse por **6–8 min**. Em forno de pizza (**430–450°C**): **60–90 s**.`,
        // Total farinha: 150 (poolish) + 350 (massa) = 500 g
        // Total água: 150 (poolish) + 175 (massa) + 0,17 (mel) = 325,2 g -> 65,0%
        // Sal: 13 / 500 = 2,6% | Peso total: 840 g (3 × 280 g)
        ingredients: [
          {
            name: "Farinha de Trigo Tipo 00",
            weightGrams: 150,
            groupName: "Poolish",
            ingredientType: "flour",
            isBaseFlour: true,
          },
          {
            name: "Água Filtrada",
            weightGrams: 150,
            groupName: "Poolish",
            ingredientType: "liquid",
            hydrationContributionPct: 100,
            isBaseFlour: false,
          },
          {
            name: "Fermento Biológico Seco",
            weightGrams: 1,
            groupName: "Poolish",
            ingredientType: "yeast",
            isBaseFlour: false,
          },
          {
            name: "Mel",
            weightGrams: 1,
            groupName: "Poolish",
            ingredientType: "sugar",
            hydrationContributionPct: 17,
            isBaseFlour: false,
          },
          {
            name: "Farinha de Trigo Tipo 00",
            weightGrams: 350,
            groupName: "Massa",
            ingredientType: "flour",
            isBaseFlour: true,
          },
          {
            name: "Água Gelada",
            weightGrams: 175,
            groupName: "Massa",
            ingredientType: "liquid",
            hydrationContributionPct: 100,
            isBaseFlour: false,
          },
          {
            name: "Sal Marinho Fino",
            weightGrams: 13,
            groupName: "Massa",
            ingredientType: "salt",
            isBaseFlour: false,
            isSalt: true,
          },
        ],
      },
      {
        versionNumber: 2,
        title: "Pizza Napolitana (Poolish)",
        category: "pasta_pizza",
        commitMessage:
          "Poolish ampliado para 40%, 70% de hidratação e maturação de 48h",
        yieldUnits: 3,
        yieldUnitWeightGrams: 289,
        yieldPanSize: "3 discos de ~30 cm",
        percentageBaseMode: "total_flour",
        showHydration: true,
        prefermentGroups: ["poolish"],
        createdAt: daysAgo(18, 19, 0),
        instructions: `### Poolish (Véspera)
1. Misture a farinha Tipo 00, a água, o fermento e o mel até não restar grumos.
2. Deixe **1h em bancada** e leve à geladeira por **16–18h a 4°C**.

### Massa Final
1. Dissolva o poolish na água gelada, misture a farinha restante e faça autólise curta de **20 min**.
2. Acrescente o sal e sove com dobras na bancada até ficar lisa e elástica (temperatura final **23°C – 24°C**).
3. Realize **2 dobras** espaçadas em **20 min**, feche em bola lisa e mature por **48h a 4°C**.

### Boleamento e Forno
- Porcione em **3 bolas de ~289 g** e descanse em caixa fechada por **3h30 a 22–24°C** antes de abrir.
- Abra delicadamente com farinha de sêmola fina para não achatar a borda.
- Em forno doméstico com chapa de aço a **265°C**: **5–6 min** (use o grill nos últimos 90 s para pigmentar a borda). Em forno de pizza (**450°C**): **60 s**.`,
        // Total farinha: 200 (poolish) + 300 (massa) = 500 g
        // Total água: 200 (poolish) + 150 (massa) + 0,34 (mel) = 350,3 g -> 70,1%
        // Sal: 13 / 500 = 2,6% | Peso total: 866 g (~3 × 289 g)
        ingredients: [
          {
            name: "Farinha de Trigo Tipo 00",
            weightGrams: 200,
            groupName: "Poolish",
            ingredientType: "flour",
            isBaseFlour: true,
          },
          {
            name: "Água Filtrada",
            weightGrams: 200,
            groupName: "Poolish",
            ingredientType: "liquid",
            hydrationContributionPct: 100,
            isBaseFlour: false,
          },
          {
            name: "Fermento Biológico Seco",
            weightGrams: 1,
            groupName: "Poolish",
            ingredientType: "yeast",
            isBaseFlour: false,
          },
          {
            name: "Mel",
            weightGrams: 2,
            groupName: "Poolish",
            ingredientType: "sugar",
            hydrationContributionPct: 17,
            isBaseFlour: false,
          },
          {
            name: "Farinha de Trigo Tipo 00",
            weightGrams: 300,
            groupName: "Massa",
            ingredientType: "flour",
            isBaseFlour: true,
          },
          {
            name: "Água Gelada",
            weightGrams: 150,
            groupName: "Massa",
            ingredientType: "liquid",
            hydrationContributionPct: 100,
            isBaseFlour: false,
          },
          {
            name: "Sal Marinho Fino",
            weightGrams: 13,
            groupName: "Massa",
            ingredientType: "salt",
            isBaseFlour: false,
            isSalt: true,
          },
        ],
      },
    ],
    bakeLogs: [
      {
        versionNumber: 1,
        outcome: "sucesso",
        ovenTempC: 260,
        bakeTimeMinutes: 7,
        fermentationTime: "16h poolish + 24h massa a 4°C",
        ambientTempC: 22,
        doughTempC: 23,
        scaleUsed: "1x",
        notes:
          "Massa fácil de abrir e bom aroma de fermentação fria. Em forno doméstico a borda cresceu bem, mas ficou levemente firme após esfriar. Vale testar 70% de hidratação.",
        bakedAt: daysAgo(29, 20, 0),
      },
      {
        versionNumber: 2,
        outcome: "excelente",
        ovenTempC: 265,
        bakeTimeMinutes: 6,
        fermentationTime: "18h poolish + 48h massa a 4°C",
        ambientTempC: 23,
        doughTempC: 23.5,
        scaleUsed: "1x",
        notes:
          "Borda super aerada com casca fina e crocante por fora e miolo leve por dentro. A maturação de 48h deixou a massa extremamente digestível e com ótimo dourado no grill final.",
        bakedAt: daysAgo(16, 20, 30),
      },
    ],
  },

  // =========================================================================
  // 5. PANIFICAÇÃO / MASSAS — Pão Francês Caseiro [v1]
  // =========================================================================
  {
    title: "Pão Francês Caseiro",
    category: "breads",
    versions: [
      {
        versionNumber: 1,
        title: "Pão Francês Caseiro",
        category: "breads",
        commitMessage:
          "Fórmula tradicional de 60% de hidratação para 10 pãezinhos crocantes",
        yieldUnits: 10,
        yieldUnitWeightGrams: 83,
        yieldPanSize: "Assadeira perfurada ou bandeja rasa 40 × 30 cm",
        percentageBaseMode: "total_flour",
        showHydration: true,
        prefermentGroups: [],
        createdAt: daysAgo(29, 8, 30),
        instructions: `### Mistura e Sova
1. Misture farinha, açúcar, fermento e água gelada (use água bem fria para não aquecer a massa na sova).
2. Acrescente o sal e a manteiga em temperatura ambiente; sove por **10–12 min** até ponto de véu firme.
3. Temperatura final ideal da massa: **24°C – 26°C**.

### Divisão e Modelagem
- Descanse a massa coberta por **15 min**.
- Divida em **10 peças de 83 g**, boleie e deixe relaxar por mais **15 min**.
- Abra cada bola com rolo, enrole bem apertado em formato de filão com cerca de **12 cm** e coloque na assadeira com a emenda para baixo.

### Fermentação e Forno
- Fermente em ambiente abafado por **1h30 a 2h** a **26–28°C**, até dobrar de volume e ficar leve ao toque.
- Faça um corte central reto com lâmina inclinada e borrife bastante água.
- Pré-aqueça o forno a **230°C** com uma assadeira vazia na parte inferior para gerar vapor.
- Ao colocar os pães, despeje **100 ml de água quente** na assadeira inferior e asse por **10 min com vapor**.
- Retire a assadeira do vapor e asse mais **10–12 min a 210°C** até casca fina, dourada e crocante.`,
        // Total farinha: 500 g
        // Água efetiva: 300 + 1,6 (manteiga 16%) = 301,6 g -> 60,3%
        // Sal: 10 / 500 = 2,0% | Peso total: 830 g (10 × 83 g)
        ingredients: [
          {
            name: "Farinha de Trigo Forte",
            weightGrams: 500,
            ingredientType: "flour",
            isBaseFlour: true,
          },
          {
            name: "Água Gelada",
            weightGrams: 300,
            ingredientType: "liquid",
            hydrationContributionPct: 100,
            isBaseFlour: false,
          },
          {
            name: "Manteiga Sem Sal",
            weightGrams: 10,
            ingredientType: "fat",
            hydrationContributionPct: 16,
            isBaseFlour: false,
          },
          {
            name: "Sal Refinado",
            weightGrams: 10,
            ingredientType: "salt",
            isBaseFlour: false,
            isSalt: true,
          },
          {
            name: "Açúcar Refinado",
            weightGrams: 5,
            ingredientType: "sugar",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Fermento Biológico Seco",
            weightGrams: 5,
            ingredientType: "yeast",
            isBaseFlour: false,
          },
        ],
      },
    ],
    bakeLogs: [],
  },

  // =========================================================================
  // 6. PANIFICAÇÃO / MASSAS — Brioche Clássico [v1 + v2 + 2 logs]
  // =========================================================================
  {
    title: "Brioche Clássico",
    category: "viennoiserie",
    versions: [
      {
        versionNumber: 1,
        title: "Brioche Clássico",
        category: "viennoiserie",
        commitMessage:
          "Versão tradicional com 50% de manteiga e 50% de ovos",
        yieldUnits: 2,
        yieldUnitWeightGrams: 568,
        yieldPanSize: "2 formas inglesas de 22 cm",
        percentageBaseMode: "total_flour",
        showHydration: true,
        prefermentGroups: [],
        createdAt: daysAgo(27, 13, 0),
        instructions: `### Sova (Batedeira Planetária)
1. Misture farinha, açúcar, sal, fermento, ovos gelados e leite em velocidade baixa por **4 min** e depois média por **8 min**, até formar rede de glúten firme.
2. Adicione a manteiga em cubos frios (14°C), aos poucos, batendo até desgrudar da tigela e formar véu translúcido (~12 min).
- Mantenha a massa abaixo de **24°C** durante toda a sova.

### Fermentação e Modelagem
- Descanse **1h em bancada** e leve à geladeira por **12h a 4°C** coberta com filme em contato.
- Divida a massa gelada em **12 bolas de ~95 g** e distribua em **2 formas untadas** (6 bolas por forma).
- Fermentação final: **2h a 26°C**, até quase alcançar a borda.

### Forno
- Pincele suavemente com o ovo batido e asse a **175°C por 30 min** até dourar por igual.`,
        // Massa total: 500+250+60+250+60+10+6 = 1136 g (2 × 568 g)
        ingredients: [
          {
            name: "Farinha de Trigo Forte (W320)",
            weightGrams: 500,
            groupName: "Massa",
            ingredientType: "flour",
            isBaseFlour: true,
          },
          {
            name: "Ovos Gelados",
            weightGrams: 250,
            groupName: "Massa",
            ingredientType: "egg",
            hydrationContributionPct: 75,
            isBaseFlour: false,
          },
          {
            name: "Leite Integral Gelado",
            weightGrams: 60,
            groupName: "Massa",
            ingredientType: "dairy",
            hydrationContributionPct: 87,
            isBaseFlour: false,
          },
          {
            name: "Manteiga Extra Sem Sal",
            weightGrams: 250,
            groupName: "Massa",
            ingredientType: "fat",
            hydrationContributionPct: 16,
            isBaseFlour: false,
          },
          {
            name: "Açúcar Refinado",
            weightGrams: 60,
            groupName: "Massa",
            ingredientType: "sugar",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Sal Fino",
            weightGrams: 10,
            groupName: "Massa",
            ingredientType: "salt",
            isBaseFlour: false,
            isSalt: true,
          },
          {
            name: "Fermento Biológico Seco",
            weightGrams: 6,
            groupName: "Massa",
            ingredientType: "yeast",
            isBaseFlour: false,
          },
          {
            name: "Ovo Batido (para pincelar)",
            weightGrams: 50,
            groupName: "Finalização",
            ingredientType: "egg",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
        ],
      },
      {
        versionNumber: 2,
        title: "Brioche Clássico",
        category: "viennoiserie",
        commitMessage:
          "Enriquecimento para 55% de manteiga, 60% de ovos e temperatura de forno ajustada",
        yieldUnits: 2,
        yieldUnitWeightGrams: 600,
        yieldPanSize: "2 formas inglesas de 25 cm",
        percentageBaseMode: "total_flour",
        showHydration: true,
        prefermentGroups: [],
        createdAt: daysAgo(14, 10, 0),
        instructions: `### Sova (Batedeira Planetária)
1. Misture farinha, açúcar, sal, fermento, ovos gelados, leite e pasta de baunilha até desenvolver glúten resistente (**10–12 min**).
2. Incorpore a manteiga firme (14°C) em 4 adições até ponto de véu fino e massa brilhante.
- Se a massa passar de **24°C**, leve ao congelador por **10 min** antes de finalizar.

### Fermentação e Modelagem
- **45 min em bancada** + **14h a 4°C** sob filme em contato.
- Porcione em **16 bolas de 75 g** e acomode **8 bolas** em cada forma untada (2 fileiras de 4).
- Fermentação final: **2h15 a 26°C**, até dobrar de volume e tremer levemente ao tocar a forma.

### Forno
- Pincele com a mistura de **gema e creme de leite**.
- Asse a **170°C por 32 min**, até temperatura interna de **92°C**.
- Desenforme morno após **10 min** e resfrie sobre grade.`,
        // Massa total: 500+300+35+275+70+10+6+4 = 1200 g (2 × 600 g)
        ingredients: [
          {
            name: "Farinha de Trigo Forte (W320)",
            weightGrams: 500,
            groupName: "Massa",
            ingredientType: "flour",
            isBaseFlour: true,
          },
          {
            name: "Ovos Gelados",
            weightGrams: 300,
            groupName: "Massa",
            ingredientType: "egg",
            hydrationContributionPct: 75,
            isBaseFlour: false,
          },
          {
            name: "Leite Integral Gelado",
            weightGrams: 35,
            groupName: "Massa",
            ingredientType: "dairy",
            hydrationContributionPct: 87,
            isBaseFlour: false,
          },
          {
            name: "Manteiga Extra Sem Sal",
            weightGrams: 275,
            groupName: "Massa",
            ingredientType: "fat",
            hydrationContributionPct: 16,
            isBaseFlour: false,
          },
          {
            name: "Açúcar Refinado",
            weightGrams: 70,
            groupName: "Massa",
            ingredientType: "sugar",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Sal Fino",
            weightGrams: 10,
            groupName: "Massa",
            ingredientType: "salt",
            isBaseFlour: false,
            isSalt: true,
          },
          {
            name: "Fermento Biológico Seco",
            weightGrams: 6,
            groupName: "Massa",
            ingredientType: "yeast",
            isBaseFlour: false,
          },
          {
            name: "Pasta de Baunilha",
            weightGrams: 4,
            groupName: "Massa",
            ingredientType: "other",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Gema de Ovo (para pincelar)",
            weightGrams: 20,
            groupName: "Finalização",
            ingredientType: "egg",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Creme de Leite (para pincelar)",
            weightGrams: 15,
            groupName: "Finalização",
            ingredientType: "dairy",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
        ],
      },
    ],
    bakeLogs: [
      {
        versionNumber: 1,
        outcome: "sucesso",
        ovenTempC: 175,
        bakeTimeMinutes: 30,
        fermentationTime: "12h a 4°C + 2h a 26°C",
        ambientTempC: 24,
        doughTempC: 23.5,
        scaleUsed: "1x",
        notes:
          "Boa estrutura e casca dourada, mas o miolo poderia ser mais macio e amanteigado. Assar a 175°C escureceu levemente rápido demais a parte superior.",
        bakedAt: daysAgo(25, 16, 20),
      },
      {
        versionNumber: 2,
        outcome: "excelente",
        ovenTempC: 170,
        bakeTimeMinutes: 32,
        fermentationTime: "14h a 4°C + 2h15 a 26°C",
        ambientTempC: 23,
        doughTempC: 23,
        scaleUsed: "1x",
        notes:
          "Miolo sedoso desfiando em fibras longas e cor dourada uniforme com a gema e creme de leite. Parar aos 92°C internos deixou extremamente úmido.",
        bakedAt: daysAgo(12, 15, 45),
      },
    ],
  },

  // =========================================================================
  // 7. CONFEITARIA — Brownie Intenso de Chocolate 70% [v1]
  // =========================================================================
  {
    title: "Brownie Intenso de Chocolate 70%",
    category: "cakes_tarts",
    versions: [
      {
        versionNumber: 1,
        title: "Brownie Intenso de Chocolate 70%",
        category: "cakes_tarts",
        commitMessage:
          "Proporção densa com chocolate 70%, cacau puro e açúcar mascavo",
        yieldUnits: 9,
        yieldUnitWeightGrams: 95,
        yieldPanSize: "Forma quadrada 20 × 20 cm",
        percentageBaseMode: "total_weight",
        showHydration: false,
        prefermentGroups: [],
        createdAt: daysAgo(24, 15, 0),
        instructions: `### Base de Chocolate
1. Derreta o chocolate 70% junto com a manteiga em banho-maria ou micro-ondas em intervalos curtos, misturando até ficar liso e brilhante.
2. Reserve até amornar (abaixo de **45°C**).

### Emulsão e Massa
1. Bata os ovos com os açúcares refinado e mascavo e a baunilha por **3–4 min**, até a mistura clarear e dissolver bem os cristais (isso garante a casquinha fina e craquelada).
2. Incorpore o chocolate derretido morno com espátula.
3. Peneire a farinha, o cacau e o sal e misture delicadamente apenas até desaparecerem os traços secos.

### Forno
- Despeje na forma forrada com papel-manteiga e asse a **175°C por 22–25 min**.
- O palito deve sair com migalhas úmidas (nunca totalmente seco).
- Esfrie por completo e leve à geladeira por **2h** antes de cortar em **9 quadrados** limpos.`,
        // Peso total: 863 g (9 pedaços de ~95 g após perda de forno)
        ingredients: [
          {
            name: "Chocolate Meio Amargo 70%",
            weightGrams: 200,
            ingredientType: "other",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Manteiga Sem Sal",
            weightGrams: 150,
            ingredientType: "fat",
            hydrationContributionPct: 16,
            isBaseFlour: false,
          },
          {
            name: "Açúcar Refinado",
            weightGrams: 150,
            ingredientType: "sugar",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Ovos Inteiros",
            weightGrams: 150,
            ingredientType: "egg",
            hydrationContributionPct: 75,
            isBaseFlour: false,
          },
          {
            name: "Farinha de Trigo Comum",
            weightGrams: 100,
            ingredientType: "flour",
            isBaseFlour: true,
          },
          {
            name: "Açúcar Mascavo",
            weightGrams: 75,
            ingredientType: "sugar",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Cacau em Pó 100%",
            weightGrams: 30,
            ingredientType: "other",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Extrato de Baunilha",
            weightGrams: 5,
            ingredientType: "other",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Sal Fino",
            weightGrams: 3,
            ingredientType: "salt",
            isBaseFlour: false,
            isSalt: true,
          },
        ],
      },
    ],
    bakeLogs: [],
  },

  // =========================================================================
  // 8. CONFEITARIA — Bolo de Laranja Úmido [v1]
  // =========================================================================
  {
    title: "Bolo de Laranja Úmido",
    category: "cakes_tarts",
    versions: [
      {
        versionNumber: 1,
        title: "Bolo de Laranja Úmido",
        category: "cakes_tarts",
        commitMessage:
          "Massa emulsificada com óleo neutro, raspas frescas e suco natural",
        yieldUnits: 10,
        yieldUnitWeightGrams: 89,
        yieldPanSize: "Forma com furo central de 22 cm",
        percentageBaseMode: "total_flour",
        showHydration: false,
        prefermentGroups: [],
        createdAt: daysAgo(21, 16, 30),
        instructions: `### Aromatização e Mistura
1. Esfregue as raspas de laranja no açúcar refinado com as pontas dos dedos até liberar o óleo essencial e perfumar bem.
2. Adicione os ovos e bata com fouet ou batedeira por **3 min** até ficar homogêneo.
3. Incorpore o óleo em fio e, em seguida, o suco de laranja natural em temperatura ambiente.

### Secos e Forno
1. Peneire a farinha, o fermento químico e o sal sobre a mistura líquida.
2. Misture suavemente com fouet apenas até uniformizar, sem bater em excesso.
3. Transfira para a forma untada e enfarinhada.
4. Asse em forno pré-aquecido a **180°C por 35–40 min**, até o palito sair limpo e a superfície estar levemente dourada.
5. Aguarde **15 min** antes de desenformar.`,
        // Total farinha: 240 g | Peso total: 892 g (~10 fatias de 89 g)
        ingredients: [
          {
            name: "Farinha de Trigo Comum",
            weightGrams: 240,
            ingredientType: "flour",
            isBaseFlour: true,
          },
          {
            name: "Açúcar Refinado",
            weightGrams: 200,
            ingredientType: "sugar",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Suco de Laranja Natural",
            weightGrams: 180,
            ingredientType: "liquid",
            hydrationContributionPct: 89,
            isBaseFlour: false,
          },
          {
            name: "Ovos Inteiros",
            weightGrams: 150,
            ingredientType: "egg",
            hydrationContributionPct: 75,
            isBaseFlour: false,
          },
          {
            name: "Óleo Vegetal Neutro",
            weightGrams: 100,
            ingredientType: "fat",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Raspas de Laranja",
            weightGrams: 10,
            ingredientType: "other",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Fermento Químico em Pó",
            weightGrams: 10,
            ingredientType: "yeast",
            isBaseFlour: false,
          },
          {
            name: "Sal Fino",
            weightGrams: 2,
            ingredientType: "salt",
            isBaseFlour: false,
            isSalt: true,
          },
        ],
      },
    ],
    bakeLogs: [],
  },

  // =========================================================================
  // 9. CONFEITARIA — Massa Base de Torta (Pâte Sucrée) [v1]
  // =========================================================================
  {
    title: "Massa Base de Torta (Pâte Sucrée)",
    category: "pastry",
    versions: [
      {
        versionNumber: 1,
        title: "Massa Base de Torta (Pâte Sucrée)",
        category: "pastry",
        commitMessage:
          "Proporção clássica com farinha de amêndoas para bordas estáveis",
        yieldUnits: 1,
        yieldUnitWeightGrams: 555,
        yieldPanSize: "1 aro perfurado de 24 cm (ou 6 aros de 8 cm)",
        percentageBaseMode: "total_flour",
        showHydration: false,
        prefermentGroups: [],
        createdAt: daysAgo(19, 14, 0),
        instructions: `### Emulsão e Incorporação
1. Na batedeira com raquete (ou com espátula), trabalhe a manteiga em temperatura de pomada firme (**15–16°C**) com o açúcar de confeiteiro e o sal apenas até formar creme uniforme, sem aerar em excesso.
2. Adicione a farinha de amêndoas, a baunilha e o ovo batido em duas etapas.
3. Acrescente a farinha de trigo de uma só vez e misture rapidamente apenas até a massa se unir (evite desenvolver glúten).

### Descanso e Modelagem
1. Achate em disco entre duas folhas de papel-manteiga e leve à geladeira por no mínimo **2h** (ideal: **12h a 4°C**).
2. Abra com espessura uniforme de **3 mm**, forre o aro e faça furos suaves no fundo com garfo.
3. Congele a base já modelada por **20 min** antes de assar para evitar encolhimento das laterais.

### Forno
- Pré-assar (*blind bake*): **170°C por 15 min** (ou **20–24 min** para assamento completo dourado).`,
        // Total farinha: 250 g | Peso total: 555 g
        ingredients: [
          {
            name: "Farinha de Trigo T45 / Comum",
            weightGrams: 250,
            ingredientType: "flour",
            isBaseFlour: true,
          },
          {
            name: "Manteiga Sem Sal",
            weightGrams: 125,
            ingredientType: "fat",
            hydrationContributionPct: 16,
            isBaseFlour: false,
          },
          {
            name: "Açúcar de Confeiteiro",
            weightGrams: 95,
            ingredientType: "sugar",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Ovo Inteiro",
            weightGrams: 50,
            ingredientType: "egg",
            hydrationContributionPct: 75,
            isBaseFlour: false,
          },
          {
            name: "Farinha de Amêndoas",
            weightGrams: 30,
            ingredientType: "other",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Extrato de Baunilha",
            weightGrams: 3,
            ingredientType: "other",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Sal Fino",
            weightGrams: 2,
            ingredientType: "salt",
            isBaseFlour: false,
            isSalt: true,
          },
        ],
      },
    ],
    bakeLogs: [],
  },

  // =========================================================================
  // 10. CONFEITARIA — Biscoito Amanteigado [v1]
  // =========================================================================
  {
    title: "Biscoito Amanteigado",
    category: "cookies",
    versions: [
      {
        versionNumber: 1,
        title: "Biscoito Amanteigado",
        category: "cookies",
        commitMessage:
          "Proporção clássica 1-2-3 com gema para textura que derrete na boca",
        yieldUnits: 30,
        yieldUnitWeightGrams: 21,
        yieldPanSize: "2 assadeiras rasas forradas com papel-manteiga",
        percentageBaseMode: "total_flour",
        showHydration: false,
        prefermentGroups: [],
        createdAt: daysAgo(15, 11, 30),
        instructions: `### Mistura
1. Misture a manteiga em ponto de pomada com o açúcar de confeiteiro e o sal apenas até ficar liso e cremoso (sem bater em excesso para o biscoito não espalhar no forno).
2. Incorpore a gema e o extrato de baunilha.
3. Junte a farinha peneirada e misture com espátula ou as pontas dos dedos até formar massa macia e uniforme.

### Descanso e Corte
1. Modele em cilindro de **4 cm de diâmetro** (ou abra em folha de **5 mm** entre papel-manteiga) e refrigere por **1h a 4°C**.
2. Corte em discos de **~21 g** (ou use cortadores) e distribua nas assadeiras deixando **2 cm** de espaço entre eles.
3. Para bordas bem definidas, leve as assadeiras à geladeira por **15 min** antes de assar.

### Forno
- Asse em forno pré-aquecido a **175°C por 12–14 min**, até as bordas ficarem levemente douradas e o centro firme (ele endurece ao esfriar).
- Resfrie sobre grade antes de armazenar em pote hermético.`,
        // Proporção 1-2-3 (100 g açúcar : 200 g manteiga : 300 g farinha)
        // Peso total: 627 g (~30 unidades de ~21 g)
        ingredients: [
          {
            name: "Farinha de Trigo Comum",
            weightGrams: 300,
            ingredientType: "flour",
            isBaseFlour: true,
          },
          {
            name: "Manteiga Sem Sal (ponto de pomada)",
            weightGrams: 200,
            ingredientType: "fat",
            hydrationContributionPct: 16,
            isBaseFlour: false,
          },
          {
            name: "Açúcar de Confeiteiro",
            weightGrams: 100,
            ingredientType: "sugar",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Gema de Ovo",
            weightGrams: 20,
            ingredientType: "egg",
            hydrationContributionPct: 50,
            isBaseFlour: false,
          },
          {
            name: "Extrato de Baunilha",
            weightGrams: 5,
            ingredientType: "other",
            hydrationContributionPct: 0,
            isBaseFlour: false,
          },
          {
            name: "Sal Fino",
            weightGrams: 2,
            ingredientType: "salt",
            isBaseFlour: false,
            isSalt: true,
          },
        ],
      },
    ],
    bakeLogs: [],
  },
];

async function main() {
  console.log("Semeando acervo oficial de fórmulas-base do FornoLab...");

  const curatorCreatedAt = daysAgo(60, 9, 0);
  const curatorPasswordHash = await hashPassword(
    crypto.randomBytes(32).toString("hex")
  );

  const curator = await prisma.user.upsert({
    where: { email: CURATOR_EMAIL },
    update: {
      name: CURATOR_NAME,
      bio: CURATOR_BIO,
      locale: "pt",
    },
    create: {
      name: CURATOR_NAME,
      username: CURATOR_USERNAME,
      email: CURATOR_EMAIL,
      passwordHash: curatorPasswordHash,
      bio: CURATOR_BIO,
      locale: "pt",
      createdAt: curatorCreatedAt,
      updatedAt: curatorCreatedAt,
    },
  });

  let createdRecipes = 0;
  let reusedRecipes = 0;
  let createdVersions = 0;
  let createdLogs = 0;

  for (const recipeDef of COMMUNITY_RECIPES) {
    const firstVersion = recipeDef.versions[0];
    const lastVersion = recipeDef.versions[recipeDef.versions.length - 1];

    let recipe = await prisma.recipe.findFirst({
      where: {
        title: recipeDef.title,
        authorId: curator.id,
      },
    });

    if (!recipe) {
      recipe = await prisma.recipe.create({
        data: {
          authorId: curator.id,
          title: recipeDef.title,
          category: recipeDef.category,
          contentLocale: "pt",
          isPublic: true,
          currentVersionNumber: lastVersion.versionNumber,
          createdAt: firstVersion.createdAt,
          updatedAt: lastVersion.createdAt,
        },
      });
      createdRecipes += 1;
    } else {
      reusedRecipes += 1;
      const needsUpdate =
        recipe.category !== recipeDef.category ||
        recipe.contentLocale !== "pt" ||
        !recipe.isPublic ||
        recipe.currentVersionNumber < lastVersion.versionNumber;

      if (needsUpdate) {
        recipe = await prisma.recipe.update({
          where: { id: recipe.id },
          data: {
            category: recipeDef.category,
            contentLocale: "pt",
            isPublic: true,
            currentVersionNumber: Math.max(
              recipe.currentVersionNumber,
              lastVersion.versionNumber
            ),
          },
        });
      }
    }

    const versionIdByNumber = new Map<number, string>();

    for (const versionDef of recipeDef.versions) {
      let version = await prisma.recipeVersion.findUnique({
        where: {
          recipeId_versionNumber: {
            recipeId: recipe.id,
            versionNumber: versionDef.versionNumber,
          },
        },
      });

      if (!version) {
        version = await prisma.recipeVersion.create({
          data: {
            recipeId: recipe.id,
            versionNumber: versionDef.versionNumber,
            title: versionDef.title,
            category: versionDef.category,
            commitMessage: versionDef.commitMessage,
            instructions: versionDef.instructions,
            yieldUnits: versionDef.yieldUnits,
            yieldUnitWeightGrams: versionDef.yieldUnitWeightGrams,
            yieldPanSize: versionDef.yieldPanSize,
            percentageBaseMode: versionDef.percentageBaseMode,
            showHydration: versionDef.showHydration,
            prefermentGroups: versionDef.prefermentGroups ?? [],
            createdAt: versionDef.createdAt,
            ingredients: {
              create: versionDef.ingredients.map((item, sortOrder) => ({
                name: item.name,
                weightGrams: item.weightGrams,
                groupName: item.groupName ?? null,
                ingredientType: item.ingredientType ?? null,
                isBaseFlour: item.isBaseFlour,
                isPreferment: item.isPreferment ?? false,
                prefermentType: item.prefermentType ?? null,
                prefermentHydrationPct: item.prefermentHydrationPct ?? null,
                prefermentFlourGrams: item.prefermentFlourGrams ?? null,
                prefermentWaterGrams: item.prefermentWaterGrams ?? null,
                hydrationContributionPct: item.hydrationContributionPct ?? null,
                isSalt: item.isSalt ?? null,
                sortOrder,
              })),
            },
          },
        });
        createdVersions += 1;
      }

      versionIdByNumber.set(versionDef.versionNumber, version.id);
    }

    for (const logDef of recipeDef.bakeLogs) {
      const existingLog = await prisma.bakeLog.findFirst({
        where: {
          recipeId: recipe.id,
          authorId: curator.id,
          versionNumber: logDef.versionNumber,
          notes: logDef.notes,
        },
      });

      if (!existingLog) {
        await prisma.bakeLog.create({
          data: {
            recipeId: recipe.id,
            authorId: curator.id,
            versionId: versionIdByNumber.get(logDef.versionNumber) ?? null,
            versionNumber: logDef.versionNumber,
            outcome: logDef.outcome,
            ovenTempC: logDef.ovenTempC,
            bakeTimeMinutes: logDef.bakeTimeMinutes,
            fermentationTime: logDef.fermentationTime,
            ambientTempC: logDef.ambientTempC,
            doughTempC: logDef.doughTempC,
            scaleUsed: logDef.scaleUsed,
            notes: logDef.notes,
            bakedAt: logDef.bakedAt,
          },
        });
        createdLogs += 1;
      }
    }
  }

  console.log(
    `Seed concluído! Curador: @${curator.username} (${curator.email}). ` +
      `Receitas criadas: ${createdRecipes}, reutilizadas: ${reusedRecipes}, ` +
      `versões criadas: ${createdVersions}, registros de fornada criados: ${createdLogs}.`
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
