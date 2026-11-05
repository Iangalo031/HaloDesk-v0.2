import AdminLogin from '@/components/AdminLogin';

const errorText: Record<string, string> = {
  invalid: 'Invalid admin password. Check ADMIN_PASSWORD in .env.local.',
  locked: 'Too many failed login attempts. Try again later.',
  unavailable: 'Login unavailable. Check the PowerShell terminal and your .env.local file.',
};

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const serverError = error && Object.hasOwn(errorText, error) ? errorText[error] : undefined;
  return <main className="login-page"><AdminLogin serverError={serverError} /></main>;
}
