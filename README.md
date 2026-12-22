# VYORA App

A fitness platform designed to connect students and personal trainers through structured training, progress tracking, and intelligent assistance.

## Project status

The application is in its initial development stage.

## Stack

- React
- TypeScript
- Vite
- Tailwind CSS
- Supabase Authentication
- Supabase PostgreSQL

## Initial scope

- Sign in with email and password
- Create an account with email, password, and password confirmation
- Validate matching passwords
- Password recovery
- Supabase profile creation through a database trigger

Additional profile information, such as the user's name and account type (student or personal trainer), will be collected in later steps.

## Development

The `main` branch is reserved for stable versions. Active implementation takes place in the `development` branch.

## Getting started

```bash
npm install
cp .env.example .env
npm run dev
```

Set the following variables in your local `.env` file:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
```

The publishable key is intended for browser use. Never expose a Supabase secret key or service-role key in frontend code or commit it to the repository.

The interface can be explored without Supabase credentials; authentication actions will show a configuration message until the project is connected.

## License

This project is currently private and under active development.
