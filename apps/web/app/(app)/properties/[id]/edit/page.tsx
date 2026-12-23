import { Wizard } from "@/components/wizard/Wizard";
export const metadata = { title: "Edit property" };
export default async function EditProperty({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Wizard key={id} listingId={Number(id)} />;
}
