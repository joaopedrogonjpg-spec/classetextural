# Triângulo Textural do Solo

Classificador textural USDA/EMBRAPA com histórico salvo no Supabase.

---

## 1. Configurar o Supabase

1. Acesse https://supabase.com e crie uma conta gratuita
2. Crie um novo projeto
3. Vá em **SQL Editor** e execute o SQL abaixo para criar a tabela:

```sql
-- Criar tabela
CREATE TABLE analises (
  id         uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  argila     numeric(5,2) NOT NULL,
  silte      numeric(5,2) NOT NULL,
  areia      numeric(5,2) NOT NULL,
  classe     text NOT NULL,
  criado_em  timestamptz DEFAULT now()
);

-- Permitir leitura e escrita públicas (sem login)
ALTER TABLE analises ENABLE ROW LEVEL SECURITY;

CREATE POLICY "leitura publica"  ON analises FOR SELECT USING (true);
CREATE POLICY "insercao publica" ON analises FOR INSERT WITH CHECK (true);
CREATE POLICY "exclusao publica" ON analises FOR DELETE USING (true);
```

4. Vá em **Project Settings → API** e copie:
   - **Project URL** → `VITE_SUPABASE_URL`
   - **anon public key** → `VITE_SUPABASE_ANON_KEY`

---

## 2. Rodar localmente

```bash
# Copie o arquivo de variáveis
cp .env.example .env

# Edite o .env com suas chaves do Supabase
# VITE_SUPABASE_URL=https://xxxx.supabase.co
# VITE_SUPABASE_ANON_KEY=eyJhbGci...

npm install
npm run dev
```

Acesse http://localhost:5173

---

## 3. Deploy no Netlify

### Opção A — Interface web (mais fácil)

1. Faça `npm run build` localmente
2. Arraste a pasta `dist/` em https://app.netlify.com/drop

> ⚠️ As variáveis de ambiente precisam ser configuradas no Netlify
> (veja Opção B, passo 4).
> O deploy por arrasto não configura variáveis automaticamente.

### Opção B — Via GitHub (recomendado)

1. Suba o projeto no GitHub
2. Em https://app.netlify.com → **Add new site → Import from Git**
3. Conecte o repositório
4. Build settings (preenchidos automaticamente pelo `netlify.toml`):
   - Build command: `npm run build`
   - Publish directory: `dist`
5. Vá em **Site settings → Environment variables** e adicione:
   ```
   VITE_SUPABASE_URL       = https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY  = eyJhbGci...
   ```
6. Clique em **Deploy site** — pronto!

A cada `git push` o Netlify faz deploy automático.

---

## Estrutura do projeto

```
triangulo-textural/
├── public/
│   └── favicon.svg
├── src/
│   ├── App.jsx        ← componente principal
│   ├── supabase.js    ← cliente Supabase
│   ├── main.jsx
│   └── index.css
├── .env.example       ← modelo de variáveis
├── .gitignore
├── index.html
├── netlify.toml       ← configuração de deploy
├── package.json
└── vite.config.js
```
