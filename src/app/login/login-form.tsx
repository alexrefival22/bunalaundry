"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/field";
import { api, describeFieldErrors } from "@/lib/http";

type DemoAccount = { label: string; email: string; password: string };

export function LoginForm({ demoAccounts }: { demoAccounts: DemoAccount[] }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);

    const result = await api.post<{ redirectTo: string }>("/api/auth/login", { email, password });
    if (!result.ok) {
      setError(describeFieldErrors(result.details) ?? result.message);
      setLoading(false);
      return;
    }

    router.replace(result.data?.redirectTo || "/dashboard");
    router.refresh();
  }

  return (
    <div className="card p-5 shadow-lift sm:p-6">
      <div className="mb-5">
        <h2 className="text-xl font-semibold tracking-tight">Masuk ke akun Anda</h2>
        <p className="mt-1 text-sm text-muted">Gunakan email dan kata sandi yang diberikan admin.</p>
      </div>

      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        <Field label="Email" htmlFor="email" required>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            inputMode="email"
            placeholder="nama@bunalaundry.id"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            autoFocus
          />
        </Field>

        <Field label="Kata sandi" htmlFor="password" required>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </Field>

        <FormError>{error}</FormError>

        <Button type="submit" className="w-full" loading={loading}>
          Masuk
        </Button>
      </form>

      {demoAccounts.length > 0 ? (
        <div className="mt-6 border-t pt-4" style={{ borderColor: "rgb(var(--border))" }}>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Akun demo</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {demoAccounts.map((account) => (
              <button
                key={account.email}
                type="button"
                onClick={() => {
                  setEmail(account.email);
                  setPassword(account.password);
                  setError(null);
                }}
                className="btn btn-secondary btn-sm justify-start"
                title={account.email}
              >
                {account.label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-muted">
            Klik peran untuk mengisi kredensial demo (hanya tampil di mode pengembangan).
          </p>
        </div>
      ) : null}
    </div>
  );
}