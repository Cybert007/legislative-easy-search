import { notFound } from "next/navigation";
import { BillDetail } from "@/components/bill-detail";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getBillById } from "@/lib/data-access";

export default async function BillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bill = getBillById(id);
  if (!bill) notFound();
  return <><SiteHeader /><BillDetail bill={bill} /><SiteFooter /></>;
}
