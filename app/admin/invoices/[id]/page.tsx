import { InvoicePage } from "@/components/store/invoice-pages";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <InvoicePage key={id} id={id} admin/>;
}
