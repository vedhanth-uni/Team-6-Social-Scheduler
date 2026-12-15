# Social Scheduler

A calendar you share with your friends. Put in your schedule, add friends as **close** or **professional**, and choose who sees each event (private, close, professional, or public). You can turn friends on to see their events next to yours, and join their events from the feed.

**Built with:** React + TypeScript + Vite (frontend), FastAPI + Python (backend), Supabase (database + login)

---

## What you need

- [Git](https://git-scm.com/)
- [Python 3.12](https://www.python.org/downloads/)
- [Node.js 22](https://nodejs.org/)
- Our Supabase keys (ask a team member)

## 1. Get the code

```bash
git clone https://github.com/vedhanth-uni/Team-6-Social-Scheduler.git
cd Team-6-Social-Scheduler
git checkout development
```

## 2. Start the backend

```bash
cd backend
python -m venv .venv
```

Turn on the virtual environment:

- Mac/Linux: `source .venv/bin/activate`
- Windows: `.venv\Scripts\Activate.ps1`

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

```bash
cp .env.example .env
```

(On Windows: `copy .env.example .env`)

Open `.env` and fill in these two from the Supabase dashboard. Leave everything else as it is.

- `DATABASE_URL`: Project Settings → Database → connection string (URI)
- `SUPABASE_URL`: Project Settings → API → Project URL

Run it:

```bash
uvicorn app.main:app --reload --port 8000
```

Go to http://localhost:8000/health. If you see a message, the backend is working.

## 3. Start the frontend

Open a **second terminal** and leave the backend running.

```bash
cd frontend
npm install
```

Make a file called `frontend/.env.local` and paste this in, using your Supabase values:

```
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
VITE_API_URL=http://127.0.0.1:8000
```

Both are in Supabase under Project Settings → API.

Run it:

```bash
npm run dev
```

Go to http://localhost:5173 and sign up.

## 4. Supabase settings (one time)

In Supabase, go to **Authentication**:

- **URL Configuration:** add `http://localhost:5173/reset-password` to Redirect URLs (needed for forgot password).
- **Sign In / Providers → Email:** turn off "Confirm email" if you don't want to confirm every test account by email.

## Running the tests

```bash
cd backend
python -m pytest tests
```

```bash
cd frontend
npm test
```

Tests also run automatically on GitHub every time someone pushes.

## Common problems

| Problem | Fix |
| --- | --- |
| `UnicodeDecodeError` when the backend starts | `.env` was saved in the wrong format. Make it in VS Code or Notepad, not with `echo` in PowerShell. |
| `failed to resolve host 'host'` | `DATABASE_URL` is still the example. Paste the real one. |
| Everything gives a 401 error | Log in again, and make sure `SUPABASE_URL` matches `VITE_SUPABASE_URL`. |
| Can't find a friend in search | They need to log in once first. |
