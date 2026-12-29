import { redirect } from "next/navigation";

// Existing device-management bookmarks continue to work.
export default function LegacyTerminalsPage() {
  redirect("/staff/devices");
}
