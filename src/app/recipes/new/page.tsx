import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { FormulaEditor } from "@/components/FormulaEditor";

export const dynamic = "force-dynamic";

export default async function NewRecipePage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?next=/recipes/new");
  }

  return <FormulaEditor mode="create" userId={user.id} />;
}
