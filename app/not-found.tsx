import Link from "next/link";
import { SiteHeader } from "@/components/site-header";

export default function NotFound() {
  return <><SiteHeader /><main className="not-found"><span>404</span><h1>Record not found.</h1><p>This demonstration bill may have moved or never existed.</p><Link href="/">Return to search</Link></main></>;
}
