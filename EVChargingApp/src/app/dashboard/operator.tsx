import { ManagementDashboard } from '@/components/management-dashboard';

export default function OperatorDashboard() {
  return (
    <ManagementDashboard
      role="operator"
      description="A snapshot of chargers and sessions at your locations."
    />
  );
}
