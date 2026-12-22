import { Dashboard } from "@/components/Dashboard";
import { AppStoreProvider } from "@/state/app-store";

export default function Home() {
  return (
    <AppStoreProvider>
      <Dashboard />
    </AppStoreProvider>
  );
}
