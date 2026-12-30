# TaskFlow (somente GitHub)

## Configurar
1. Crie uma organização gratuita no GitHub e convide a equipe como **membros**.
2. Nela, crie um repositório **privado** para os dados (ex.: `taskflow-dados`) e dê a cada pessoa permissão **Write**.
3. Publique os arquivos desta pasta em outro repositório, em Settings > Pages (`main`, `/ (root)`). Apague `config.js` e `schema.sql` antigos.
4. Cada pessoa: GitHub > Settings > Developer settings > Fine-grained tokens. Em *Resource owner* escolha a organização, selecione só o repositório de dados e dê **Contents: Read and write**. Defina validade. A organização pode exigir aprovação.
5. Abra o app, informe `organizacao/taskflow-dados` e cole o token.

## Cuidados
- O token fica salvo no aparelho: não use computador público e nunca o envie a ninguém.
- Sites do mesmo `usuario.github.io` compartilham esse armazenamento; não publique código de terceiros nele.
- Quem tem Write pode alterar ou apagar qualquer tarefa. O histórico do Git permite recuperar `tarefas.json`.
- Offline funciona após o primeiro acesso; o envio ocorre com o app aberto. No mesmo campo, vale o último envio.

## Instalar
- Android, Windows (Chrome/Edge): menu > **Instalar app**.
- iPhone/iPad (Safari): Compartilhar > **Adicionar à Tela de Início**.

## Teste final
- [ ] Duas contas: criar, mover e excluir, conferindo no outro aparelho
- [ ] Modo avião, reconectar e conferir
- [ ] WhatsApp, copiar e instalar no celular
