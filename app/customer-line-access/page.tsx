import { redirect } from "next/navigation";

// Preserve bookmarks to the previous LINE authorization menus.
export default function LegacyLineAccessRedirect() {
  redirect("/customers/line-accounts");
}
