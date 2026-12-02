import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import {
  createUserProfile,
  getUserProfileByUid,
  updateMyProfile,
  type FacegramUser,
} from '../lib/firestoreFacegram';

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  user: FacegramUser | null;
  authReady: boolean;
  needsProfileSetup: boolean;
  isAuthenticated: boolean;
  signInWithGoogle: () => Promise<void>;
  completeProfileSetup: (payload: {
    full_name: string;
    username: string;
    bio: string;
    is_private: boolean;
  }) => Promise<void>;
  updateProfile: (payload: {
    full_name: string;
    bio: string;
    is_private: boolean;
  }) => Promise<void>;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<FacegramUser | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const loadUserProfile = useCallback(async (fbUser: FirebaseUser | null) => {
    if (!fbUser) {
      setUser(null);
      return;
    }
    const profile = await getUserProfileByUid(fbUser.uid);
    setUser(profile);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      try {
        await loadUserProfile(fbUser);
      } catch (err) {
        console.error('Failed loading user profile:', err);
        setUser(null);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsubscribe();
  }, [loadUserProfile]);

  const signInWithGoogle = useCallback(async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    setFirebaseUser(cred.user);
    await loadUserProfile(cred.user);
  }, [loadUserProfile]);

  const completeProfileSetup = useCallback(
    async (payload: {
      full_name: string;
      username: string;
      bio: string;
      is_private: boolean;
    }) => {
      const current = auth.currentUser;
      if (!current) {
        throw new Error('Silakan login dengan Google terlebih dahulu.');
      }
      const created = await createUserProfile({
        uid: current.uid,
        email: current.email || '',
        full_name: payload.full_name,
        username: payload.username,
        bio: payload.bio,
        avatar_url: current.photoURL || '',
        is_private: payload.is_private,
      });
      setUser(created);
    },
    []
  );

  const updateProfile = useCallback(
    async (payload: {
      full_name: string;
      bio: string;
      is_private: boolean;
    }) => {
      const current = auth.currentUser;
      if (!current || !user) {
        throw new Error('Sesi pengguna tidak ditemukan.');
      }
      const updated = await updateMyProfile({
        uid: current.uid,
        full_name: payload.full_name,
        bio: payload.bio,
        avatar_url: user.avatar_url || current.photoURL || '',
        is_private: payload.is_private,
      });
      setUser(updated);
    },
    [user]
  );

  const refreshProfile = useCallback(async () => {
    await loadUserProfile(auth.currentUser);
  }, [loadUserProfile]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setFirebaseUser(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        user,
        authReady,
        needsProfileSetup: Boolean(firebaseUser && !user),
        isAuthenticated: Boolean(firebaseUser && user),
        signInWithGoogle,
        completeProfileSetup,
        updateProfile,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
