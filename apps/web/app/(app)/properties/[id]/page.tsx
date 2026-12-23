import { Suspense } from "react";
import { PropertyDetail } from "@/components/PropertyDetail";
export default async function PropertyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Suspense><PropertyDetail id={Number(id)} /></Suspense>;
}
