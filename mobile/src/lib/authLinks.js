import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import supabase from "./supabase";

// Where Supabase sends the browser back to after Google sign-in or an
// email confirmation link: ritmopass://auth-callback in a build,
// exp://…/--/auth-callback in Expo Go. Both must be in Supabase's
// Authentication → URL Configuration → Redirect URLs.
export const authRedirectUrl = () => Linking.createURL("auth-callback");

// Tokens come back in the URL fragment (implicit flow) or query string.
const paramsFrom = (url) => {
  const [beforeHash, fragment = ""] = url.split("#");
  const query = beforeHash.split("?")[1] ?? "";
  return {
    ...Object.fromEntries(new URLSearchParams(query)),
    ...Object.fromEntries(new URLSearchParams(fragment)),
  };
};

export const isAuthUrl = (url) =>
  Boolean(url) && /[#?&](access_token|error_description)=/.test(url);

// Turns a redirect URL into a signed-in session. Returns false when the
// URL carries no tokens.
export async function createSessionFromUrl(url) {
  const params = paramsFrom(url);
  if (params.error_description) throw new Error(params.error_description);
  if (!params.access_token) return false;
  const { error } = await supabase.auth.setSession({
    access_token: params.access_token,
    refresh_token: params.refresh_token,
  });
  if (error) throw error;
  return true;
}

export async function signInWithGoogle() {
  const redirectTo = authRedirectUrl();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      queryParams: { prompt: "select_account" },
    },
  });
  if (error) throw error;

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== "success") return false;
  return createSessionFromUrl(result.url);
}
