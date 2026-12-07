import { notFound } from "next/navigation";
import { OrderDetail } from "../../order-workflow";
export const metadata = { title: "Track protected order" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9][0-9]{0,77}$/.test(id) || BigInt(id) >= 2n ** 256n) notFound();
  return <OrderDetail orderId={id} />;
}
