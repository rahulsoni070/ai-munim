import { useState } from 'react';
import { Link } from 'react-router';
import { loginSchema, signupSchema } from '@ai-munim/shared';
import { useAuth } from '../auth.jsx';
import { Button, ErrorNote, Field } from '../components/ui.jsx';

// The made-up shop from db/seeds/seed.py. These two values are public on purpose. Never put a real login here.
const DEMO = { email: 'demo@aimunim.example', password: 'demo-dukaan' };
function fillDemo(form) {
  for (const [name, value] of Object.entries(DEMO)) form.elements[name].value = value;
}

// Login and signup are the same form with different fields.
function AuthForm({ title, button, busyText, schema, fields, onSubmit, footer, demo }) {
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.target));
    const check = schema.safeParse(form); // the same rules as the server
    if (!check.success) return setError(check.error.issues[0]);
    setError(null);
    setBusy(true);
    try {
      await onSubmit(check.data);
    } catch (problem) {
      setError(problem);
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col justify-center gap-10 px-5 py-10 md:flex-row md:items-center">
      <div className="md:flex-1">
        <img src="/icon.svg" alt="" className="h-14 w-14" />
        <p className="mt-4 text-3xl font-bold text-bahi">AI Munim</p>
        <p className="mt-2 max-w-sm text-lg">Type a sale the way you speak. Your register stays exact.</p>
        <p className="mt-5 max-w-sm rounded-lg border-l-4 border-thread bg-white px-4 py-3">
          “2 maggi 28, ek parle g 10, Ramesh udhaar”
        </p>
      </div>
      <form onSubmit={submit} noValidate className="space-y-4 rounded-xl border border-line bg-white p-6 md:w-96">
        <h1 className="text-2xl font-bold">{title}</h1>
        {fields.map((field) => <Field key={field.name} {...field} />)}
        <ErrorNote error={error} />
        <Button type="submit" className="w-full" disabled={busy}>{busy ? busyText : button}</Button>
        {demo && <Button kind="plain" className="w-full" disabled={busy} onClick={(e) => { fillDemo(e.currentTarget.form); setError(null); }}>Use demo login</Button>}
        <p className="text-center text-ink-soft">{footer}</p>
      </form>
    </div>
  );
}

const link = 'font-semibold text-bahi underline underline-offset-2';

export function LoginPage() {
  const { login } = useAuth();
  return (
    <AuthForm
      title="Log in"
      button="Log in"
      busyText="Logging in…"
      demo
      schema={loginSchema}
      onSubmit={login}
      fields={[
        { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' },
        { name: 'password', label: 'Password', type: 'password', autoComplete: 'current-password' },
      ]}
      footer={<>New here? <Link className={link} to="/signup">Create your shop</Link></>}
    />
  );
}

export function SignupPage() {
  const { signup } = useAuth();
  return (
    <AuthForm
      title="Create your shop"
      button="Create shop"
      busyText="Creating your shop…"
      schema={signupSchema}
      onSubmit={signup}
      fields={[
        { name: 'name', label: 'Your name', autoComplete: 'name' },
        { name: 'shopName', label: 'Shop name', autoComplete: 'organization' },
        { name: 'city', label: 'City', autoComplete: 'address-level2' },
        { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' },
        { name: 'password', label: 'Password', type: 'password', autoComplete: 'new-password', hint: 'At least 8 characters' },
      ]}
      footer={<>Already have a shop? <Link className={link} to="/login">Log in</Link></>}
    />
  );
}
