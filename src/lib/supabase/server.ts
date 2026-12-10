import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";

function logCookieError(action: "set" | "remove", err: unknown) {
  console.error(`Failed to ${action} auth cookie:`, err);
}

export async function createClient() {
  const cookieStore = await cookies();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error("Missing Supabase environment variables");
  }

  return createServerClient(url, key, {
    cookies: {
      get(name: string) {
        return cookieStore.get(name)?.value;
      },
      set(name: string, value: string, options: CookieOptions) {
        try {
          cookieStore.set({ name, value, ...options });
        } catch (err) {
          logCookieError("set", err);
        }
      },
      remove(name: string, options: CookieOptions) {
        try {
          cookieStore.set({ name, value: "", ...options });
        } catch (err) {
          logCookieError("remove", err);
        }
      },
    },
  });
}
