import React from "react";
import { requirePageRole } from "@/lib/auth";
import { ProductsLookupClient } from "@/components/accounts/ProductsLookupClient";

export default async function AccountsProductsPage() {
  const user = await requirePageRole(["ACCOUNTANT", "ADMIN"]);
  return <ProductsLookupClient userRole={user.role} />;
}

