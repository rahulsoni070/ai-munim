// Small building blocks, so every page looks the same.

export function Button({ kind = 'main', className = '', ...props }) {
  const kinds = {
    main: 'bg-bahi text-white hover:bg-bahi-dark',
    plain: 'border border-line bg-white text-ink hover:border-ink-soft',
    paid: 'bg-paid text-white hover:brightness-90',
  };
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${kinds[kind]} ${className}`}
      {...props}
    />
  );
}

export function Field({ label, hint, className = '', ...props }) {
  return (
    <label className={`block ${className}`}>
      <span className="text-sm font-medium">{label}</span>
      <input className={inputStyle + ' mt-1'} {...props} />
      {hint && <span className="mt-1 block text-sm text-ink-soft">{hint}</span>}
    </label>
  );
}

export const inputStyle =
  'min-h-11 w-full rounded-lg border border-line bg-white px-3 py-2 text-base placeholder:text-ink-soft/70 focus:border-bahi';

export function Card({ className = '', ...props }) {
  return <section className={`rounded-xl border border-line bg-white p-4 ${className}`} {...props} />;
}

export function PageTitle({ title, children }) {
  return (
    <header className="mb-4 flex flex-wrap items-end justify-between gap-2">
      <h1 className="text-2xl font-bold">{title}</h1>
      {children}
    </header>
  );
}

// Problems are read out by screen readers because of role="alert".
export function ErrorNote({ error }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-lg bg-bahi-soft px-3 py-2 text-bahi-dark">
      {error.message ?? String(error)}
    </p>
  );
}

export function Loading({ what = 'Loading' }) {
  return <p role="status" className="py-8 text-center text-ink-soft">{what}…</p>;
}

export function Empty({ children }) {
  return <p className="py-6 text-center text-ink-soft">{children}</p>;
}
