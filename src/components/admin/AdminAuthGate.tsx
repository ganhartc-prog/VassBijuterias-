import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MailCheck,
  RefreshCw,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import { BrandLogoSvg } from '../../assets/BrandLogos';
import { SafeImage } from '../SafeImage';
import {
  isAuthorizedAdminEmail,
  isAuthorizedAdminUidForEmail,
} from '../../config/admins';
import { BRAND_INFO, VISUAL_ASSETS } from '../../config/brand';
import { useAuth } from '../../contexts/AuthContext';
import { evaluateAdminAccess } from '../../router/routes';

interface AdminAuthGateProps {
  onBackToStore: () => void;
}

type AdminAuthMode = 'login' | 'register' | 'reset';

export function AdminAuthGate({ onBackToStore }: AdminAuthGateProps) {
  const {
    authReady,
    user,
    backendAdminVerified,
    isSigningIn,
    signInWithEmail,
    registerAuthorizedAdminWithEmail,
    sendPasswordReset,
    sendVerificationEmail,
    reloadEmailVerification,
    refreshSessionToken,
    signOut,
  } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authMode, setAuthMode] = useState<AdminAuthMode>('login');
  const [resetSent, setResetSent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [verifyingAction, setVerifyingAction] = useState(false);

  const accessState = evaluateAdminAccess({
    authReady,
    hasUser: Boolean(user),
    emailVerified: Boolean(user?.emailVerified),
    isAuthorizedEmail: isAuthorizedAdminEmail(user?.email),
    isUidAllowlisted: isAuthorizedAdminUidForEmail(user?.uid, user?.email),
    backendVerified: backendAdminVerified,
  });

  const switchMode = (nextMode: AdminAuthMode) => {
    setAuthMode(nextMode);
    setFormError(null);
    setResetSent(false);
    setPassword('');
    setConfirmPassword('');
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (authMode === 'reset') {
        await sendPasswordReset(email);
        setResetSent(true);
      } else if (authMode === 'register') {
        if (!isAuthorizedAdminEmail(email)) {
          throw new Error(
            'Apenas o email administrativo autorizado pode criar palavra-passe nesta área.',
          );
        }
        if (password.length < 8) {
          throw new Error('A palavra-passe deve ter pelo menos 8 caracteres.');
        }
        if (password !== confirmPassword) {
          throw new Error('As palavras-passe introduzidas não coincidem.');
        }
        await registerAuthorizedAdminWithEmail(email, password);
        setPassword('');
        setConfirmPassword('');
      } else {
        await signInWithEmail(email, password);
        setPassword('');
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro na autenticação.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    setVerifyingAction(true);
    setFormError(null);
    try {
      await sendVerificationEmail();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Erro ao enviar email.');
    } finally {
      setVerifyingAction(false);
    }
  };

  const handleReloadVerification = async () => {
    setVerifyingAction(true);
    setFormError(null);
    try {
      await reloadEmailVerification();
    } finally {
      setVerifyingAction(false);
    }
  };

  if (accessState === 'loading') {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 rounded-full border-2 border-[#C49343] border-t-transparent animate-spin mx-auto" />
          <p className="text-xs uppercase tracking-[0.2em] text-[#50382D]">
            A validar sessão administrativa...
          </p>
        </div>
      </div>
    );
  }

  if (accessState === 'email_unverified' && user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white border border-[#EBD5C1] rounded-2xl p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-full bg-[#FAF5EF] border border-[#C49343] text-[#C49343] flex items-center justify-center mx-auto">
            <MailCheck className="w-5 h-5" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-semibold text-[#11100F]">
              Verificação de Email Obrigatória
            </h1>
            <p className="text-sm text-[#50382D] leading-relaxed">
              A conta <strong>{user.email}</strong> iniciou sessão, mas o endereço de email ainda
              não foi confirmado. Abra a ligação enviada para a sua caixa de entrada e clique em
              confirmar antes de aceder ao painel.
            </p>
          </div>

          {formError && (
            <div className="p-3 rounded-xl bg-[#FAF5EF] border border-[#991B1B]/30 text-xs text-[#991B1B]">
              {formError}
            </div>
          )}

          <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              disabled={verifyingAction}
              onClick={() => void handleResendVerification()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#C49343] text-white text-xs font-semibold hover:bg-[#50382D] disabled:opacity-60"
            >
              <Mail className="w-4 h-4" />
              <span>Reenviar Email de Verificação</span>
            </button>
            <button
              type="button"
              disabled={verifyingAction}
              onClick={() => void handleReloadVerification()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D] disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4 text-[#E5BD70]" />
              <span>Já Verifiquei o Email</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2 border-t border-[#EBD5C1]/60">
            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#EBD5C1] text-xs font-medium text-[#11100F] hover:bg-[#FAF5EF]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Voltar à Loja Pública</span>
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#EBD5C1] text-xs font-medium text-[#50382D] hover:bg-[#FAF5EF]"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Terminar Sessão</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (accessState === 'forbidden' && user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white border border-[#EBD5C1] rounded-2xl p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-full bg-[#FAF5EF] border border-[#991B1B]/25 text-[#991B1B] flex items-center justify-center mx-auto">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-semibold text-[#11100F]">
              Acesso Administrativo Não Autorizado
            </h1>
            <p className="text-sm text-[#50382D] leading-relaxed">
              A conta autenticada (<strong>{user.email}</strong>) não possui permissão
              administrativa ativa no servidor e nas regras de segurança da VASS-ACESSÓRIOS.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#EBD5C1] text-xs font-semibold text-[#11100F] hover:bg-[#FAF5EF]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar à Loja Pública</span>
            </button>
            <button
              type="button"
              onClick={() => void refreshSessionToken()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#C49343] text-xs font-semibold text-[#11100F] hover:bg-[#FAF5EF]"
            >
              <RefreshCw className="w-4 h-4 text-[#C49343]" />
              <span>Revalidar Sessão</span>
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#11100F] text-white text-xs font-semibold hover:bg-[#50382D]"
            >
              <LogOut className="w-4 h-4" />
              <span>Trocar de Conta</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[82vh] max-w-5xl mx-auto px-4 py-10 flex items-center justify-center">
      <div className="w-full bg-white border border-[#EBD5C1] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Painel Editorial Esquerdo */}
        <div className="lg:col-span-5 bg-[#11100F] text-white p-8 flex flex-col justify-between gap-8">
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <BrandLogoSvg variant="emblem" className="h-9 w-auto" />
              <button
                type="button"
                onClick={onBackToStore}
                className="inline-flex items-center gap-1.5 text-xs text-[#EBD5C1] hover:text-[#E5BD70]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Loja</span>
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] uppercase tracking-[0.22em] text-[#E5BD70] font-semibold">
                Gestão Privada · Caála
              </p>
              <h1 className="font-display text-3xl font-semibold leading-tight">
                {BRAND_INFO.name}
              </h1>
              <p className="font-editorial italic text-lg text-[#EBD5C1]">
                {BRAND_INFO.slogan}
              </p>
            </div>
          </div>

          <div className="rounded-xl overflow-hidden border border-white/10 aspect-4/3 bg-black/40">
            <SafeImage
              src={VISUAL_ASSETS.adminBanner}
              alt="Gestão boutique VASS-ACESSÓRIOS"
              className="w-full h-full object-cover"
            />
          </div>

          <p className="text-xs text-[#EBD5C1]/80 leading-relaxed">
            Acesso restrito a administradores verificados por Email e Palavra-passe com
            confirmação de privilégios no servidor e nas regras do Firebase.
          </p>
        </div>

        {/* Formulário de Autenticação */}
        <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center space-y-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#C49343]">
              {authMode === 'register' ? (
                <UserPlus className="w-3.5 h-3.5" />
              ) : (
                <Lock className="w-3.5 h-3.5" />
              )}
              <span>
                {authMode === 'reset'
                  ? 'Recuperar Palavra-passe'
                  : authMode === 'register'
                    ? 'Primeiro Acesso'
                    : 'Área Administrativa'}
              </span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#11100F]">
              {authMode === 'reset'
                ? 'Repor Palavra-passe'
                : authMode === 'register'
                  ? 'Criar Palavra-passe'
                  : 'Acesso Administrativo'}
            </h2>
            <p className="text-sm text-[#50382D]">
              {authMode === 'reset'
                ? 'Enviaremos uma ligação segura para o endereço de email administrativo autorizado.'
                : authMode === 'register'
                  ? 'Defina uma palavra-passe para o email administrativo autorizado e confirme a verificação de email.'
                  : 'Entre com o seu email autorizado com verificação confirmada e palavra-passe.'}
            </p>
          </div>

          {formError && (
            <div className="p-3.5 rounded-xl bg-[#FAF5EF] border border-[#991B1B]/30 text-xs text-[#991B1B]">
              {formError}
            </div>
          )}

          {resetSent && authMode === 'reset' && (
            <div className="p-3.5 rounded-xl bg-[#FAF5EF] border border-[#C49343] text-xs text-[#11100F]">
              Pedido de reposição enviado para <strong>{email}</strong>. Verifique também a
              pasta de spam caso necessário.
            </div>
          )}

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#50382D] mb-1">
                Email administrativo
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#50382D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="administrador@exemplo.com"
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm text-[#11100F]"
                />
              </div>
            </div>

            {authMode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-[#50382D]">
                    {authMode === 'register' ? 'Nova palavra-passe (mín. 8 caracteres)' : 'Palavra-passe'}
                  </label>
                  {authMode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-xs font-medium text-[#C49343] hover:underline"
                    >
                      Esqueci-me da palavra-passe
                    </button>
                  )}
                </div>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#50382D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={authMode === 'register' ? 8 : 6}
                    autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-10 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm text-[#11100F]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#50382D] hover:text-[#11100F]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {authMode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-[#50382D] mb-1">
                  Confirmar palavra-passe
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#50382D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#FAF5EF] border border-[#EBD5C1] text-sm text-[#11100F]"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || isSigningIn}
              className="w-full py-3 px-4 rounded-lg bg-[#11100F] text-white text-sm font-semibold hover:bg-[#50382D] transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              {authMode === 'register' ? (
                <UserPlus className="w-4 h-4 text-[#E5BD70]" />
              ) : (
                <LogIn className="w-4 h-4 text-[#E5BD70]" />
              )}
              <span>
                {submitting
                  ? 'A processar...'
                  : authMode === 'reset'
                    ? 'Enviar Email de Recuperação'
                    : authMode === 'register'
                      ? 'Criar Palavra-passe e Verificar Email'
                      : 'Entrar no Painel'}
              </span>
            </button>

            <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
              {authMode === 'login' ? (
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="w-full py-2 font-medium text-[#50382D] hover:text-[#11100F] text-center"
                >
                  Primeiro acesso?{' '}
                  <span className="text-[#C49343] font-semibold hover:underline">
                    Criar palavra-passe
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="w-full py-2 font-medium text-[#50382D] hover:text-[#11100F] text-center"
                >
                  Voltar ao início de sessão
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
