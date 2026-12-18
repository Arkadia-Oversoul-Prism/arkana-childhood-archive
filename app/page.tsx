import { hasFamilySession } from "@/lib/auth";
import { FamilySpace } from "@/components/family-space";
import { Login } from "@/components/login";

export const dynamic = "force-dynamic";

export default async function Home() {
  const authenticated = await hasFamilySession();
  return authenticated ? <FamilySpace /> : <Login />;
}
