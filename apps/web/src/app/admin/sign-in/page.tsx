import { SignInForm } from '@/features/admin/ui/sign-in-form';

export default function SignInPage() {
  return (
    <div className="mx-auto max-w-sm py-16">
      <h1 className="font-display text-3xl">Sign in</h1>
      <p className="mt-2 text-sm text-ink-600">The editor is for staff accounts.</p>
      <SignInForm />
    </div>
  );
}
