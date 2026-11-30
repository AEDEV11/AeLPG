export type AssetDescriptor = Readonly<{
  src: string;
  width: number;
  height: number;
  alt: string;
}>;

const asset = (src: string, width: number, height: number, alt: string): AssetDescriptor => ({
  src,
  width,
  height,
  alt,
});

export const brandAssets = {
  logo: {
    primary: asset(
      "/assets/branding/aelpg/logo-primary.svg",
      1101,
      316,
      "AeLPG navy and orange logo",
    ),
    horizontal: asset(
      "/assets/branding/aelpg/logo-horizontal.svg",
      1215,
      348,
      "AeLPG horizontal navy and orange logo",
    ),
    vertical: asset("/assets/branding/aelpg/logo-vertical.svg", 706, 492, "AeLPG stacked logo"),
    light: asset(
      "/assets/branding/aelpg/logo-white.svg",
      1101,
      316,
      "AeLPG white logo with orange flame for dark backgrounds",
    ),
    dark: asset(
      "/assets/branding/aelpg/logo-black.svg",
      1101,
      316,
      "AeLPG monochrome black logo for light backgrounds",
    ),
    symbol: asset(
      "/assets/branding/aelpg/brand-symbol.svg",
      958,
      828,
      "AeLPG A-shaped cylinder and flame symbol",
    ),
  },
  illustrations: {
    homeHero: asset(
      "/assets/images/hero/hero-homepage-scene.webp",
      1147,
      1152,
      "Illustration of an AeLPG mobile app, a location pin, and an LPG cylinder",
    ),
    authentication: {
      customerLogin: asset(
        "/assets/illustrations/authentication/customer-login.webp",
        683,
        680,
        "Customer sign-in screen with a security shield",
      ),
      customerRegister: asset(
        "/assets/illustrations/authentication/customer-register.webp",
        682,
        680,
        "Customer registration screen with a Philippine customer",
      ),
      supplierRegister: asset(
        "/assets/illustrations/authentication/supplier-register.webp",
        683,
        680,
        "Illustrative supplier reviewing an LPG cylinder",
      ),
      passwordRecovery: asset(
        "/assets/illustrations/authentication/password-recovery.webp",
        683,
        680,
        "Password recovery screen with a reset envelope",
      ),
      emailVerification: asset(
        "/assets/illustrations/authentication/email-verification.webp",
        682,
        680,
        "Email verification envelope with a check mark",
      ),
      adminLogin: asset(
        "/assets/illustrations/authentication/admin-login.webp",
        683,
        680,
        "Illustrative administration dashboard with a security shield",
      ),
    },
    emptyStates: {
      cart: asset(
        "/assets/illustrations/empty-states/empty-cart.webp",
        410,
        454,
        "Empty shopping cart",
      ),
      orders: asset(
        "/assets/illustrations/empty-states/empty-orders.webp",
        410,
        454,
        "Blank order checklist",
      ),
      suppliers: asset(
        "/assets/illustrations/empty-states/no-suppliers.webp",
        410,
        454,
        "Map pin on a folded map",
      ),
      searchResults: asset(
        "/assets/illustrations/empty-states/no-search-results.webp",
        410,
        454,
        "Magnifying glass representing search",
      ),
      notifications: asset(
        "/assets/illustrations/empty-states/no-notifications.webp",
        410,
        454,
        "Notification bell",
      ),
      offline: asset(
        "/assets/illustrations/empty-states/offline.webp",
        410,
        454,
        "Disconnected Wi-Fi indicator",
      ),
      accessDenied: asset(
        "/assets/illustrations/empty-states/access-denied.webp",
        410,
        454,
        "Locked padlock with a restricted-access symbol",
      ),
      notFound: asset(
        "/assets/illustrations/empty-states/not-found.webp",
        410,
        454,
        "Map pin marked 404",
      ),
      serverError: asset(
        "/assets/illustrations/empty-states/server-error.webp",
        410,
        454,
        "Server stack with an alert symbol",
      ),
      orderSuccess: asset(
        "/assets/illustrations/empty-states/order-success.webp",
        410,
        454,
        "Order confirmation check mark",
      ),
      deliveryCompleted: asset(
        "/assets/illustrations/empty-states/delivery-completed.webp",
        410,
        454,
        "Delivery truck with a completion check",
      ),
      paymentFailed: asset(
        "/assets/illustrations/empty-states/payment-failed.webp",
        410,
        454,
        "Payment card with a failure mark",
      ),
      maintenance: asset(
        "/assets/illustrations/empty-states/maintenance.webp",
        410,
        454,
        "Crossed tools representing maintenance",
      ),
      verificationPending: asset(
        "/assets/illustrations/empty-states/verification-pending.webp",
        410,
        454,
        "Document and clock representing pending verification",
      ),
    },
    suppliers: {
      storefront: asset(
        "/assets/illustrations/suppliers/supplier-storefront.webp",
        683,
        680,
        "Illustrative LPG supplier storefront; not a real AeLPG supplier",
      ),
      dashboard: asset(
        "/assets/illustrations/suppliers/supplier-dashboard.webp",
        682,
        680,
        "Illustrative supplier dashboard on a laptop",
      ),
    },
    delivery: {
      service: asset(
        "/assets/illustrations/delivery/delivery-service.webp",
        683,
        680,
        "Illustrative delivery worker beside an LPG vehicle; not a real AeLPG employee",
      ),
    },
    business: {
      householdCustomer: asset(
        "/assets/illustrations/business/household-customer.webp",
        683,
        680,
        "Illustrative household customer using a phone",
      ),
      commercialCustomer: asset(
        "/assets/illustrations/business/commercial-customer.webp",
        682,
        680,
        "Illustrative commercial customer using a tablet",
      ),
      analytics: asset(
        "/assets/illustrations/business/business-analytics.webp",
        683,
        680,
        "Illustrative business analytics dashboard",
      ),
      inventoryStock: asset(
        "/assets/illustrations/empty-states/inventory-stock.webp",
        410,
        454,
        "Shelves stocked with LPG cylinders",
      ),
    },
  },
  products: {
    genericCylinder: asset(
      "/assets/images/products/generic-lpg-cylinder.webp",
      1024,
      1024,
      "Generic gray LPG cylinder with valve on a light background",
    ),
  },
  icons: {
    application: {
      customer: asset(
        "/assets/icons/application/app-customer.png",
        512,
        512,
        "AeLPG Customer app icon",
      ),
      partner: asset(
        "/assets/icons/application/app-partner.png",
        512,
        512,
        "AeLPG Partner app icon",
      ),
      delivery: asset(
        "/assets/icons/application/app-delivery.png",
        512,
        512,
        "AeLPG Delivery app icon",
      ),
      admin: asset("/assets/icons/application/app-admin.png", 512, 512, "AeLPG Admin app icon"),
      business: asset(
        "/assets/icons/application/app-business.png",
        512,
        512,
        "AeLPG Business app icon",
      ),
      insights: asset(
        "/assets/icons/application/app-insights.png",
        512,
        512,
        "AeLPG Insights app icon",
      ),
    },
    lpg: {
      cylinder: asset(
        "/assets/icons/lpg/lpg-cylinder.png",
        512,
        512,
        "LPG cylinder with a flame mark",
      ),
      filledCylinder: asset(
        "/assets/icons/lpg/lpg-filled-cylinder.png",
        512,
        512,
        "Filled LPG cylinder",
      ),
      emptyCylinder: asset(
        "/assets/icons/lpg/lpg-empty-cylinder.png",
        512,
        512,
        "Empty LPG cylinder",
      ),
      cylinderExchange: asset(
        "/assets/icons/lpg/lpg-cylinder-exchange.png",
        512,
        512,
        "Cylinder exchange",
      ),
      cylinderDeposit: asset(
        "/assets/icons/lpg/lpg-cylinder-deposit.png",
        512,
        512,
        "Cylinder deposit payment",
      ),
      household: asset("/assets/icons/lpg/lpg-household.png", 512, 512, "Household LPG use"),
      commercial: asset("/assets/icons/lpg/lpg-commercial.png", 512, 512, "Commercial LPG use"),
      regulator: asset("/assets/icons/lpg/lpg-regulator.png", 512, 512, "LPG regulator and gauge"),
      hose: asset("/assets/icons/lpg/lpg-hose.png", 512, 512, "LPG hose and connectors"),
      storefront: asset(
        "/assets/icons/lpg/lpg-storefront.png",
        512,
        512,
        "LPG supplier storefront",
      ),
      verifiedSupplier: asset(
        "/assets/icons/lpg/lpg-verified-supplier.png",
        512,
        512,
        "Verified supplier shield",
      ),
      deliveryVehicle: asset(
        "/assets/icons/lpg/lpg-delivery-vehicle.png",
        512,
        512,
        "LPG delivery vehicle",
      ),
      warehouse: asset("/assets/icons/lpg/lpg-warehouse.png", 512, 512, "LPG warehouse"),
      safetyInspection: asset(
        "/assets/icons/lpg/lpg-safety-inspection.png",
        512,
        512,
        "Safety inspection checklist",
      ),
      cylinderReturn: asset(
        "/assets/icons/lpg/lpg-cylinder-return.png",
        512,
        512,
        "Cylinder return",
      ),
      scheduledDelivery: asset(
        "/assets/icons/lpg/lpg-scheduled-delivery.png",
        512,
        512,
        "Scheduled LPG delivery",
      ),
    },
  },
  marketing: {
    openGraph: asset(
      "/assets/images/hero/hero-homepage.webp",
      2048,
      1152,
      "AeLPG delivery marketplace illustration with location discovery, mobile app, and LPG cylinder",
    ),
    facebookCover: asset(
      "/assets/marketing/facebook/facebook-cover.webp",
      2880,
      960,
      "Generated AeLPG Facebook cover",
    ),
    supplierRecruitment: asset(
      "/assets/marketing/recruitment/supplier-recruitment.webp",
      832,
      1040,
      "Generated supplier recruitment artwork; not a certification or endorsement",
    ),
    customerLaunch: asset(
      "/assets/marketing/launch/customer-launch.webp",
      832,
      1040,
      "Generated customer launch artwork; ordering is not currently available",
    ),
  },
  pwa: {
    favicon: "/assets/branding/aelpg/favicon.svg",
    faviconIco: "/assets/pwa/favicon.ico",
    favicon16: "/assets/pwa/favicon-16x16.png",
    favicon32: "/assets/pwa/favicon-32x32.png",
    favicon48: "/assets/pwa/favicon-48x48.png",
    appleTouchIcon: "/assets/pwa/apple-touch-icon.png",
    icon192: "/assets/pwa/icon-192x192.png",
    icon512: "/assets/pwa/icon-512x512.png",
    iconMaskable512: "/assets/pwa/icon-maskable-512x512.png",
    appIcon1024: "/assets/mobile/icons/app-icon-1024x1024.png",
    androidAdaptiveForeground: "/assets/pwa/android-adaptive-foreground.png",
    androidAdaptiveBackground: "/assets/pwa/android-adaptive-background.png",
    notificationIcon: "/assets/pwa/notification-icon.png",
  },
} as const;

export type LogoVariant = keyof typeof brandAssets.logo;
export type LpgIconName = keyof typeof brandAssets.icons.lpg;
export type EmptyStateName = keyof typeof brandAssets.illustrations.emptyStates;
export type ApplicationIconName = keyof typeof brandAssets.icons.application;
export type AuthenticationIllustrationName = keyof typeof brandAssets.illustrations.authentication;
export type ApplicationTheme =
  "customer" | "partner" | "delivery" | "admin" | "business" | "insights";

export const EMPTY_STATE_NAMES = Object.keys(
  brandAssets.illustrations.emptyStates,
) as EmptyStateName[];
