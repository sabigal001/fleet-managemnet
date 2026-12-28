# FleetLog — Commercial Truck Fleet & Driver Activity Logbook (Monorepo)

Low-data, offline-first Progressive Web App (PWA) for commercial truck fleet management and daily driver revenue/expense logging.

- **`/backend`**: Django 5.x + Django REST Framework + PyJWT + ReportLab (pure-Python PDF) + WhiteNoise — configured for **PythonAnywhere**.
- **`/frontend`**: Next.js (App Router) + TypeScript + Tailwind CSS + Lucide Icons + Service Worker offline sync — configured for **Vercel**.

## Local Quickstart

### 1. Backend (`/backend`)
```bash
cd backend
python -m venv venv
# Windows: venv\Scripts\activate  |  macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
copy .env.example .env
python manage.py migrate
python manage.py seed_demo
python manage.py runserver
```

Demo credentials after `seed_demo`:
- **Admin:** `admin@demo.fleet` / PIN `1234` (Company ID: `TRK-4821`)
- **Driver (assigned truck):** Company ID `TRK-4821` / Phone `08030001111` / Passcode `1234`
- **Driver (ready to claim truck):** Company ID `TRK-4821` / Phone `08030002222` / Passcode `1234`

### 2. Frontend (`/frontend`)
```bash
cd frontend
npm install
copy .env.example .env.local
npm run dev
```

Visit `http://localhost:3000`.
