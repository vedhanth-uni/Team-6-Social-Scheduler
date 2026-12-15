# Social Scheduler

A calendar you share with your friends. Put in your schedule, add friends as **close** or **professional**, and choose who sees each event (private, close, professional, or public). You can turn friends on to see their events next to yours, and join their events from the feed.

**Built with:** React + TypeScript + Vite (frontend), FastAPI + Python (backend), Supabase (database + login)

---

## What you need

- [Git](https://git-scm.com/downloads)
- [Python 3.12 or newer](https://www.python.org/downloads/) (on Windows, tick **"Add Python to PATH"** in the installer)
- [Node.js 22 LTS](https://nodejs.org/)
- A free [Supabase](https://supabase.com/) account

## 1. Get the code

```bash
git clone https://github.com/vedhanth-uni/Team-6-Social-Scheduler.git
cd Team-6-Social-Scheduler
git checkout development
```

## 2. Set up Supabase

Supabase is our database and handles logins. You don't need to make any tables, the backend creates them the first time it runs.

1. Make a new project at [supabase.com/dashboard](https://supabase.com/dashboard). Write down the **database password** you set.
2. Click **Connect** at the top of your project and copy three things:
   - the **Session pooler** connection string (under the database / connection string section)
   - the **Project URL**
   - the **publishable key** (starts with `sb_publishable_`)

   If you can't find them, see Supabase's guides: [connection string](https://supabase.com/docs/guides/database/connecting-to-postgres) and [API keys](https://supabase.com/docs/guides/getting-started/api-keys).
3. In **Authentication → URL Configuration**, add `http://localhost:5173/reset-password` to **Redirect URLs** so forgot password works. ([guide](https://supabase.com/docs/guides/auth/redirect-urls))
4. In **Authentication → Sign In / Providers → Email**, turn off **Confirm email** so test accounts can log in right away.

## 3. Start the backend

```bash
cd backend
python -m venv .venv
```

Turn on the virtual environment:

- Mac/Linux: `source .venv/bin/activate`
- Windows (PowerShell): `.venv\Scripts\Activate.ps1`

You should see `(.venv)` at the start of your terminal line.

Install the packages:

```bash
pip install -r requirements.txt
```

> **On Windows** this fails on `uvloop` (it doesn't run on Windows). Run this instead:
> ```powershell
> (Get-Content requirements.txt) -notmatch '^uvloop' | Set-Content req-win.txt
> pip install -r req-win.txt
> ```

Make your settings file:

- Mac/Linux: `cp .env.example .env`
- Windows: `copy .env.example .env`

Open `backend/.env` in a text editor and set these two lines:

```
DATABASE_URL=postgresql+psycopg://postgres.abcdefgh:YOUR_PASSWORD@aws-0-us-east-1.pooler.supabase.com:5432/postgres
SUPABASE_URL=https://abcdefgh.supabase.co
```

For `DATABASE_URL`, paste the Session pooler string from step 2 and change two things:
- `postgresql://` becomes **`postgresql+psycopg://`** (the backend won't start without this)
- `[YOUR-PASSWORD]` becomes your database password (no brackets)

Leave everything else in the file as it is.

Run it:

```bash
uvicorn app.main:app --reload --port 8000
```

Open http://localhost:8000/health. If you see `WE'RE LIVE!!!`, the backend is working. Leave this terminal open.

## 4. Start the frontend

Open a **second terminal** in the project folder:

```bash
cd frontend
npm install
```

Create a file called `.env.local` inside the `frontend` folder with your values from step 2:

```
VITE_SUPABASE_URL=https://abcdefgh.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxxxxxx
VITE_API_URL=http://127.0.0.1:8000
```

Run it:

```bash
npm run dev
```

Open http://localhost:5173.

## 5. Check that it works

1. Click **Sign-Up**, make an account, then log in. You should land on the calendar.
2. Click **+ Add Event** and make an event. It shows up on the calendar.
3. To try the social features, open a private/incognito window and sign up a second account. From the first account click **Find Friends**, search for the second one, and add them. Accept the request from the second account, then tick each other under **Friends** to see each other's events.

## Running the tests

Backend (with `(.venv)` turned on):

```bash
cd backend
python -m pytest tests
```

Frontend:

```bash
cd frontend
npm test
```

These don't need Supabase. They also run automatically on GitHub every time someone pushes.

## Common problems

| Problem | Fix |
| --- | --- |
| `running scripts is disabled on this system` when activating on Windows | Run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` in PowerShell, type `Y`, then try again. |
| `No module named 'psycopg2'` | `DATABASE_URL` has to start with `postgresql+psycopg://`, not `postgresql://`. |
| `failed to resolve host 'host'` | `DATABASE_URL` is still the example value. Paste in your real one. |
| `UnicodeDecodeError` when the backend starts | `.env` was saved in the wrong format. Create it in VS Code or Notepad, not with `echo` in PowerShell. |
| `password authentication failed` | The password in `DATABASE_URL` is wrong. You can reset it in Supabase under Project Settings → Database. |
| Everything gives a 401 error | Log out and back in, and check that `SUPABASE_URL` in `backend/.env` matches `VITE_SUPABASE_URL` in `frontend/.env.local`. |
| Can't find a friend in search | They need to log in once first so their profile gets created. |
