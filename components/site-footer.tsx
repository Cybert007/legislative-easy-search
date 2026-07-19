export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="shell footer-inner">
        <p>Official voting records, presented without commentary or ratings.</p>
        <div>
          <a href="/privacy">Privacy</a>
          <a href="https://www.congress.gov/" target="_blank" rel="noreferrer">Congress.gov</a>
          <a href="https://clerk.house.gov/Votes" target="_blank" rel="noreferrer">House Clerk</a>
          <a href="https://www.senate.gov/legislative/votes_new.htm" target="_blank" rel="noreferrer">U.S. Senate</a>
        </div>
      </div>
    </footer>
  );
}
