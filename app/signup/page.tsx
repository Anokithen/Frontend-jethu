import { AuthPage } from "@/components/store/auth-pages";
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; email?: string }> }) {
  const query = await searchParams;
  return <AuthPage mode="signup" nextPath={typeof query.next === "string" ? query.next : ""} initialEmail={typeof query.email === "string" ? query.email : ""}/>;
}
