import { AdSupportedLayout } from "@/components/ad-supported-layout";
import { SearchApp } from "@/components/search-app";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default function Home() {
  return <><SiteHeader /><AdSupportedLayout><SearchApp /></AdSupportedLayout><SiteFooter /></>;
}
