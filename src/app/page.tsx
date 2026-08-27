import { redirect } from "next/navigation";

/** The app root redirects to the "Hoy" view (requirement 7.1). */
export default function Home() {
  redirect("/hoy");
}
