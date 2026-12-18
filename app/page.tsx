import { hasFamilySession } from "@/lib/auth";
import { Archive } from "@/components/archive";
import { Login } from "@/components/login";

export const dynamic = "force-dynamic";

export default async function Home() {
  const authenticated = await hasFamilySession();
  return authenticated ? <Archive /> : <Login />;
}
