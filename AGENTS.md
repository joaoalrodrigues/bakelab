# Regras do Projeto

## Regra de Controle de Versão (Git)

Durante todo o desenvolvimento deste projeto, adote uma política rigorosa de commits atômicos e frequentes:

1. **Verifique o status antes de começar:** Antes de iniciar qualquer nova funcionalidade ou refatoração grande, execute `git status` para garantir que o diretório de trabalho esteja limpo.
2. **Commits atômicos e imediatos:** A cada pequena entrega concluída e funcional (ex: schema criado, componente de tabela finalizado, server action testada, bug corrigido), execute imediatamente:
   ```bash
   git add .
   git commit -m "<tipo>: <descrição curta>"
   ```
   Seguindo o padrão **Conventional Commits** (`feat:`, `fix:`, `refactor:`, `chore:`).
3. **Sem acúmulo de alterações:** Nunca acumule várias funcionalidades diferentes sem fazer commit.
4. **Verificação pré-commit:** Antes de commitar, garanta que não há erros de compilação TypeScript ou quebra óbvia no build (`npm run build` ou verificação de tipos como `npx tsc --noEmit`) e certifique-se de que o arquivo `.env` esteja listado no `.gitignore`.
5. **Reporte ao usuário:** Ao finalizar cada etapa, informe qual foi o hash e a mensagem do commit realizado para facilitar reversões caso necessário.

## Regras de UI e Responsividade (Mobile-First)

Para evitar regressões de usabilidade em telas estreitas (especialmente no uso na bancada em celulares de 320px–360px):

1. **Zero rolagem horizontal em mobile (`>= 320px`):** Nunca use `<table>` multi-coluna para formulários ou listas editáveis em `< md` (`< 768px`). Use layout empilhado/em cartão (`md:hidden`) no celular e mantenha a tabela apenas em `hidden md:block`.
2. **Sufixos e unidades nunca com `position: absolute`:** Em inputs numéricos com unidade (`g`, `%`, `°C`), nunca posicione o sufixo por cima do `<input>`. Use um container `flex items-center` com `focus-within:`, `<input className="min-w-0 flex-1 ...">` e `<span className="shrink-0 ...">`, garantindo espaço para pelo menos 5 dígitos (ex.: `11860`) sem corte nem sobreposição.
3. **Alvos de toque de no mínimo `44px`:** Botões de ação (adicionar, remover, reordenar) e seletores/checkboxes no mobile devem ter `min-h-[44px]` (e `min-w-[44px]` para botões de ícone). Use `text-base` (`16px`) em inputs no mobile para evitar zoom automático no iOS.
4. **Cabeçalho `sticky` compacto em linha única no mobile:** No `<header>` (`< sm`), evite quebrar barra de busca ou controles secundários para uma segunda linha permanente; use um botão de alternância (`sm:hidden`) para manter o cabeçalho em uma única linha compacta.
5. **Verificação responsiva obrigatória:** Antes de finalizar alterações de UI, valide mentalmente ou em viewport real os tamanhos `320px`, `360px` (mobile) e `>= 1024px` (desktop).
