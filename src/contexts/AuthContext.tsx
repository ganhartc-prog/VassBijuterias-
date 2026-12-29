import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  isAuthorizedAdminEmail,
  isAuthorizedAdminIdentity,
  isAuthorizedAdminUidForEmail,
} from '../config/admins';
import { auth, googleProvider, testFirestoreConnection } from '../config/firebase';
import {
  fetchUserProfile,
  saveUserProfile,
  verifyAdminSessionBackend,
  type BackendAdminSessionResult,
} from '../services/boutiqueService';
import type { UserProfile } from '../types';
import { useToast } from './ToastContext';

export type SessionPersistenceMode = 'local' | 'session';
export type BackendAuthStatus = BackendAdminSessionResult['code'] | 'idle';

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  backendAdminVerified: boolean;
  backendAuthStatus: BackendAuthStatus;
  adminRoleLabel: string | null;
  isSigningIn: boolean;
  firestoreConnected: boolean;
  persistenceMode: SessionPersistenceMode;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerAuthorizedAdminWithEmail: (email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  sendVerificationEmail: () => Promise<void>;
  reloadEmailVerification: () => Promise<boolean>;
  updateSessionPersistence: (mode: SessionPersistenceMode) => Promise<void>;
  refreshSessionToken: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [backendAdminVerified, setBackendAdminVerified] = useState(false);
  const [backendAuthStatus, setBackendAuthStatus] = useState<BackendAuthStatus>('idle');
  const [adminRoleLabel, setAdminRoleLabel] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [firestoreConnected, setFirestoreConnected] = useState(true);
  const [persistenceMode, setPersistenceMode] =
    useState<SessionPersistenceMode>('local');
  const { pushToast } = useToast();

  useEffect(() => {
    void testFirestoreConnection().then((res) => {
      setFirestoreConnected(res.connected);
    });
  }, []);

  const loadProfileAndRole = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setProfile(null);
      setBackendAdminVerified(false);
      setBackendAuthStatus('unauthenticated');
      setAdminRoleLabel(null);
      return;
    }

    try {
      if (firebaseUser.emailVerified) {
        const existingProfile = await fetchUserProfile(firebaseUser.uid);
        if (existingProfile) {
          setProfile(existingProfile);
        } else {
          await saveUserProfile({
            uid: firebaseUser.uid,
            displayName: firebaseUser.displayName || 'Utilizador VASS',
            email: firebaseUser.email || '',
            phone: '',
            city: 'Caála, Huambo',
            address: '',
          });
          const created = await fetchUserProfile(firebaseUser.uid);
          setProfile(created);
        }
      } else {
        setProfile(null);
      }

      const backendCheck = await verifyAdminSessionBackend();
      setBackendAuthStatus(backendCheck.code);
      if (
        backendCheck.authorized &&
        isAuthorizedAdminIdentity({
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          emailVerified: firebaseUser.emailVerified,
        })
      ) {
        setBackendAdminVerified(true);
        setAdminRoleLabel(backendCheck.label ?? 'Administração');
      } else {
        setBackendAdminVerified(false);
        setAdminRoleLabel(null);
      }
    } catch (error) {
      console.error('Erro ao carregar perfil e sessão:', error);
      setBackendAdminVerified(false);
      setBackendAuthStatus('forbidden_admin');
      setAdminRoleLabel(null);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      void loadProfileAndRole(nextUser);
    });
    return unsubscribe;
  }, [loadProfileAndRole]);

  const isAdmin = useMemo(() => {
    if (!authReady || !user) return false;
    return (
      isAuthorizedAdminIdentity({
        uid: user.uid,
        email: user.email,
        emailVerified: user.emailVerified,
      }) && backendAdminVerified
    );
  }, [authReady, user, backendAdminVerified]);

  const signInWithGoogle = useCallback(async () => {
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
      pushToast({
        type: 'success',
        title: 'Sessão iniciada',
        description: 'Bem-vinda à boutique VASS-ACESSÓRIOS.',
      });
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Não foi possível iniciar sessão.';
      pushToast({
        type: 'error',
        title: 'Falha na autenticação',
        description: msg,
      });
    } finally {
      setIsSigningIn(false);
    }
  }, [pushToast]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      setIsSigningIn(true);
      try {
        const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
        const uidAllowlisted = isAuthorizedAdminUidForEmail(
          credential.user.uid,
          credential.user.email,
        );
        if (!credential.user.emailVerified && !uidAllowlisted) {
          pushToast({
            type: 'info',
            title: 'Verificação de email necessária',
            description: 'Confirme o seu endereço de email antes de aceder ao painel administrativo.',
          });
          return;
        }
        if (!isAuthorizedAdminEmail(credential.user.email)) {
          pushToast({
            type: 'error',
            title: 'Conta sem permissão administrativa',
            description: 'Este email não possui autorização administrativa.',
          });
          return;
        }
        pushToast({
          type: 'success',
          title: 'Credenciais autenticadas',
          description: 'A validar autorização administrativa no servidor.',
        });
      } catch (error) {
        const rawMsg = error instanceof Error ? error.message : String(error);
        const friendly =
          rawMsg.includes('operation-not-allowed') || rawMsg.includes('PASSWORD_LOGIN_DISABLED')
            ? 'O método Email/Palavra-passe precisa de estar ativo na Consola Firebase Authentication.'
            : rawMsg.includes('too-many-requests')
              ? 'Demasiadas tentativas seguidas. Aguarde alguns minutos antes de tentar novamente.'
              : rawMsg.includes('invalid-credential') ||
                  rawMsg.includes('wrong-password') ||
                  rawMsg.includes('user-not-found')
                ? 'Email ou palavra-passe incorretos.'
                : 'Não foi possível autenticar com email e palavra-passe.';
        pushToast({
          type: 'error',
          title: 'Falha no login',
          description: friendly,
        });
        throw new Error(friendly);
      } finally {
        setIsSigningIn(false);
      }
    },
    [pushToast],
  );

  const registerAuthorizedAdminWithEmail = useCallback(
    async (email: string, password: string) => {
      const cleanEmail = email.trim().toLowerCase();
      if (!isAuthorizedAdminEmail(cleanEmail)) {
        const deniedMsg =
          'Este endereço de email não está autorizado para criar acesso administrativo.';
        pushToast({
          type: 'error',
          title: 'Registo não autorizado',
          description: deniedMsg,
        });
        throw new Error(deniedMsg);
      }
      if (password.length < 8) {
        throw new Error('A palavra-passe deve ter pelo menos 8 caracteres.');
      }

      setIsSigningIn(true);
      try {
        const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        try {
          await sendEmailVerification(credential.user);
        } catch (verifyErr) {
          console.error('Erro ao enviar email de verificação inicial:', verifyErr);
        }
        pushToast({
          type: 'success',
          title: 'Palavra-passe criada',
          description: `Enviámos um email de verificação para ${cleanEmail}. Confirme antes de entrar no painel.`,
        });
      } catch (error) {
        const rawMsg = error instanceof Error ? error.message : String(error);
        const friendly = rawMsg.includes('email-already-in-use')
          ? 'Este email já tem uma conta criada. Utilize "Entrar no Painel" ou "Esqueci-me da palavra-passe".'
          : rawMsg.includes('operation-not-allowed') ||
              rawMsg.includes('PASSWORD_LOGIN_DISABLED')
            ? 'O método Email/Palavra-passe precisa de estar ativo na Consola Firebase Authentication.'
            : rawMsg.includes('weak-password')
              ? 'Escolha uma palavra-passe mais segura (mínimo 8 caracteres).'
              : 'Não foi possível criar a palavra-passe administrativa.';
        pushToast({
          type: 'error',
          title: 'Falha ao criar acesso',
          description: friendly,
        });
        throw new Error(friendly);
      } finally {
        setIsSigningIn(false);
      }
    },
    [pushToast],
  );

  const sendPasswordReset = useCallback(
    async (email: string) => {
      const cleanEmail = email.trim();
      if (!cleanEmail) {
        throw new Error('Indique o endereço de email administrativo.');
      }
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        pushToast({
          type: 'success',
          title: 'Email de recuperação enviado',
          description: `Caso a conta exista, verifique a caixa de entrada de ${cleanEmail}.`,
        });
      } catch (error) {
        const rawMsg = error instanceof Error ? error.message : String(error);
        const friendly =
          rawMsg.includes('operation-not-allowed') || rawMsg.includes('PASSWORD_LOGIN_DISABLED')
            ? 'O método Email/Palavra-passe precisa de estar ativo na Consola Firebase Authentication.'
            : rawMsg.includes('invalid-email')
              ? 'Indique um endereço de email válido.'
              : 'Não foi possível enviar o email de recuperação.';
        pushToast({
          type: 'error',
          title: 'Recuperação indisponível',
          description: friendly,
        });
        throw new Error(friendly);
      }
    },
    [pushToast],
  );

  const sendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) {
      throw new Error('Nenhuma sessão ativa encontrada.');
    }
    try {
      await sendEmailVerification(auth.currentUser);
      pushToast({
        type: 'success',
        title: 'Email de verificação enviado',
        description: `Verifique a caixa de entrada e o spam de ${auth.currentUser.email}.`,
      });
    } catch (error) {
      const msg =
        error instanceof Error && error.message.includes('too-many-requests')
          ? 'Email enviado recentemente. Aguarde alguns instantes antes de reenviar.'
          : 'Não foi possível enviar o email de verificação.';
      pushToast({ type: 'error', title: 'Falha ao enviar verificação', description: msg });
      throw new Error(msg);
    }
  }, [pushToast]);

  const reloadEmailVerification = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await reload(auth.currentUser);
    await auth.currentUser.getIdToken(true);
    setUser(auth.currentUser);
    await loadProfileAndRole(auth.currentUser);
    const verified = Boolean(auth.currentUser.emailVerified);
    pushToast({
      type: verified ? 'success' : 'info',
      title: verified ? 'Email verificado com sucesso' : 'Email ainda não verificado',
      description: verified
        ? 'Sessão atualizada e validada.'
        : 'Abra o link enviado pelo Firebase no seu email e tente novamente.',
    });
    return verified;
  }, [loadProfileAndRole, pushToast]);

  const updateSessionPersistence = useCallback(
    async (mode: SessionPersistenceMode) => {
      await setPersistence(
        auth,
        mode === 'local' ? browserLocalPersistence : browserSessionPersistence,
      );
      setPersistenceMode(mode);
      pushToast({
        type: 'info',
        title:
          mode === 'local'
            ? 'Sessão persistente ativada neste dispositivo'
            : 'Sessão limitada à aba atual do navegador',
      });
    },
    [pushToast],
  );

  const refreshSessionToken = useCallback(async () => {
    if (!auth.currentUser) return;
    await reload(auth.currentUser);
    await auth.currentUser.getIdToken(true);
    setUser(auth.currentUser);
    await loadProfileAndRole(auth.currentUser);
    pushToast({
      type: 'success',
      title: 'Sessão e permissões revalidadas no servidor',
    });
  }, [loadProfileAndRole, pushToast]);

  const signOut = useCallback(async () => {
    try {
      await firebaseSignOut(auth);
      setProfile(null);
      setBackendAdminVerified(false);
      setBackendAuthStatus('unauthenticated');
      setAdminRoleLabel(null);
      pushToast({
        type: 'info',
        title: 'Sessão terminada',
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro ao sair.';
      pushToast({ type: 'error', title: 'Erro ao terminar sessão', description: msg });
    }
  }, [pushToast]);

  const refreshProfile = useCallback(async () => {
    await loadProfileAndRole(auth.currentUser);
  }, [loadProfileAndRole]);

  return (
    <AuthContext.Provider
      value={{
        authReady,
        user,
        profile,
        isAdmin,
        backendAdminVerified,
        backendAuthStatus,
        adminRoleLabel,
        isSigningIn,
        firestoreConnected,
        persistenceMode,
        signInWithGoogle,
        signInWithEmail,
        registerAuthorizedAdminWithEmail,
        sendPasswordReset,
        sendVerificationEmail,
        reloadEmailVerification,
        updateSessionPersistence,
        refreshSessionToken,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser utilizado dentro de AuthProvider.');
  }
  return ctx;
}
