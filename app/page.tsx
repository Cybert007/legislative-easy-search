import { SearchApp } from "@/components/search-app";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getAllBills } from "@/lib/data-access";

export default function Home() {
  return <><SiteHeader /><SearchApp bills={getAllBills()} /><SiteFooter /></>;
}
