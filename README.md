# class1048HU
This is website  structure for sharing the content from class 1048 of HU.


## 1 — Project overview & tech stack

Goal: simple multilingual blog where authenticated members can write posts (tags, language), comment, search/filter by language/tag, and public read-only access.

Tech

Backend: Node.js + Express, TypeScript (CommonJS), pg (Postgres), Clerk auth

Frontend: Next.js + React + TypeScript, react-i18next for i18n

Database: PostgreSQL

Dev tools: ts-node (backend dev run), ts-node-dev (optional autoreload), npm

## 2 - Repo layout (recommended)
```
my-site/
├── backend/
│   ├── package.json
│   ├── tsconfig.json
│   ├── .env.example
│   ├── migrations/
│   │   ├── 001_init.sql
│   │   ├── 002_clerk_users.sql
│   │   ├── 003_sections.sql
│   │   ├── 004_rich_text.sql
│   │   ├── 005_private_sections.sql
│   │   ├── 006_recordings.sql
│   │   └── 007_likes.sql
│   └── src/
│       ├── index.ts
│       ├── db.ts
│       ├── middleware/
│       │   └── syncUser.ts
│       └── routes/
│           ├── posts.ts
│           └── comments.ts
└── frontend/
    ├── package.json
    ├── next.config.js
    ├── tsconfig.json
    └── src/
        ├── pages/
        │   ├── _app.tsx
        │   ├── index.tsx
        │   ├── sign-in/[[...index]].tsx
        │   ├── sign-up/[[...index]].tsx
        │   ├── dashboard.tsx
        │   └── posts/[id].tsx
        ├── components/
        │   ├── Navbar.tsx
        │   ├── PostCard.tsx
        │   ├── CommentList.tsx
        │   └── CommentForm.tsx
        └── i18n/
            ├── en.json
            └── fa.json
```

### Node version
The project needs Node 22.12 or newer. With [nvm](https://github.com/nvm-sh/nvm), run this once in the project folder:
```
nvm install
nvm alias default 22
```
nvm reads the version from `.nvmrc`. Run `npm ci` in `backend` and `frontend` after changing it.

## 3 - PostgreSQL setup & migrations
### (A) Install & start Postgres

macOS (Homebrew):
```
brew install postgresql
brew services start postgresql
```

### (B) Create DB + role
macOS (Homebrew):
```
brew install postgresql
brew services start postgresql
psql postgres
```
inside psql:
```
CREATE USER amiro WITH PASSWORD '1373';
CREATE DATABASE sitedb OWNER amiro;
GRANT ALL PRIVILEGES ON DATABASE sitedb TO amiro;
\q
```
Set up or update the database. Run this the first time, and again whenever `backend/migrations` has new files
(needs `backend/.env` and `npm install` from step 4):
```
cd backend && npm run migrate
```
Make the first admin. Sign in on the site once, find your id with `SELECT id, clerk_id, role FROM users;`, then:
```
psql amiro -d sitedb -c "UPDATE users SET role = 'admin' WHERE id = YOUR_ID"
```
New accounts are guests: they only see open sections and cannot post until an admin approves them on the
Manage page. Members can post and comment, and see private sections. Editors can also manage sections and folders.
## 4 — Backend
```
cd backend
npm install
npm install --save-dev @types/node @types/express

Create a `.env` in `backend/` from `.env.example` and customize if needed:

cp backend/.env.example backend/.env
```
## 5 — Test backend quickly (curl)
start:
```
npx ts-node src/index.ts
# or for dev
npm run dev
```
Sign-up and login are handled by Clerk in the frontend. For the authenticated calls below, get a
short-lived token from the browser console while signed in: `await window.Clerk.session.getToken()`

Create a post:
```
curl -X POST http://localhost:5001/posts \
 -H "Content-Type: application/json" \
 -H "Authorization: Bearer YOURTOKEN" \
 -d '{"title":"سلام دنیا","content_html":"<p>این پست فارسی است</p>","tags":["intro","farsi"],"language":"fa","section_id":1}'

```
Get posts
```
curl "http://localhost:5001/posts?language=fa&tag=intro&search=سلام"

```
Add a comment:
```
curl -X POST http://localhost:5001/comments \
 -H "Content-Type: application/json" \
 -H "Authorization: Bearer YOURTOKEN" \
 -d '{"postId":1,"text":"عالی بود!","language":"fa"}'
```
Get comments:
```
curl "http://localhost:5001/comments/1?language=fa"
```

### Files
While developing, uploaded recordings, images and documents are kept in `backend/uploads`, which git ignores. To keep them in
Cloudflare R2 instead, set the `R2_` variables from `.env.example` in `backend/.env`. Keep the bucket private and add
this CORS rule to it, with the address of the site:
```
[{ "AllowedOrigins": ["http://localhost:3000"], "AllowedMethods": ["PUT", "GET"], "AllowedHeaders": ["Content-Type"] }]
```

## 6 -- Frontend (Next.js) -- minimal app with i18n
```
cd frontend
npm install
```
## 7 -- Running the whole project
### Backend
1. ```cd backend```
2. create ```.env``` from ```.env.example```
3. ```npm install``` 
4. create DB/run migration
5. ```npm run dev (requires ts-node-dev) or npx ts-node src/index.ts```
### Frontend
1. ```cd frontend```
2. ```npm install```
3. ```npm run dev```
4. open http://localhost:3000

## 8 -- Tests
**Before merging a pull request**, switch to its branch and run this in the project folder. A merge goes straight to
the live site.
```
./test.sh            # everything, about 2 minutes
./test.sh api        # only the API, about 15 seconds
./test.sh browser    # only the site, in Chrome and Safari's engine
```
It ends with "Safe to merge", or says what failed. If something is not set up yet, it says what to run.

The tests use the Postgres server from `backend/.env`, but create their own `class1048_test_...` databases there and
delete them afterwards; `sitedb` is never touched. The database user needs permission for that once:
```
psql postgres -c "ALTER USER amiro CREATEDB"
```
Clerk and Cloudflare R2 are replaced by stand-ins, so no keys are needed and real accounts are not affected.

When you add a feature or fix a bug, add a test for it: API calls in `backend/test`, pages in `frontend/e2e`.

## 9 -- Putting it online
See [DEPLOY.md](DEPLOY.md).
