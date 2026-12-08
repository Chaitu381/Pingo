import {
  Building2,
  Lightbulb,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { Navigate } from "react-router-dom";
import { LoginForm } from "../components/auth/LoginForm";
import { RegisterForm } from "../components/auth/RegisterForm";
import { PageContainer } from "../components/layout/PageContainer";
import { getSession } from "../services/authService";

type AuthMode = "sign-in" | "register";

const REGISTRATION_SUCCESS =
  "Registration completed. Sign in to access your bollards.";

export function LoginPage() {
  const session = getSession();
  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [loginEmail, setLoginEmail] = useState("");
  const [successMessage, setSuccessMessage] = useState<string | undefined>();

  if (session) {
    return (
      <Navigate
        to={session.role === "admin" ? "/admin" : "/user"}
        replace
      />
    );
  }

  const selectMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    if (nextMode === "register") setSuccessMessage(undefined);
  };

  const handleRegistered = (email: string) => {
    setLoginEmail(email);
    setSuccessMessage(REGISTRATION_SUCCESS);
    setMode("sign-in");
  };

  return (
    <main className="min-h-[100dvh] overflow-x-hidden bg-[#F4F7FB] py-4 sm:py-8 lg:flex lg:items-center lg:py-12">
      <PageContainer>
        <section className="mx-auto grid max-w-6xl overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-[0_24px_70px_rgba(15,23,42,0.10)] lg:min-h-[650px] lg:grid-cols-[1.02fr_0.98fr]">
          <div className="relative hidden overflow-hidden bg-slate-950 p-10 text-white lg:flex lg:flex-col lg:justify-between">
            <div
              aria-hidden="true"
              className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-blue-600/30 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="absolute -bottom-20 -left-16 h-72 w-72 rounded-full bg-cyan-400/15 blur-3xl"
            />

            <div className="relative">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/10">
                <Lightbulb size={24} aria-hidden="true" />
              </div>
              <p className="mt-6 text-xs font-extrabold uppercase tracking-[0.18em] text-blue-300">
                Arcot Smart Bollard
              </p>
              <h1 className="mt-3 max-w-lg text-4xl font-black leading-tight tracking-tight">
                Intelligent Lighting &amp; Device Control
              </h1>
              <p className="mt-4 max-w-md text-sm leading-6 text-slate-300">
                Securely control connected bollards, lighting and AI access from one operational workspace.
              </p>
            </div>

            <div className="relative grid gap-3 sm:grid-cols-3">
              {[
                [ShieldCheck, "Secure access"],
                [Building2, "Fleet control"],
                [Sparkles, "Gemini ready"],
              ].map(([Icon, label]) => {
                const Component = Icon as typeof ShieldCheck;
                return (
                  <div
                    key={String(label)}
                    className="rounded-2xl border border-white/10 bg-white/5 p-4"
                  >
                    <Component size={19} aria-hidden="true" className="text-blue-300" />
                    <p className="mt-3 text-xs font-bold text-slate-200">{String(label)}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex min-w-0 flex-col justify-center p-4 sm:p-7 lg:p-10">
            <header className="mb-6 text-center lg:text-left">
              <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-blue-50 text-primary-blue lg:mx-0">
                <ShieldCheck aria-hidden="true" size={28} strokeWidth={2} />
              </div>
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-primary-blue lg:hidden">
                Arcot Smart Bollard
              </p>
              <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
                {mode === "sign-in" ? "Welcome back" : "Create your account"}
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                {mode === "sign-in"
                  ? "Sign in to access your Smart Bollard workspace."
                  : "Register only when you have been authorized to use the platform."}
              </p>
            </header>

            <div
              className="mb-6 grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-100 p-1"
              role="tablist"
              aria-label="Authentication mode"
            >
              {(["sign-in", "register"] as const).map((tab) => {
                const selected = mode === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-controls={`${tab}-panel`}
                    id={`${tab}-tab`}
                    onClick={() => selectMode(tab)}
                    className={`min-h-11 rounded-lg px-4 py-2 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue ${
                      selected
                        ? "bg-white text-slate-950 shadow-sm"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {tab === "sign-in" ? "Sign In" : "Register"}
                  </button>
                );
              })}
            </div>

            {mode === "sign-in" ? (
              <div
                id="sign-in-panel"
                role="tabpanel"
                aria-labelledby="sign-in-tab"
              >
                <LoginForm
                  key={`${loginEmail}-${successMessage ?? "default"}`}
                  initialEmail={loginEmail}
                  successMessage={successMessage}
                />
              </div>
            ) : (
              <div
                id="register-panel"
                role="tabpanel"
                aria-labelledby="register-tab"
              >
                <RegisterForm onRegistered={handleRegistered} />
              </div>
            )}
          </div>
        </section>
      </PageContainer>
    </main>
  );
}
