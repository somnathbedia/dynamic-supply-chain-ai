# Supply Chain AI (Node.js + Express + React Final Version)

## Quick Start

### 1. Backend Setup (Node.js)
```bash
cd backend
cp .env.example .env   # Fill MONGO_URL, GROQ_API_KEY, WEATHER_API_KEY, JWT_SECRET
npm install
node seed_admin.js     # Create your first Admin Username & Password
node seed_vendors.js   # (Optional) Seed default Indian manufacturers
npm start              # Runs on http://127.0.0.1:8000
```

### 2. Frontend Setup (React + Vite)
```bash
cd frontend
npm install
npm run dev
```

For production deployment (Render + Vercel), set `VITE_API_URL=https://your-render-backend.onrender.com` in your frontend environment variables.
