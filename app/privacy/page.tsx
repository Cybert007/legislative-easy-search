import type { Metadata } from "next";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Full Transparency handles search, representative lookup, advertising, and technical information.",
};

export default function PrivacyPage() {
  return (
    <>
      <SiteHeader />
      <main className="privacy-page">
        <div className="shell privacy-content">
          <p className="eyebrow">Privacy and data</p>
          <h1>Privacy Policy</h1>
          <p className="privacy-updated">Last updated July 19, 2026</p>

          <section className="privacy-section">
            <h2>About this site</h2>
            <p>
              Full Transparency helps people search federal legislation and understand official congressional voting records. The site does not require user accounts and does not create ratings or political profiles about its visitors.
            </p>
          </section>

          <section className="privacy-section">
            <h2>Information processed when you use the site</h2>
            <ul>
              <li><strong>Searches:</strong> The words or questions you submit are processed to retrieve relevant legislative records from official government data services.</li>
              <li><strong>Representative lookup:</strong> If you choose to enter an address, it is sent to the U.S. Census Bureau geocoder to identify the applicable congressional district. Full Transparency does not intentionally save the address or use it for advertising.</li>
              <li><strong>Technical information:</strong> Hosting, security, and service providers may process information normally transmitted by a browser, such as IP address, device and browser type, requested pages, and request times. This information may be used to operate, secure, and diagnose the site.</li>
            </ul>
          </section>

          <section className="privacy-section">
            <h2>Advertising and cookies</h2>
            <p>
              Full Transparency uses Google AdSense. Third-party vendors, including Google, use cookies to serve ads based on a visitor&apos;s prior visits to this site or other websites. Google&apos;s use of advertising cookies enables Google and its partners to serve personalized ads based on visits to this site and other sites on the internet.
            </p>
            <p>
              Visitors can manage or opt out of personalized Google advertising through <a href="https://adssettings.google.com/" target="_blank" rel="noreferrer">Google Ads Settings</a>. Additional industry opt-out choices are available at <a href="https://optout.aboutads.info/" target="_blank" rel="noreferrer">YourAdChoices</a>. Learn more about <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noreferrer">how Google uses information from sites and apps that use its services</a>.
            </p>
          </section>

          <section className="privacy-section">
            <h2>Consent and privacy choices</h2>
            <p>
              Where required, the site may display a consent or privacy-choice message before using certain advertising technologies. Visitors can use the choices provided in that message to manage personalized advertising and related cookie preferences.
            </p>
          </section>

          <section className="privacy-section">
            <h2>Government records and external links</h2>
            <p>
              Legislative results are assembled from services and records published by Congress.gov, GovInfo, the Clerk of the U.S. House of Representatives, the U.S. Senate, and the U.S. Census Bureau. Links to government records and other external websites are governed by those sites&apos; own privacy practices.
            </p>
          </section>

          <section className="privacy-section">
            <h2>Data retention</h2>
            <p>
              Full Transparency does not maintain user accounts or a database of visitor profiles. Technical logs may be retained temporarily by hosting or service providers for security, reliability, and troubleshooting. External services may retain information according to their own policies.
            </p>
          </section>

          <section className="privacy-section">
            <h2>Children&apos;s privacy</h2>
            <p>
              This site is intended for a general audience and is not directed to children under 13. Full Transparency does not knowingly collect personal information from children under 13.
            </p>
          </section>

          <section className="privacy-section">
            <h2>Changes to this policy</h2>
            <p>
              This policy may be updated when the site&apos;s features, service providers, or legal obligations change. The latest revision date will be shown at the top of this page.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
