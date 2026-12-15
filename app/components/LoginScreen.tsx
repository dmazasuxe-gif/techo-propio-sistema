"use client";

import React, { useState } from "react";
import { Lock, User, ArrowRight, AlertCircle, Mail, Eye, EyeOff } from "lucide-react";

interface LoginScreenProps {
  onLogin: () => void;
}

export default function LoginScreen({ onLogin }: LoginScreenProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");

    try {
      if (isRegistering) {
        if (!email || !username || !password || !verificationCode) {
          setError("Por favor completa todos los campos (incluyendo el código de 6 dígitos).");
          setIsLoading(false);
          return;
        }
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, username, password, verificationCode }),
        });
        const data = await res.json();
        if (data.success) {
          onLogin();
        } else {
          setError(data.message || "Error al registrar la cuenta.");
        }
      } else {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, password }),
        });
        const data = await res.json();
        if (data.success) {
          onLogin();
        } else {
          setError(data.message || "Usuario o contraseña incorrectos");
        }
      }
    } catch {
      setError("Error de conexión al servidor");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="login-root">
      {/* ── ANIMATED BACKGROUND ── */}
      <div className="login-bg">
        {/* Grid pattern overlay */}
        <div className="login-grid" />
        {/* Glow blobs */}
        <div className="login-blob login-blob-1" />
        <div className="login-blob login-blob-2" />
        <div className="login-blob login-blob-3" />
      </div>

      {/* ── CONTENT ── */}
      <div className="login-content">

        {/* LOGO */}
        <div className="login-logo-wrap">
          <div className="login-logo-glow" />
          <div className="login-logo-frame">
            <img
              src="/logo.jpg"
              alt="Maza Quiroz Constructora"
              className="login-logo-img"
            />
          </div>
        </div>

        {/* CARD */}
        <div className="login-card">

          {/* Card Header */}
          <div className="login-card-header">
            <h1 className="login-title">
              {isRegistering ? "Crear una cuenta" : "Bienvenido de nuevo"}
            </h1>
            <p className="login-subtitle">
              {isRegistering
                ? "Ingresa tus datos para registrarte"
                : "Inicia sesión para acceder a tu panel de control"}
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="login-form">

            {/* Email – only when registering */}
            {isRegistering && (
              <div className="login-field">
                <div className="login-input-wrap">
                  <Mail className="login-icon" />
                  <input
                    id="login-email"
                    aria-label="Correo electrónico"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tu@correo.com"
                    className="login-input"
                    autoComplete="email"
                  />
                </div>
              </div>
            )}

            {/* Username */}
            <div className="login-field">
              <div className="login-input-wrap">
                <User className="login-icon" />
                <input
                  id="login-username"
                  aria-label="Usuario"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="ej. admin"
                  className="login-input"
                  autoComplete="username"
                />
              </div>
            </div>

            {/* Password */}
            <div className="login-field">
              <div className="login-input-wrap">
                <Lock className="login-icon" />
                <input
                  id="login-password"
                  aria-label="Contraseña"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="login-input login-input-pw"
                  autoComplete={isRegistering ? "new-password" : "current-password"}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="login-eye-btn"
                  aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* TOTP Verification Code - only when registering */}
            {isRegistering && (
              <div className="login-field mt-2 p-4 bg-[#111113] border border-[#26262a] rounded-[20px] relative overflow-hidden">
                                <label className="text-xs font-semibold text-[#e58b47] uppercase tracking-[0.06em] mb-2 flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  Autorización requerida
                </label>
                <p className="text-[11px] text-slate-400 mb-3 leading-relaxed">
                  Para registrarte, solicita al administrador el <strong>Código Dinámico (6 dígitos)</strong>. Este código cambia cada 30 segundos.
                </p>
                <div className="login-input-wrap">
                  <Lock className="login-icon" />
                  <input
                    id="login-verification"
                    aria-label="Código de autorización"
                    type="text"
                    maxLength={6}
                    value={verificationCode}
                    onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="Ej: 123456"
                    className="login-input tabular-nums tracking-[0.5em] font-medium text-white text-center"
                    style={{ paddingLeft: '14px' }}
                    autoComplete="off"
                  />
                </div>
              </div>
            )}

            {/* Error */}
            {error && (
              <div className="login-error">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Submit */}
            <button
              id="login-submit-btn"
              type="submit"
              disabled={isLoading}
              className="login-btn"
            >
              {isLoading ? (
                <span className="login-spinner" />
              ) : (
                <>
                  <span>{isRegistering ? "Crear cuenta" : "Ingresar al sistema"}</span>
                  <ArrowRight className="w-4 h-4 login-btn-arrow" />
                </>
              )}
            </button>

            {/* Toggle register / login */}
            <p className="login-toggle-text">
              {isRegistering ? "¿Ya tienes una cuenta?" : "¿No tienes cuenta?"}{" "}
              <button
                type="button"
                onClick={() => { setIsRegistering(!isRegistering); setError(""); }}
                className="login-toggle-btn"
              >
                {isRegistering ? "Inicia sesión" : "Regístrate"}
              </button>
            </p>
          </form>
        </div>

        {/* Footer */}
        <footer className="login-footer">
          © {new Date().getFullYear()} <span className="login-footer-brand">Maza Quiroz Constructora</span>. Todos los derechos reservados.
        </footer>
      </div>

      {/* ── INLINE STYLES (no Tailwind utility conflicts) ── */}
      <style>{`
        .login-root {
          min-height: 100svh; width: 100%;
          display: flex; align-items: center; justify-content: center;
          position: relative; overflow: hidden;
          font-family: var(--font-inter), ui-sans-serif, system-ui, sans-serif;
          font-feature-settings: "cv11", "ss01";
          background-color: #111113; color: #ededef;
        }
        .login-bg { position: absolute; inset: 8px; z-index: 0; pointer-events: none; border-radius: 32px; overflow: hidden;
          background: radial-gradient(120% 80% at 50% 0%, #1c1c1f 0%, #111113 60%); }
        .login-grid, .login-blob { display: none; }

        .login-content {
          position: relative; z-index: 10; width: 100%; max-width: 440px;
          padding: 24px 16px 32px; display: flex; flex-direction: column; align-items: center; gap: 28px;
        }
        .login-logo-wrap { position: relative; width: 112px; animation: fadeSlideDown 0.8s cubic-bezier(0.16,1,0.3,1) both; }
        .login-logo-glow { display: none; }
        .login-logo-frame { position: relative; border-radius: 999px; overflow: hidden; background: #fff; aspect-ratio: 1; display: flex; align-items: center; justify-content: center; padding: 12px; }
        .login-logo-img { width: 100%; height: 100%; display: block; object-fit: contain; }

        .login-card {
          width: 100%; background: #18181b; border: 1px solid #26262a; border-radius: 28px; overflow: hidden;
          animation: fadeSlideUp 0.8s 0.1s cubic-bezier(0.16,1,0.3,1) both;
        }
        .login-card-header { padding: 32px 28px 8px; text-align: center; }
        .login-title { font-size: clamp(1.5rem, 5vw, 1.875rem); font-weight: 500; color: #fff; letter-spacing: -0.03em; line-height: 1.1; margin: 0 0 8px; }
        .login-subtitle { font-size: 0.9375rem; color: #a1a1a8; margin: 0; }

        .login-form { padding: 24px 28px 28px; display: flex; flex-direction: column; gap: 12px; }
        @media (max-width: 400px) { .login-card-header { padding: 26px 20px 4px; } .login-form { padding: 20px; } }
        .login-field { display: flex; flex-direction: column; gap: 6px; }
        .login-input-wrap { position: relative; display: flex; align-items: center; }
        .login-icon { position: absolute; left: 18px; width: 18px; height: 18px; color: #85858d; pointer-events: none; transition: color 0.2s; }
        .login-input-wrap:focus-within .login-icon { color: #fff; }
        .login-input {
          width: 100%; min-height: 52px; padding: 0 18px 0 48px;
          background: #111113; border: 1px solid #26262a; border-radius: 999px;
          color: #fff; font-size: 1rem; font-family: inherit; outline: none;
          transition: border-color 0.2s, box-shadow 0.2s; -webkit-appearance: none;
        }
        .login-input::placeholder { color: #5c5c63; }
        .login-input:focus { border-color: #e58b47; box-shadow: 0 0 0 3px rgba(229,139,71,0.2); }
        .login-input-pw { padding-right: 52px; }
        .login-eye-btn { position: absolute; right: 8px; width: 40px; height: 40px; color: #a1a1a8; background: none; border: none; cursor: pointer; border-radius: 999px; display: flex; align-items: center; justify-content: center; transition: color 0.2s, background 0.2s; }
        .login-eye-btn:hover { color: #fff; background: rgba(255,255,255,0.06); }

        .login-error { display: flex; align-items: center; gap: 8px; padding: 12px 16px; background: rgba(244,63,94,0.1); border: 1px solid rgba(244,63,94,0.25); border-radius: 18px; color: #fda4af; font-size: 0.875rem; font-weight: 500; animation: fadeIn 0.25s ease; }

        .login-btn {
          display: flex; align-items: center; justify-content: center; gap: 10px; width: 100%; min-height: 52px; margin-top: 6px;
          background: #fff; color: #17181a; font-size: 1rem; font-weight: 500; font-family: inherit;
          border: none; border-radius: 999px; cursor: pointer; transition: background 0.2s, transform 0.15s; -webkit-appearance: none;
        }
        .login-btn:hover:not(:disabled) { background: #ececee; }
        .login-btn:active:not(:disabled) { transform: scale(0.98); }
        .login-btn:disabled { opacity: 0.55; cursor: not-allowed; }
        .login-btn-arrow { transition: transform 0.4s cubic-bezier(0.16,1,0.3,1); }
        .login-btn:hover .login-btn-arrow { transform: translateX(3px); }
        .login-spinner { display: inline-block; width: 20px; height: 20px; border: 2.5px solid rgba(23,24,26,0.2); border-top-color: #17181a; border-radius: 50%; animation: spin 0.75s linear infinite; }

        .login-toggle-text { text-align: center; font-size: 0.875rem; color: #a1a1a8; margin: 6px 0 0; }
        .login-toggle-btn { background: none; border: none; color: #fff; font-weight: 500; font-size: inherit; font-family: inherit; cursor: pointer; padding: 0; text-decoration: underline; text-decoration-color: rgba(255,255,255,0.3); text-underline-offset: 4px; transition: text-decoration-color 0.2s; }
        .login-toggle-btn:hover { text-decoration-color: #fff; }

        .login-footer { font-size: 0.8125rem; color: #85858d; text-align: center; animation: fadeSlideUp 0.8s 0.2s cubic-bezier(0.16,1,0.3,1) both; }
        .login-footer-brand { color: #ededef; font-weight: 500; }

        @keyframes fadeSlideDown { from { opacity: 0; transform: translateY(-12px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes fadeSlideUp { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes spin { to { transform: rotate(360deg); } }
        @media (prefers-reduced-motion: reduce) { .login-logo-wrap, .login-card, .login-footer { animation: none; } }

        @supports (padding: max(0px)) {
          .login-content { padding-top: max(24px, env(safe-area-inset-top)); padding-bottom: max(32px, env(safe-area-inset-bottom)); }
        }
      `}</style>
    </div>
  );
}
