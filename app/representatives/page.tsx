import { AdSupportedLayout } from "@/components/ad-supported-layout";
import { RepresentativesTool } from "@/components/representatives-tool";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export default function RepresentativesPage() {
  return <><SiteHeader /><AdSupportedLayout><RepresentativesTool /></AdSupportedLayout><SiteFooter /></>;
}
