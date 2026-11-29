import { BRAND_NAME, TAGLINE } from "@aelpg/constants";
import { brandAssets } from "@aelpg/assets";
import { BrandLogo } from "@aelpg/ui";
import Image from "next/image";
import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const authConfigured =
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const supabase = authConfigured ? await createSupabaseServerClient() : null;
  const { data: claimsData } = supabase ? await supabase.auth.getClaims() : { data: null };
  const signedIn = Boolean(claimsData?.claims);

  return <HomeContent signedIn={signedIn} />;
}

export function HomeContent({ signedIn }: { signedIn: boolean }) {
  return (
    <main className="page-shell" data-aelpg-theme="customer">
      <header className="site-header">
        <Link aria-label="AeLPG home" className="site-brand" href="/">
          <BrandLogo alt={BRAND_NAME} className="site-brand__logo" priority />
        </Link>
      </header>
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow">A safer way to order LPG</p>
          <h1 id="hero-title">{TAGLINE}</h1>
          <p className="intro">
            Find authorized LPG suppliers near you. AeLPG is laying the groundwork for a more
            convenient way to order and manage LPG in the Philippines.
          </p>
          <div className="hero-actions">
            {signedIn ? (
              <Link className="button button-primary" href="/account">
                Go to your account
              </Link>
            ) : (
              <>
                <Link className="button button-primary" href="/sign-up">
                  Create your account
                </Link>
                <Link className="button button-secondary" href="/sign-in">
                  Sign in
                </Link>
              </>
            )}
          </div>
          <p className="status-note">Customer ordering is not available yet.</p>
        </div>
        <div className="hero-visual">
          <Image
            alt={brandAssets.illustrations.homeHero.alt}
            height={brandAssets.illustrations.homeHero.height}
            priority
            sizes="(max-width: 48rem) 100vw, 48vw"
            src={brandAssets.illustrations.homeHero.src}
            width={brandAssets.illustrations.homeHero.width}
          />
        </div>
      </section>
      <footer className="page-footer">
        <Link aria-label="AeLPG home" className="footer-brand" href="/">
          <BrandLogo alt={BRAND_NAME} className="footer-brand__logo" />
        </Link>
        <span>Built for the Philippines</span>
        <span>English · Filipino</span>
      </footer>
    </main>
  );
}
