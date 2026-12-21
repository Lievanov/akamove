import { createContext, useCallback, useContext, useEffect, useState } from "react";
import supabase from "../lib/supabase";

const AuthContext = createContext(null);

// The signed-in user and the studios they're a student at.
//
// Every sign-in calls link_student_account() (migration 023), which
// labels the account a student (unless it's staff), links the student
// records studios created with this email, and returns them.
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  // null = not loaded yet; [] = signed in but no studio has them.
  const [studios, setStudios] = useState(null);
  // A message key (home.studiosError), translated where it's shown.
  const [studiosError, setStudiosError] = useState(null);

  const refreshStudios = useCallback(async () => {
    setStudiosError(null);
    const { data, error } = await supabase.rpc("link_student_account");
    if (error) {
      console.error("Error linking student account", error);
      setStudiosError("home.studiosError");
      setStudios((current) => current ?? []);
      return;
    }
    setStudios(data ?? []);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (!next) setStudios(null);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const userId = session?.user?.id;
  useEffect(() => {
    if (userId) refreshStudios();
  }, [userId, refreshStudios]);

  const signOut = useCallback(() => supabase.auth.signOut(), []);

  return (
    <AuthContext.Provider
      value={{ session, user: session?.user ?? null, loading, studios, studiosError, refreshStudios, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
