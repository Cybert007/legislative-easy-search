import { notFound } from "next/navigation";
import { AdSupportedLayout } from "@/components/ad-supported-layout";
import { BillDetail } from "@/components/bill-detail";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getBillById } from "@/lib/data-access";
import { getLiveBillById, liveDataConfigured } from "@/lib/live-data";

export default async function BillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const isLiveId = /^\d+-(?:hr|s|hjres|sjres)-\d+$/i.test(id);
  let bill = getBillById(id);
  if (isLiveId && liveDataConfigured()) {
    try {
      bill = await getLiveBillById(id) ?? undefined;
    } catch (error) {
      console.error("Live bill record failed", error);
    }
  }
  if (!bill) notFound();
  return <><SiteHeader /><AdSupportedLayout><BillDetail bill={bill} isLive={isLiveId} /></AdSupportedLayout><SiteFooter /></>;
}
