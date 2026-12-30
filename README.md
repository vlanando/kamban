# TaskFlow

## 1. Banco de dados e login (Supabase)
1. Crie um projeto em supabase.com.
2. Abra **SQL Editor**, cole todo o `schema.sql` e clique em **Run**.
3. Em **Authentication**, deixe o login por e-mail ativado.
4. Copie a **Project URL** e a chave **anon/publishable** (em Project Settings, API) para o `config.js`. Elas são públicas. Nunca use a `service_role`/`secret`.

O app é estático e não usa arquivo `.env`: a configuração fica só no `config.js`.

## 2. Publicar (GitHub Pages)
1. Crie um repositório e envie o **conteúdo** desta pasta para a raiz.
2. Em **Settings > Pages**, escolha *Deploy from a branch*, `main`, `/ (root)`.
3. Copie o endereço gerado (`https://usuario.github.io/repositorio/`).
4. No Supabase, em **Authentication > URL Configuration**, coloque esse endereço em *Site URL* e em *Redirect URLs*.

O e-mail de confirmação padrão do Supabase tem limites de envio. Para a equipe toda, configure um SMTP próprio em Authentication.

## 3. Usar
Crie sua conta e sua equipe. Em **Equipe**, copie o código de convite. Cada colega cria a própria conta e entra com o código.

## 4. Instalar
- Android, Windows (Chrome/Edge): menu > **Instalar app**.
- iPhone/iPad (Safari): Compartilhar > **Adicionar à Tela de Início**.

## Offline
Entre e abra o quadro uma vez com internet. Depois é possível criar, editar, mover e excluir offline; o envio ocorre quando o app estiver aberto e online. Se duas pessoas editarem o mesmo campo, vale o último envio. Não limpe os dados do navegador com alterações pendentes.

## Atualizar
Envie os arquivos novos sem sobrescrever seu `config.js`. Os dados ficam no Supabase. Não execute o `schema.sql` outra vez.

## Teste final (faça com duas contas)
- [ ] Criar equipe e entrar com convite
- [ ] Criar, editar, mover e excluir; conferir no outro aparelho
- [ ] Modo avião: alterar, reconectar e conferir
- [ ] WhatsApp, copiar mensagem e links
- [ ] Instalar no celular e no computador
- [ ] Usuário de outra equipe não vê suas tarefas
