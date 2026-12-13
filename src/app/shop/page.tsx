import { redirect } from "next/navigation";

interface ShopRedirectProps {
    searchParams: Promise<{ code?: string | string[] }>;
}

export default async function ShopRedirect({ searchParams }: ShopRedirectProps) {
    const { code } = await searchParams;
    const promoCode = Array.isArray(code) ? code[0] : code;
    redirect(promoCode ? `/?code=${encodeURIComponent(promoCode)}` : "/");
}
