import Link from "next/link";
import { DashboardLayout } from "@aelpg/ui";
import { AuthenticatedApiError, fetchAuthenticatedApi } from "@/lib/api";
import { createCatalogProduct } from "../actions";
import { NotificationCenter } from "../../notifications/notification-center";

export const dynamic = "force-dynamic";

type Product = {
  id: string;
  sku: string;
  brand: string;
  displayName: string;
  capacityKg: string | number;
  status: string;
};

function Navigation() {
  return (
    <ul className="dashboard-nav-list">
      <li>
        <Link href="/admin/suppliers">Supplier review</Link>
      </li>
      <li>
        <Link aria-current="page" href="/admin/catalog">
          Product catalog
        </Link>
      </li>
    </ul>
  );
}

export default async function AdminCatalogPage() {
  let products: Product[];
  try {
    products = await fetchAuthenticatedApi<Product[]>("/admin/catalog/products");
  } catch (error) {
    if (!(error instanceof AuthenticatedApiError) || error.statusCode !== 403) throw error;
    return (
      <DashboardLayout
        title="Product catalog"
        navigation={<Navigation />}
        actions={<NotificationCenter />}
        theme="admin"
      >
        <section className="operations-card" role="alert" aria-labelledby="catalog-access-heading">
          <h2 id="catalog-access-heading">Catalog access unavailable</h2>
          <p>Sign in with an active platform account, catalog permission, and verified MFA.</p>
        </section>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout
      title="Product catalog"
      navigation={<Navigation />}
      actions={<NotificationCenter />}
      theme="admin"
    >
      <div className="operations-page">
        <section className="operations-card" aria-labelledby="catalog-list-heading">
          <p className="eyebrow">Shared product master</p>
          <h2 id="catalog-list-heading">Active products</h2>
          <p className="operations-copy">
            This catalog does not store branch prices, inventory, or customer availability.
          </p>
          {products.length ? (
            <ul className="operations-list">
              {products.map((product) => (
                <li key={product.id} className="operations-list-item">
                  <div>
                    <h3>
                      {product.brand} {product.displayName}
                    </h3>
                    <p>
                      {product.sku} · {product.capacityKg} kg
                    </p>
                  </div>
                  <span>{product.status}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="operations-copy">No shared products are active yet.</p>
          )}
        </section>
        <section className="operations-card" aria-labelledby="create-product-heading">
          <p className="eyebrow">Platform catalog</p>
          <h2 id="create-product-heading">Add a product</h2>
          <form action={createCatalogProduct} className="operations-form operations-form-grid">
            <label>
              SKU
              <input name="sku" minLength={2} maxLength={80} required />
            </label>
            <label>
              Brand
              <input name="brand" minLength={2} maxLength={120} required />
            </label>
            <label>
              Product name
              <input name="displayName" minLength={2} maxLength={160} required />
            </label>
            <label>
              Package capacity (kg)
              <input name="capacityKg" type="number" min="0.01" max="1000" step="0.01" required />
            </label>
            <button className="button button-primary" type="submit">
              Create product
            </button>
          </form>
        </section>
      </div>
    </DashboardLayout>
  );
}
