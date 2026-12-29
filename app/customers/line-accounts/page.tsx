import LineAccountEditor from "@/components/LineAccountEditor";

export default async function CustomerLineAccountsPage({ searchParams }: {
  searchParams: Promise<{ account?: string | string[] }>;
}) {
  const { account } = await searchParams;
  const accountId = typeof account === "string" ? account : "";
  return <LineAccountEditor key={accountId} directory="customer" initialAccountId={accountId}/>;
}
