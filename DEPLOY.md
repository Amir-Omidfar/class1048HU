# Putting the site online

| Part | Where | What it does |
|---|---|---|
| Site | Vercel | the pages people see (`frontend`) |
| API | Render | posts, comments, members (`backend`) |
| Database | Neon | keeps everything that is written |
| Files | Cloudflare R2 | keeps recordings, images and documents |
| Sign-in | Clerk | accounts |

Part 1 puts a trial version online without a domain. Part 2 makes it the real site once you own one.

**Keep every key private.** Type them only into the pages below, never into a chat, an email or a file in this project.

## Part 1: a trial version

### 1. Neon: the database
1. Make an account at neon.com and create a project. Choose a region close to the one in `render.yaml` (Oregon: AWS US West 2).
2. Click **Connect** and turn **Connection pooling off**. Database updates do not work through the pooled address.
3. Copy the address that starts with `postgresql://`. This is `DATABASE_URL`. There should be no `-pooler` in it.

### 2. Cloudflare R2: recordings
1. Under **R2 object storage**, create a bucket called `class1048-recordings`. Do not turn on public access.
2. On the R2 overview page, next to **API Tokens**, click **Manage** and create a token with **Object Read & Write**, for this bucket only.
3. Copy the **Access Key ID** and **Secret Access Key**. The secret is shown only once. You also need the **Account ID**, which is the first part of your storage address: `https://ACCOUNT_ID.r2.cloudflarestorage.com`.

### 3. Render: the API
1. Choose **New**, then **Blueprint**, and pick this repository. Render reads `render.yaml`.
2. Fill in what it asks for:

   | Setting | Value |
   |---|---|
   | `DATABASE_URL` | from step 1 |
   | `SITE_URL` | `http://localhost:3000` for now; changed in step 5 |
   | `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | the same test keys as in `backend/.env` |
   | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | from step 2 |
   | `R2_BUCKET` | `class1048-recordings` |

3. When it is live, open its address with `/health` at the end. It should say `{"ok":true}`.

If it does not start, the log names the missing setting. A `SECURITY WARNING` about SSL modes in the log is normal.

### 4. Vercel: the site
1. Choose **Add New**, then **Project**, and import this repository.
2. Set **Root Directory** to `frontend`.
3. Add these under **Environment Variables**:

   | Setting | Value |
   |---|---|
   | `NEXT_PUBLIC_API_URL` | the Render address, such as `https://class1048-api.onrender.com` |
   | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | the test key that starts with `pk_test_` |
   | `CLERK_SECRET_KEY` | the test key that starts with `sk_test_` |

4. Click **Deploy** and copy the address of the site, such as `https://class1048.vercel.app`.

These settings are built into the pages. After changing one, redeploy under **Deployments**.

### 5. Connect them
1. In Render, under **Environment**, change `SITE_URL` to the address of the site. Only this address can use the API.
2. In Cloudflare, open the bucket, then **Settings**, **CORS Policy**, **Add CORS policy**, and paste this with your address, without a `/` at the end:
   ```
   [{ "AllowedOrigins": ["https://class1048.vercel.app"], "AllowedMethods": ["PUT", "GET"], "AllowedHeaders": ["Content-Type"] }]
   ```

### 6. Make yourself admin
Sign in on the site once. Then in Neon's **SQL Editor** run `SELECT id, clerk_id, role FROM users;` to find your id, and:
```
UPDATE users SET role = 'admin' WHERE id = YOUR_ID;
```

### 7. Try it
- Write a post, comment on it, and delete it.
- Upload a recording and play it, also on a phone.
- Open the site signed out: private sections must not be visible.
- **Ask a few classmates to open it from where they live.** Some hosting companies block certain countries. Do this before buying a domain.

## Part 2: the real site, with your domain

Accounts and posts from the trial do not move over, so start clean.

1. **Vercel:** under **Settings**, **Domains**, add the domain and make the DNS records it shows at the company you bought it from.
2. **Clerk:** open the **Development** menu at the top, choose **Create production instance** and enter the domain. Add the DNS records from its **Domains** page. They can take up to 48 hours. If the domain is on Cloudflare, set them to **DNS only**. Sign-in with Google needs your own Google credentials here; email sign-in does not.
3. **Neon:** create a second database in the same project and copy its address, again with pooling off.
4. **Render:** set `DATABASE_URL` to the new database, `SITE_URL` to the domain, and both Clerk keys to the new `pk_live_` and `sk_live_` ones. If the site opens with and without `www`, list both: `https://example.com,https://www.example.com`.
5. **Vercel:** set the same two Clerk keys for **Production**, then redeploy.
6. **Cloudflare:** put the domain in the CORS policy in place of the trial address, and empty the bucket.
7. Do steps 6 and 7 of part 1 again.

Keep using the test keys on your own computer.

## After that
- **Updates:** merging a pull request into `main` updates both parts, and Render changes the database by itself. Nothing checks the tests for you, so run `./test.sh` before every merge.
- **Preview addresses:** Vercel makes one for each pull request. They show the pages but cannot use the API, so they never touch real posts.
- **First visit is slow:** Render's free plan sleeps after 15 minutes without visitors and takes about a minute to wake up. A paid plan does not sleep.
- **Backups:** Neon's free plan can only go back 6 hours. To keep a copy on your computer, run `pg_dump "DATABASE_URL" > backup.sql` with a `pg_dump` at least as new as Neon's Postgres. The copy holds private posts, so store it safely and outside this project.
- **Recordings:** R2 is free up to 10 GB, then about $0.02 per GB each month.
