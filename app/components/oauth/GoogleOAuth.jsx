import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import supabase, { getUser } from "@/lib/supabase/client";
import { Button } from "@/app/components/ui/Button";
import GlobalNotes from "../notes/GlobalNotes";
function GoogleOAuth({ variant = "primary", size = "md" }) {
  const router = useRouter();
  const tc = useTranslations("common");
  const t = useTranslations("landing.nav");
  const pathname = usePathname();

  const [currentUser, setCurrentUser] = useState(null);

  async function handleSignInWithGoogle() {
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
  }

  useEffect(() => {
    getSession();
  }, []);

  useEffect(() => {
    // getCurrentPathAndSession();
  }, [pathname]);

  const getCurrentPathAndSession = async () => {
    if (pathname.includes("dashboard") && currentUser === null) {
      await handleSignInWithGoogle();
    }
  };

  const getSession = async () => {
    try {
      setCurrentUser(await getUser());
    } catch (error) {}
  };

  const logOut = async () => {
    await supabase.auth.signOut();
    setCurrentUser(null);
    router.push("/");
  };

  return (
    <>
      {(currentUser && (<>
        <GlobalNotes currentUser={currentUser} />
      <Button variant="ghost" size={size} onClick={() => logOut()}>{tc("logOut")}</Button>
      </>)
      ) || (
        <Button variant={variant} size={size} onClick={() => router.push("/login")}>
          {t("logIn")}
        </Button>
      )}
    </>
  );
}

export default GoogleOAuth;
