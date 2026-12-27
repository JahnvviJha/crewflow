import {
  Building2,
  ClipboardList,
  LayoutDashboard,
  Settings,
  User,
  Users,
} from "lucide-react";
import { ROLES } from "../utils/constants";

export function getNavGroupsForRole(role) {
  const workspaceItems =
    role === ROLES.ADMIN
      ? [
          { label: "Overview", path: "/", icon: LayoutDashboard, end: true },
          { label: "Tasks", path: "/tasks", icon: ClipboardList },
          { label: "Employees", path: "/employees", icon: Users },
          { label: "Departments", path: "/departments", icon: Building2 },
        ]
      : [
          { label: "Overview", path: "/", icon: LayoutDashboard, end: true },
          { label: "My Tasks", path: "/my-tasks", icon: ClipboardList },
        ];

  const accountItems = [
    { label: "Profile", path: "/profile", icon: User },
    { label: "Settings", path: "/settings", icon: Settings },
  ];

  return [
    { heading: "Workspace", items: workspaceItems },
    { heading: "Account", items: accountItems },
  ];
}

export function getPageTitle(pathname, role) {
  const items = getNavGroupsForRole(role).flatMap((group) => group.items);
  const match = items.find((item) =>
    item.end ? pathname === item.path : pathname.startsWith(item.path)
  );
  if (match) return match.label;
  if (pathname.startsWith("/unauthorized")) return "Access Denied";
  return "CrewFlow";
}
