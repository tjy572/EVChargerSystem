import { ManagementDashboard } from '@/components/management-dashboard';

export default function SuperAdminDashboard() {
  return (
    <ManagementDashboard
      role="super_admin"
      description="A snapshot of the charging network across all operators."
    />
  );
}
