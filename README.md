# Biblioteca de skills

Aplicação Next.js para guardar, organizar em pastas, ler, editar e baixar skills do Claude.

## Rodar

Requer Node.js 22 ou mais novo.

Copie `.env.example` para `.env.local` e preencha `DATABASE_URL` com a string de conexão do Neon. Depois:

```bash
npm install
npm run dev
```

Abra http://localhost:3000. Para uso diário, `npm run build` e depois `npm start` é mais rápido.

Por segurança, `npm run dev` e `npm start` só aceitam acesso da própria máquina.

## Onde ficam os dados

No Neon (Postgres), no banco apontado por `DATABASE_URL`. As tabelas são criadas no primeiro acesso.

Para trazer uma biblioteca antiga em SQLite (`data/library.db`), rode `npm run db:import`. O arquivo antigo não é alterado, e repetir o comando não duplica nada.

O botão "Baixar .zip" exporta os arquivos e as pastas, mas não as descrições das pastas, tags, notas e favoritas.

## Hospedar

1. Defina `APP_PASSWORD`. O navegador pede a senha (o usuário pode ser qualquer um). **Sem ela, fora da Vercel, qualquer pessoa com o endereço acessa e altera tudo.** Na Vercel a aplicação não abre sem senha. Use HTTPS.
2. Defina `DATABASE_URL` com a string de conexão "pooled" do Neon.
3. Em servidor próprio, inicie com `npx next start -H 0.0.0.0` para aceitar acesso de fora.

Veja `.env.example`.

## Código

- `lib/skill-files.ts`: leitura de `.zip`, `.skill`, `.md` e pastas, usada no navegador e no servidor
- `lib/store.ts`: regras e acesso ao banco
- `app/actions.ts`: alterações feitas pela tela
- `app/api`: envio, leitura e exportação de arquivos
- `components`: interface

`npm test` roda os testes e `npm run lint` verifica o código.
