"use client";
import supabase from "@/lib/supabase/client";

export function useGoogleSignIn() {
  return async function signInWithGoogle() {
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        // The slash matters: Supabase's "https://host/**" redirect URLs don't
        // match a bare origin, and it would return to the Site URL instead.
        redirectTo: `${window.location.origin}/`,
        queryParams: {
          prompt: "select_account",
        },
      },
    });
  };
}
