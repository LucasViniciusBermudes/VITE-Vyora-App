# VYORA App

A fitness platform designed to connect students and personal trainers through structured training, progress tracking, and intelligent assistance.

## Project status

The application is in its initial development stage.

## Planned stack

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

Additional profile information, such as the user's name, will be collected in a later onboarding step.

## Development

The `main` branch is reserved for stable versions. Active implementation will take place in the `development` branch.

## Getting started

Once the initial application scaffold is available:

```bash
npm install
npm run dev
```

## License

This project is currently private and under active development.


## Environment configuration

Create a local `.env` file from `.env.example` and add your Supabase project URL and publishable anon key. Never commit private service-role keys.

The interface can be explored without Supabase credentials; authentication actions will show a configuration message until the project is connected.
