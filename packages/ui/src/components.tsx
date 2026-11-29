import Image from "next/image";
import Link from "next/link";
import { useId, type ReactNode } from "react";
import {
  brandAssets,
  type ApplicationTheme,
  type AuthenticationIllustrationName,
  type EmptyStateName,
  type LpgIconName,
  type LogoVariant,
} from "@aelpg/assets";

export type BrandLogoProps = {
  variant?: LogoVariant;
  alt?: string;
  className?: string;
  priority?: boolean;
};

export function BrandLogo({
  variant = "primary",
  alt,
  className,
  priority = false,
}: BrandLogoProps) {
  const logo = brandAssets.logo[variant];
  return (
    <Image
      alt={alt ?? logo.alt}
      className={className}
      height={logo.height}
      priority={priority}
      src={logo.src}
      width={logo.width}
    />
  );
}

export type AelpgIconProps = {
  name: LpgIconName;
  size?: number;
  label?: string;
  className?: string;
};

export function AelpgIcon({ name, size = 24, label, className }: AelpgIconProps) {
  const icon = brandAssets.icons.lpg[name];
  return (
    <Image
      alt={label ?? ""}
      aria-hidden={label ? undefined : true}
      className={className}
      height={size}
      src={icon.src}
      width={size}
    />
  );
}

export type EmptyStateProps = {
  illustration: EmptyStateName;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
};

export function EmptyState({
  illustration,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  const image = brandAssets.illustrations.emptyStates[illustration];
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className={`aelpg-empty-state ${className ?? ""}`}>
      <Image alt={image.alt} height={image.height} src={image.src} width={image.width} />
      <div className="aelpg-empty-state__copy">
        <h2 id={titleId}>{title}</h2>
        {description && <p>{description}</p>}
        {action && <div className="aelpg-empty-state__action">{action}</div>}
      </div>
    </section>
  );
}

export type StatusIndicatorProps = {
  tone: "neutral" | "success" | "warning" | "danger" | "pending";
  children: ReactNode;
  className?: string;
};

export function StatusIndicator({ tone, children, className }: StatusIndicatorProps) {
  return (
    <span className={`aelpg-status aelpg-status--${tone} ${className ?? ""}`} role="status">
      <span aria-hidden="true" className="aelpg-status__dot" />
      {children}
    </span>
  );
}

export type LoadingStateProps = {
  label?: string;
  className?: string;
};

export function LoadingState({ label = "Loading", className }: LoadingStateProps) {
  return (
    <div
      aria-busy="true"
      aria-live="polite"
      className={`aelpg-loading ${className ?? ""}`}
      role="status"
    >
      <span aria-hidden="true" className="aelpg-loading__spinner" />
      <span>{label}</span>
    </div>
  );
}

export type ErrorStateProps = {
  title: string;
  description?: string;
  illustration?: EmptyStateName;
  action?: ReactNode;
  className?: string;
};

export function ErrorState({
  title,
  description,
  illustration,
  action,
  className,
}: ErrorStateProps) {
  const image = illustration ? brandAssets.illustrations.emptyStates[illustration] : undefined;
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={`aelpg-error-state ${className ?? ""}`}
      role="alert"
    >
      {image && <Image alt={image.alt} height={image.height} src={image.src} width={image.width} />}
      <div>
        <h1 id={titleId}>{title}</h1>
        {description && <p>{description}</p>}
        {action && <div className="aelpg-error-state__action">{action}</div>}
      </div>
    </section>
  );
}

export type DashboardLayoutProps = {
  title: string;
  navigation?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  theme?: ApplicationTheme;
};

export function DashboardLayout({
  title,
  navigation,
  actions,
  children,
  theme = "partner",
}: DashboardLayoutProps) {
  return (
    <div className="aelpg-dashboard" data-aelpg-theme={theme}>
      <aside className="aelpg-dashboard__sidebar">
        <Link aria-label="AeLPG home" className="aelpg-dashboard__brand" href="/">
          <BrandLogo />
        </Link>
        {navigation && <nav aria-label="Main navigation">{navigation}</nav>}
      </aside>
      <main className="aelpg-dashboard__main">
        <header className="aelpg-dashboard__header">
          <h1>{title}</h1>
          {actions && <div className="aelpg-dashboard__actions">{actions}</div>}
        </header>
        {children}
      </main>
    </div>
  );
}

export type ThemeProviderProps = {
  theme: ApplicationTheme;
  children: ReactNode;
  className?: string;
};

export function ThemeProvider({ theme, children, className }: ThemeProviderProps) {
  return (
    <div className={className} data-aelpg-theme={theme}>
      {children}
    </div>
  );
}

export type AuthPageFrameProps = {
  illustration: AuthenticationIllustrationName;
  children: ReactNode;
  priority?: boolean;
};

export function AuthPageFrame({ illustration, children, priority = false }: AuthPageFrameProps) {
  const image = brandAssets.illustrations.authentication[illustration];
  return (
    <div className="aelpg-auth-frame" data-aelpg-theme="customer">
      <aside className="aelpg-auth-frame__visual">
        <Link aria-label="AeLPG home" className="aelpg-auth-frame__brand" href="/">
          <BrandLogo />
        </Link>
        <Image
          alt={image.alt}
          className="aelpg-auth-frame__illustration"
          height={image.height}
          priority={priority}
          sizes="(max-width: 48rem) 100vw, 48vw"
          src={image.src}
          width={image.width}
        />
      </aside>
      <div className="aelpg-auth-frame__content">{children}</div>
    </div>
  );
}
