import type { Metadata } from "next";
import EditorialShell from "@/app/components/EditorialShell";
import FuelSupplyDashboard from "@/app/components/FuelSupplyDashboard";
export const metadata: Metadata = {title: "Combustibles en Bolivia", description: "Saldos en litros, estaciones cercanas e historial de abastecimiento de combustibles en Bolivia."};
export default function Page() { return <EditorialShell><div style={{background: "#07100e", color: "#edf5f1", minHeight: "75vh"}}><FuelSupplyDashboard /></div></EditorialShell>; }
