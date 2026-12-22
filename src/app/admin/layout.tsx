import GuardaSessao from "@/components/shared/GuardaSessao";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <GuardaSessao />
      {children}
    </>
  );
}
