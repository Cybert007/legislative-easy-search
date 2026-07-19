import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="shell header-inner">
        <Link className="brand" href="/" aria-label="Congress, Clearly home">
          <span className="brand-mark" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span>
            <strong>Congress, Clearly</strong>
            <small>The public record, made visible.</small>
          </span>
        </Link>
        <nav aria-label="Primary navigation">
          <Link href="/?view=all">Browse bills</Link>
          <Link className="nav-utility" href="/representatives">
            Find your representatives
          </Link>
        </nav>
      </div>
    </header>
  );
}
