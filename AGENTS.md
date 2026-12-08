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
