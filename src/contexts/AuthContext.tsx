import React, { createContext, useContext, useEffect, useState } from 'react';
import { 
  User, 
  onAuthStateChanged, 
  signInWithRedirect,
  signInWithPopup,
  getRedirectResult,
  GoogleAuthProvider, 
  signOut 
} from 'firebase/auth';
import { auth, db } from '../lib/firebase';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  role: string | null;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<string | null>(null);

  useEffect(() => {
    // Safety timeout to prevent infinite loading screen if Firebase hangs
    console.log("[Auth] Initializing observer...");
    const safetyTimeout = setTimeout(() => {
      setLoading((prev) => {
        if (prev) {
          console.warn("[Auth] Initialization safety timeout reached (8s). Forcing loading to false.");
          return false;
        }
        return prev;
      });
    }, 8000);

    // Handle redirect result after Google sign-in redirect
    getRedirectResult(auth).then((result) => {
      if (result) {
        console.log("[Auth] Redirect result received:", result.user.email);
      }
    }).catch((error) => {
      console.error("[Auth] Redirect result error:", error);
    });

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      console.log("[Auth] State changed:", user ? `Logged in as ${user.email}` : "Logged out");
      try {
        setUser(user);
        if (user) {
          // Fetch or create user profile in Firestore
          const userDocRef = doc(db, 'users', user.uid);
          
          console.log("[Auth] Fetching user profile from Firestore...");
          // Use a race to ensure we don't hang on getDoc
          const userDocPromise = getDoc(userDocRef);
          const timeoutPromise = new Promise((_, reject) => 
            setTimeout(() => reject(new Error("Firestore timeout")), 5000)
          );

          const userDoc: any = await Promise.race([userDocPromise, timeoutPromise]);
          console.log("[Auth] Profile fetch complete. Exists:", userDoc.exists());
          
          if (!userDoc.exists()) {
            console.log("[Auth] User profile not found, checking authorization...");
            // ... (existing logic)
            let assignedRole = null;
            
            if (user.email?.toLowerCase() === 'adalberto.pw@gmail.com') {
              assignedRole = 'SUPER_ADMIN';
            } else {
              const preAuthRef = doc(db, 'pre_authorized_users', user.email?.toLowerCase() || '');
              const preAuthDoc = await getDoc(preAuthRef);
              
              if (preAuthDoc.exists()) {
                assignedRole = preAuthDoc.data().role;
              }
            }
  
            if (assignedRole) {
              console.log("[Auth] Authorization found, creating profile. Role:", assignedRole);
              await setDoc(userDocRef, {
                uid: user.uid,
                email: user.email || '',
                displayName: user.displayName || 'Usuario',
                photoURL: user.photoURL || '',
                role: assignedRole,
                createdAt: serverTimestamp()
              });
              setRole(assignedRole);
            } else {
              console.warn("[Auth] User NOT authorized. Signing out.");
              await signOut(auth);
              setUser(null);
              setRole(null);
              alert("Acceso denegado. Este correo no está autorizado en la plataforma.");
            }
          } else {
            const userData = userDoc.data();
            console.log("[Auth] Found existing role:", userData.role);
            if (user.email?.toLowerCase() === 'adalberto.pw@gmail.com' && userData.role !== 'SUPER_ADMIN') {
              console.log("[Auth] Elevating user to SUPER_ADMIN...");
              await setDoc(userDocRef, { role: 'SUPER_ADMIN' }, { merge: true });
              setRole('SUPER_ADMIN');
            } else {
              setRole(userData.role);
            }
          }
        } else {
          setRole(null);
        }
      } catch (error) {
        console.error("[Auth] Observer processing error:", error);
      } finally {
        console.log("[Auth] Initialization sequence finished.");
        clearTimeout(safetyTimeout);
        setLoading(false);
      }
    });

    return () => {
      unsubscribe();
      clearTimeout(safetyTimeout);
    };
  }, []);

  const loginWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithRedirect(auth, provider);
    } catch (error: any) {
      console.error("Login failed:", error);
      // Fallback to popup if redirect fails (e.g. in desktop browsers)
      if (error?.code !== 'auth/redirect-cancelled-by-user') {
        try {
          await signInWithPopup(auth, provider);
        } catch (popupError) {
          console.error("Popup login also failed:", popupError);
        }
      }
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Logout failed", error);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, role, loginWithGoogle, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
