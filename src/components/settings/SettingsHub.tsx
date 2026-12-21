'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { SystemConfigPanel } from './SystemConfigPanel';
import { ShuttleConfigPanel } from './ShuttleConfigPanel';
import {
  Users,
  Clock,
  Mail,
  ShieldCheck,
  ShieldAlert,
  Shield,
  Sliders,
  Database,
  Plus,
  Search,
  Pencil,
  Key,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  X,
  FileCode,
  FileSpreadsheet,
  Download,
  RefreshCw,
  Eye,
  EyeOff,
  Copy,
  Check,
  Zap,
  Lock,
  Unlock,
  FileText,
  Combine,
  Truck,
  MapPin,
  BarChart3,
  Settings as SettingsIcon,
  CheckSquare,
  FileCheck2,
  Layers,
  Sparkles,
  Map as MapIcon,
  Filter,
} from 'lucide-react';
import {
  ALL_SYSTEM_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,
  SUPER_ADMIN_EXCLUSIVE_ACTIONS,
  getRoleDefaultPermissions,
  PermissionDefinition,
} from '@/lib/permission-utils';
import { TablePagination, usePagination } from '@/components/ui/TablePagination';
import { DualExcelExportButton, downloadExcelSheet } from '@/components/ui/DualExcelExportButton';
import { useToast } from '@/components/ui/ToastProvider';

const SIDEBAR_PAGE_OPTIONS = [
  { href: '/', label: 'Dashboard', group: 'Overview' },
  { href: '/requests', label: 'All Requests', group: 'Requests' },
  { href: '/requests/create', label: 'Create Request', group: 'Requests' },
  { href: '/allocations/fg', label: 'Single Allocation', group: 'Allocations' },
  { href: '/allocations/fg/combine', label: 'Combine Workbench', group: 'Allocations' },
  { href: '/trips', label: 'Delivery Trips', group: 'Trips & Reports' },
  { href: '/trips/full-details', label: 'Full Trip Details', group: 'Trips & Reports' },
  { href: '/analytics', label: 'Executive Analytics', group: 'Trips & Reports' },
  { href: '/reports', label: 'All Master Reports', group: 'Trips & Reports' },
  { href: '/reports/fixed', label: 'Fixed Fleet Costs', group: 'Trips & Reports' },
  { href: '/reports/km-based', label: 'KM-Based Fleet', group: 'Trips & Reports' },
  { href: '/reports/adhoc', label: 'Outside & Ad-Hoc Reports', group: 'Trips & Reports' },
  { href: '/shuttle', label: 'Shuttle Dashboard', group: 'Shuttle' },
  { href: '/shuttle/gate', label: 'Security Gate UI', group: 'Shuttle' },
  { href: '/shuttle/records', label: 'Shuttle Records & Audit', group: 'Shuttle' },
  { href: '/shuttle/analytics', label: 'Shuttle Analytics', group: 'Shuttle' },
  { href: '/fleet/vehicles', label: 'Vehicles', group: 'Fleet & Masters' },
  { href: '/fleet/adhoc', label: 'Outside / Ad-Hoc Fleet', group: 'Fleet & Masters' },
  { href: '/fleet/availability', label: 'Fleet Availability', group: 'Fleet & Masters' },
  { href: '/fleet/matrix', label: 'Running Matrix', group: 'Fleet & Masters' },
  { href: '/fleet/drivers', label: 'Drivers', group: 'Fleet & Masters' },
  { href: '/locations', label: 'Location Master', group: 'Fleet & Masters' },
  { href: '/routes', label: 'Route Master', group: 'Fleet & Masters' },
  { href: '/master-data', label: 'Master Data', group: 'Fleet & Masters' },
  { href: '/fuel-rates', label: 'Fuel Rate Index', group: 'Fleet & Masters' },
  { href: '/settings', label: 'Settings', group: 'System' },
];

interface SettingsHubProps {
  initialUsers: any[];
  initialLogs: any[];
  initialTemplates: any[];
  initialSettings: any[];
  roles: any[];
  plants: any[];
  shuttleLocations?: any[];
  shuttleSettings?: Record<string, string>;
  shuttleSlas?: any[];
  tableCounts?: {
    requests: number;
    trips: number;
    vehicles: number;
    drivers: number;
    users: number;
    shuttleLogs: number;
  };
  currentUser?: {
    id: number;
    roleCode: string;
    permissions: string[];
  };
}

export function SettingsHub({
  initialUsers = [],
  initialLogs = [],
  initialTemplates = [],
  initialSettings = [],
  roles = [],
  plants = [],
  shuttleLocations = [],
  shuttleSettings = {},
  shuttleSlas = [],
  tableCounts,
  currentUser,
}: SettingsHubProps) {
  const router = useRouter();
  const toast = useToast();
  const isCurrentSuperAdmin = currentUser?.roleCode?.toUpperCase() === 'SUPER_ADMIN';
  const [activeTab, setActiveTab] = useState<
    'users' | 'roles_templates' | 'system_rules' | 'shuttle_config' | 'activity_logs' | 'mail_template' | 'session_security' | 'display_limits' | 'trip_locks' | 'backup'
  >('users');

  // Phase 4: Sidebar Visibility & Default Landing Page inside Access Matrix
  const [accessAdminHiddenPages, setAccessAdminHiddenPages] = useState<string[]>([]);
  const [accessDefaultLandingPage, setAccessDefaultLandingPage] = useState<string>('/');
  const [copyFromUserId, setCopyFromUserId] = useState<string>('');

  // Phase 5: Roles & Default Templates Tab State
  const [roleTemplates, setRoleTemplates] = useState<any[]>([]);
  const [selectedRoleCode, setSelectedRoleCode] = useState<string>('');
  const [roleDraftPerms, setRoleDraftPerms] = useState<string[]>([]);
  const [newRoleCode, setNewRoleCode] = useState<string>('');
  const [newRoleName, setNewRoleName] = useState<string>('');
  const [savingRole, setSavingRole] = useState<boolean>(false);

  // Phase 5: System Rules Tab State
  const [sysRules, setSysRules] = useState({
    defaultMaxRows: 50,
    cbmBoxFactor: 0.021,
    varianceAlertKm: 10,
    requireVarianceReason: true,
    enforceLeadTimeRule: true,
  });
  const [savingSysRules, setSavingSysRules] = useState(false);

  // Phase 3: Activity Logs Date Range Filter (default: This Month in Asia/Colombo)
  const [logDateFrom, setLogDateFrom] = useState(() => {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(new Date());
    return `${today.slice(0, 7)}-01`;
  });
  const [logDateTo, setLogDateTo] = useState(() =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(new Date())
  );

  useEffect(() => {
    if (!isCurrentSuperAdmin) return;
    fetch('/api/settings/roles')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success && Array.isArray(d.roles)) {
          setRoleTemplates(d.roles);
          const firstEditable = d.roles.find((x: any) => x.code !== 'SUPER_ADMIN');
          if (firstEditable) {
            setSelectedRoleCode(firstEditable.code);
            setRoleDraftPerms(firstEditable.permissions || []);
          }
        }
      })
      .catch(() => {});

    fetch('/api/settings/system-rules')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success && d.rules) {
          setSysRules(d.rules);
        }
      })
      .catch(() => {});
  }, [isCurrentSuperAdmin]);

  // Trip Locks & Month-End Protection State
  const initialDayLimit = (() => {
    const found = initialSettings.find((s: any) => s.settingKey === 'reopen_day_limit')?.settingValue;
    return found !== undefined ? found : '3';
  })();
  const initialLockedMonths: string[] = (() => {
    const found = initialSettings.find((s: any) => s.settingKey === 'locked_trip_months')?.settingValue;
    try {
      const arr = found ? JSON.parse(found) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  })();
  const [reopenDayLimit, setReopenDayLimit] = useState<string>(initialDayLimit);
  const [lockedMonths, setLockedMonths] = useState<string[]>(initialLockedMonths);
  const [monthToLock, setMonthToLock] = useState<string>(() => {
    const d = new Date();
    const prev = new Date(d.getFullYear(), d.getMonth() - 1, 1);
    return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
  });
  const [tripLockSaving, setTripLockSaving] = useState(false);
  const [tripLockMsg, setTripLockMsg] = useState<string | null>(null);

  // Users State
  const [userList, setUserList] = useState(initialUsers);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('ALL');
  const [userStatusFilter, setUserStatusFilter] = useState<'ALL' | 'ACTIVE' | 'DISABLED'>('ALL');
  const [userModuleFilter, setUserModuleFilter] = useState<'ALL' | 'FG' | 'SHUTTLE'>('ALL');
  const [formShuttleLocationId, setFormShuttleLocationId] = useState<string>('');
  const [permSearch, setPermSearch] = useState('');
  const [isAddUserModal, setIsAddUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [passwordResetUser, setPasswordResetUser] = useState<any>(null);
  const [newPassword, setNewPassword] = useState('');
  const [userModalSubmitting, setUserModalSubmitting] = useState(false);
  const [userModalError, setUserModalError] = useState('');

  // Password Generator & Visibility State
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [passwordCopied, setPasswordCopied] = useState(false);
  const [formMustChangePassword, setFormMustChangePassword] = useState(true);
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetPasswordCopied, setResetPasswordCopied] = useState(false);

  // Access Control / Permission Matrix State
  const [accessModalUser, setAccessModalUser] = useState<any>(null);
  const [accessRoleId, setAccessRoleId] = useState<string>('');
  const [accessPermissions, setAccessPermissions] = useState<string[]>([]);
  const [accessSubmitting, setAccessSubmitting] = useState(false);
  const [accessSuccessMessage, setAccessSuccessMessage] = useState('');
  const [accessErrorMessage, setAccessErrorMessage] = useState('');
  const [selectedModuleFilter, setSelectedModuleFilter] = useState('ALL');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Form fields for Add/Edit User
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formRoleId, setFormRoleId] = useState('');
  const [formPlantIds, setFormPlantIds] = useState<number[]>([]);
  const [formActive, setFormActive] = useState(true);

  // Activity Logs State
  const [logFilterModule, setLogFilterModule] = useState('ALL');
  const [logSearch, setLogSearch] = useState('');

  // Mail Templates State
  const [templateList, setTemplateList] = useState(initialTemplates);
  const [selectedTemplateIndex, setSelectedTemplateIndex] = useState(0);
  const currentTemplate = templateList[selectedTemplateIndex] || templateList[0];
  const [tempSubject, setTempSubject] = useState(currentTemplate?.subject || '');
  const [tempBody, setTempBody] = useState(currentTemplate?.body || '');
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [templateSavedSuccess, setTemplateSavedSuccess] = useState(false);

  // Session Security & Limits State
  const [sessionTimeout, setSessionTimeout] = useState('30');
  const [maxLoginAttempts, setMaxLoginAttempts] = useState('5');
  const [pageSize, setPageSize] = useState('25');
  const [dateFormat, setDateFormat] = useState('YYYY-MM-DD');
  const [securitySaved, setSecuritySaved] = useState(false);
  const [limitsSaved, setLimitsSaved] = useState(false);
  const [cacheFlushed, setCacheFlushed] = useState(false);

  // Update editor when switching templates
  const selectTemplate = (idx: number) => {
    setSelectedTemplateIndex(idx);
    setTempSubject(templateList[idx]?.subject || '');
    setTempBody(templateList[idx]?.body || '');
    setTemplateSavedSuccess(false);
  };

  const insertToken = (token: string) => {
    setTempBody((prev: string) => prev + ` {${token}}`);
  };

  const handleSaveTemplate = async () => {
    if (!currentTemplate) return;
    setIsSavingTemplate(true);
    setTemplateSavedSuccess(false);

    try {
      const res = await fetch('/api/settings/mail-templates', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: currentTemplate.id,
          subject: tempSubject,
          body: tempBody,
        }),
      });

      if (!res.ok) throw new Error('Failed to update template');
      const data = await res.json();

      setTemplateList((prev) =>
        prev.map((t) => (t.id === currentTemplate.id ? { ...t, subject: tempSubject, body: tempBody } : t))
      );
      setTemplateSavedSuccess(true);
      toast.success('Email template updated successfully!');
      setTimeout(() => setTemplateSavedSuccess(false), 3000);
    } catch (err) {
      toast.error('Error updating template');
    } finally {
      setIsSavingTemplate(false);
    }
  };

  // Open Add Modal
  // Password Generator & Clipboard Helpers
  const generateSecurePassword = (target: 'add' | 'reset') => {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lower = 'abcdefghjkmnpqrstuvwxyz';
    const digits = '23456789';
    const special = '@#$&*!';
    const all = upper + lower + digits + special;

    const getSecureRandomInt = (max: number): number => {
      if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
        const buffer = new Uint32Array(1);
        window.crypto.getRandomValues(buffer);
        return buffer[0] % max;
      }
      return Math.floor(Math.random() * max);
    };

    const chars: string[] = [
      upper[getSecureRandomInt(upper.length)],
      lower[getSecureRandomInt(lower.length)],
      digits[getSecureRandomInt(digits.length)],
      special[getSecureRandomInt(special.length)],
    ];

    for (let i = 0; i < 6; i++) {
      chars.push(all[getSecureRandomInt(all.length)]);
    }

    // Cryptographically secure Fisher-Yates shuffle
    for (let i = chars.length - 1; i > 0; i--) {
      const j = getSecureRandomInt(i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }

    const pwd = chars.join('');
    if (target === 'add') {
      setFormPassword(pwd);
      setShowFormPassword(true);
    } else {
      setNewPassword(pwd);
      setShowResetPassword(true);
    }
  };

  const copyPasswordToClipboard = (pwd: string, target: 'add' | 'reset') => {
    if (!pwd) return;
    navigator.clipboard.writeText(pwd);
    if (target === 'add') {
      setPasswordCopied(true);
      setTimeout(() => setPasswordCopied(false), 2000);
    } else {
      setResetPasswordCopied(true);
      setTimeout(() => setResetPasswordCopied(false), 2000);
    }
  };

  // Open Add Modal
  const openAddUser = () => {
    setFormName('');
    setFormEmail('');
    setFormPassword('');
    setShowFormPassword(false);
    setPasswordCopied(false);
    setFormMustChangePassword(true);
    setFormRoleId(String(roles.find((r: any) => isCurrentSuperAdmin || !['SUPER_ADMIN', 'ADMIN'].includes(r.code?.toUpperCase()))?.id || roles[0]?.id || 1));
    setFormPlantIds([]);
    setFormShuttleLocationId('');
    setFormActive(true);
    setUserModalError('');
    setIsAddUserModal(true);
  };

  // Open Edit Modal
  const openEditUser = (u: any) => {
    setEditingUser(u);
    setFormName(u.name);
    setFormEmail(u.email);
    setFormPassword('');
    setShowFormPassword(false);
    setFormRoleId(String(u.roleId));
    setFormPlantIds(u.plants?.map((p: any) => p.plantId) || []);
    setFormShuttleLocationId(u.shuttleLocationId ? String(u.shuttleLocationId) : '');
    setFormActive(u.active === 1);
    setUserModalError('');
  };

  // Submit Add / Edit User
  const handleUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserModalSubmitting(true);
    setUserModalError('');

    try {
      if (editingUser) {
        // Edit
        const res = await fetch('/api/settings/users', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: editingUser.id,
            name: formName,
            email: formEmail,
            roleId: formRoleId,
            plantIds: formPlantIds,
            shuttleLocationId: formShuttleLocationId || null,
            active: formActive,
            password: formPassword || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Failed to update user');

        setUserList((prev) => prev.map((u) => (u.id === editingUser.id ? data.data : u)));
        setEditingUser(null);
      } else {
        // Add
        const res = await fetch('/api/settings/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: formName,
            email: formEmail,
            password: formPassword,
            roleId: formRoleId,
            plantIds: formPlantIds,
            shuttleLocationId: formShuttleLocationId || null,
            active: formActive,
            mustChangePassword: formMustChangePassword ? 1 : 0,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Failed to create user');

        setUserList((prev) => [data.data, ...prev]);
        setIsAddUserModal(false);
      }
      router.refresh();
    } catch (err: any) {
      setUserModalError(err.message || 'An error occurred');
    } finally {
      setUserModalSubmitting(false);
    }
  };

  // Submit Password Reset
  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordResetUser || !newPassword) return;
    setUserModalSubmitting(true);
    setUserModalError('');

    try {
      const res = await fetch('/api/settings/users', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: passwordResetUser.id,
          password: newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to reset password');

      setPasswordResetUser(null);
      setNewPassword('');
      toast.success('Password reset successfully!');
    } catch (err: any) {
      setUserModalError(err.message || 'An error occurred');
    } finally {
      setUserModalSubmitting(false);
    }
  };

  // Unlock Login Lockout / Reactivate Disabled User
  const [unlockingUserId, setUnlockingUserId] = useState<number | null>(null);
  const handleUnlockUser = async (u: any) => {
    setUnlockingUserId(u.id);
    try {
      const res = await fetch('/api/settings/users', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: u.id,
          unlockAccount: true,
          reactivate: u.active !== 1,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to unlock user');

      setUserList((prev) =>
        prev.map((item) =>
          item.id === u.id
            ? { ...item, active: 1, failedLoginCount: 0, isLockedOut: false }
            : item
        )
      );
      toast.success(data.message || `${u.name} unlocked successfully!`);
      router.refresh();
    } catch (err: any) {
      toast.error(err.message || 'Failed to unlock user');
    } finally {
      setUnlockingUserId(null);
    }
  };

  // Open Access Control Matrix Modal
  const openManageAccess = (u: any) => {
    setAccessModalUser(u);
    setAccessRoleId(String(u.roleId || roles[0]?.id || 1));
    const userRoleCode =
      u.role?.code || roles.find((r: any) => String(r.id) === String(u.roleId))?.code || 'ENTRY_USER';
    const hasCustom =
      u.sidebarHiddenItems === "CUSTOM" || (Array.isArray(u.permissions) && u.permissions.length > 0);
    const existingPerms = hasCustom
      ? (Array.isArray(u.permissions) ? u.permissions.map((p: any) => (typeof p === 'string' ? p : p.permissionKey)) : [])
      : getRoleDefaultPermissions(userRoleCode);
    setAccessPermissions(existingPerms);
    setAccessAdminHiddenPages([]);
    setAccessDefaultLandingPage('/');
    setCopyFromUserId('');
    setAccessSuccessMessage('');
    setAccessErrorMessage('');
    setSelectedModuleFilter('ALL');

    // Load per-user Sidebar Visibility & Default Landing Page
    fetch(`/api/settings/ui-preferences?userId=${u.id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success && d.preferences) {
          setAccessAdminHiddenPages(d.preferences.adminHiddenPages || []);
          setAccessDefaultLandingPage(d.preferences.defaultLandingPage || '/');
        }
      })
      .catch(() => {});
  };

  // 1-Click Copy Access From Another User
  const handleCopyAccessFromUser = (sourceUserId: string) => {
    setCopyFromUserId(sourceUserId);
    const src = userList.find((u) => String(u.id) === sourceUserId);
    if (!src) return;
    const perms = getUserEffectivePerms(src).filter((k) =>
      isCurrentSuperAdmin || !SUPER_ADMIN_EXCLUSIVE_ACTIONS.includes(k)
    );
    setAccessPermissions(perms);
    toast.info(`Copied ${perms.length} permissions from ${src.name}. Click Save to apply.`);
  };

  // Switch role inside matrix and apply that role's default preset
  const handleAccessRoleChange = (newRoleId: string) => {
    setAccessRoleId(newRoleId);
    const targetRole = roles.find((r: any) => String(r.id) === String(newRoleId));
    if (targetRole) {
      setAccessPermissions(getRoleDefaultPermissions(targetRole.code));
    }
  };

  // Reset to role's standard defaults & persist resetToDefault to backend
  const handleResetRoleDefaults = async () => {
    const targetRole = roles.find((r: any) => String(r.id) === String(accessRoleId));
    if (targetRole) {
      setAccessPermissions(getRoleDefaultPermissions(targetRole.code));
    }
    if (!accessModalUser) return;
    setAccessSubmitting(true);
    setAccessErrorMessage('');
    try {
      const res = await fetch('/api/settings/users', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: accessModalUser.id,
          roleId: accessRoleId,
          resetToDefault: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to revert to role defaults');
      setUserList((prev) => prev.map((u) => (u.id === accessModalUser.id ? data.data : u)));
      setAccessSuccessMessage('Reverted to Standard Role Defaults!');
      router.refresh();
    } catch (err: any) {
      setAccessErrorMessage(err.message || 'Failed to revert permissions');
    } finally {
      setAccessSubmitting(false);
    }
  };

  // Quick grant FG operational permissions (Requests, Allocations, Trips, Fleet, Locations, Analytics)
  const handleGrantAllOperations = () => {
    const opsPermissions = ALL_SYSTEM_PERMISSIONS.filter(
      (p) =>
        !p.isSuperAdminOnly &&
        p.module !== 'System' &&
        p.module !== 'Shuttle Operation' &&
        p.key !== 'access_shuttle_module' &&
        p.key !== 'view_cost_reports'
    ).map((p) => p.key);
    setAccessPermissions((prev) => Array.from(new Set([...prev, ...opsPermissions])));
  };

  // Quick grant Shuttle Security Gate preset
  const handleGrantShuttleGatePreset = () => {
    setAccessPermissions(['access_shuttle_module', 'shuttle_gate_capture']);
  };

  // Select all non-superadmin permissions
  const handleSelectAll = () => {
    const allKeys = ALL_SYSTEM_PERMISSIONS.filter((p) => !p.isSuperAdminOnly).map((p) => p.key);
    setAccessPermissions(allKeys);
  };

  // Clear all permissions
  const handleClearAll = () => {
    setAccessPermissions([]);
  };

  // Toggle individual permission checkbox
  const togglePermission = (key: string) => {
    if (accessPermissions.includes(key)) {
      setAccessPermissions(accessPermissions.filter((k) => k !== key));
    } else {
      setAccessPermissions([...accessPermissions, key]);
    }
  };

  // Submit Access Control Matrix updates
  const handleSaveAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessModalUser) return;
    setAccessSubmitting(true);
    setAccessSuccessMessage('');
    setAccessErrorMessage('');

    try {
      const res = await fetch('/api/settings/users', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: accessModalUser.id,
          roleId: accessRoleId,
          permissions: accessPermissions,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to update user access');

      setUserList((prev) => prev.map((u) => (u.id === accessModalUser.id ? data.data : u)));

      // Persist Admin Sidebar Hidden Pages & Default Landing Page
      await fetch('/api/settings/ui-preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: accessModalUser.id,
          adminHiddenPages: accessAdminHiddenPages,
          defaultLandingPage: accessDefaultLandingPage,
        }),
      });

      setAccessSuccessMessage('Access permissions & sidebar visibility updated!');
      toast.success(`Updated access for ${accessModalUser.name}`);
      setTimeout(() => {
        setAccessModalUser(null);
        setAccessSuccessMessage('');
      }, 1100);
      router.refresh();
    } catch (err: any) {
      setAccessErrorMessage(err.message || 'An error occurred while saving permissions');
    } finally {
      setAccessSubmitting(false);
    }
  };

  // Helper to resolve effective permissions for a user row
  const getUserEffectivePerms = (u: any): string[] => {
    const code = u.role?.code?.toUpperCase() || '';
    if (code === 'SUPER_ADMIN') return ALL_SYSTEM_PERMISSIONS.map((p) => p.key);
    if (u.sidebarHiddenItems === 'CUSTOM' || (u.permissions && u.permissions.length > 0)) {
      return (u.permissions || []).map((p: any) => p.permissionKey);
    }
    return getRoleDefaultPermissions(code);
  };

  // Filtered Users
  const filteredUsers = userList.filter((u) => {
    const q = userSearch.toLowerCase();
    const matchesSearch =
      !q ||
      u.name?.toLowerCase().includes(q) ||
      u.email?.toLowerCase().includes(q) ||
      u.userCode?.toLowerCase().includes(q) ||
      u.role?.name?.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    if (userRoleFilter !== 'ALL' && String(u.roleId) !== userRoleFilter) return false;
    if (userStatusFilter === 'ACTIVE' && u.active !== 1) return false;
    if (userStatusFilter === 'DISABLED' && u.active === 1) return false;
    if (userModuleFilter !== 'ALL') {
      const perms = getUserEffectivePerms(u);
      if (userModuleFilter === 'FG' && !perms.includes('access_fg_module')) return false;
      if (userModuleFilter === 'SHUTTLE' && !perms.includes('access_shuttle_module')) return false;
    }
    return true;
  });

  // Filtered Logs
  const filteredLogs = initialLogs.filter((log) => {
    if (logFilterModule !== 'ALL' && log.module?.toUpperCase() !== logFilterModule) {
      return false;
    }
    if (logDateFrom || logDateTo) {
      const logDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(new Date(log.createdAt));
      if (logDateFrom && logDay < logDateFrom) return false;
      if (logDateTo && logDay > logDateTo) return false;
    }
    if (logSearch) {
      const q = logSearch.toLowerCase();
      return (
        log.action?.toLowerCase().includes(q) ||
        log.user?.name?.toLowerCase().includes(q) ||
        log.details?.toLowerCase().includes(q) ||
        log.recordId?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const usersPagination = usePagination(filteredUsers, 25, 'settings_users');
  const logsPagination = usePagination(filteredLogs, 50, 'settings_logs');

  const handleSaveRoleTemplate = async () => {
    if (!selectedRoleCode) return;
    setSavingRole(true);
    try {
      const res = await fetch('/api/settings/roles', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: selectedRoleCode, permissions: roleDraftPerms }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to update role template');
      setRoleTemplates((prev) =>
        prev.map((r) => (r.code === selectedRoleCode ? { ...r, permissions: roleDraftPerms, isCustomOverride: true } : r))
      );
      toast.success(`Saved default template for role ${selectedRoleCode}`);
    } catch (err: any) {
      toast.error(err.message || 'Error saving role template');
    } finally {
      setSavingRole(false);
    }
  };

  const handleCreateCustomRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleCode.trim() || !newRoleName.trim()) return;
    setSavingRole(true);
    try {
      const res = await fetch('/api/settings/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: newRoleCode.trim(),
          name: newRoleName.trim(),
          permissions: ['access_fg_module', 'view_dashboard', 'view_requests'],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to create role');
      toast.success(`Custom role "${newRoleName}" created!`);
      setNewRoleCode('');
      setNewRoleName('');
      const refresh = await fetch('/api/settings/roles').then((r) => r.json());
      if (refresh?.success) setRoleTemplates(refresh.roles);
      router.refresh();
    } catch (err: any) {
      toast.error(err.message || 'Error creating role');
    } finally {
      setSavingRole(false);
    }
  };

  const handleSaveSystemRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSysRules(true);
    try {
      const res = await fetch('/api/settings/system-rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sysRules),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to save system rules');
      sessionStorage.setItem('vms_default_max_rows', String(data.rules.defaultMaxRows));
      toast.success('System rules saved! Default pagination & business rules updated.');
    } catch (err: any) {
      toast.error(err.message || 'Error saving system rules');
    } finally {
      setSavingSysRules(false);
    }
  };

  return (
    <div data-fullscreen-root="true" className="space-y-2 flex flex-col min-h-0 md:h-[calc(100vh-68px)] md:overflow-hidden">

      {/* Settings Tabs Navigation */}
      <div className="flex items-center flex-nowrap gap-1 bg-gray-100 p-1.5 rounded-2xl overflow-x-auto select-none no-scrollbar shrink-0">
        <button
          onClick={() => setActiveTab('users')}
          title="User Accounts"
          className={`px-3 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'users' ? 'bg-white shadow-xs text-indigo-700' : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span className="hidden 2xl:inline">User Accounts</span>
          <span className="hidden sm:inline 2xl:hidden">Users</span>
        </button>
        {isCurrentSuperAdmin && (
          <button
            onClick={() => setActiveTab('roles_templates')}
            title="Roles & Templates"
            className={`px-3 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'roles_templates' ? 'bg-white shadow-xs text-indigo-700' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Shield className="w-4 h-4 shrink-0" />
            <span className="hidden 2xl:inline">Roles &amp; Templates</span>
            <span className="hidden sm:inline 2xl:hidden">Roles</span>
          </button>
        )}
        {isCurrentSuperAdmin && (
          <button
            onClick={() => setActiveTab('system_rules')}
            title="System Config"
            className={`px-3 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'system_rules' ? 'bg-white shadow-xs text-indigo-700' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Sliders className="w-4 h-4 shrink-0" />
            <span className="hidden 2xl:inline">System Config</span>
            <span className="hidden sm:inline 2xl:hidden">Config</span>
          </button>
        )}
        {(isCurrentSuperAdmin || currentUser?.roleCode?.toUpperCase() === 'ADMIN') && (
          <button
            onClick={() => setActiveTab('shuttle_config')}
            title="Shuttle Config (Points & SLAs)"
            className={`px-3 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'shuttle_config' ? 'bg-white shadow-xs text-teal-700' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <MapPin className="w-4 h-4 shrink-0" />
            <span className="hidden 2xl:inline">Shuttle Config</span>
            <span className="hidden sm:inline 2xl:hidden">Shuttle</span>
          </button>
        )}
        <button
          onClick={() => setActiveTab('activity_logs')}
          title="System Activity Logs"
          className={`px-3 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'activity_logs' ? 'bg-white shadow-xs text-indigo-700' : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <Clock className="w-4 h-4 shrink-0" />
          <span className="hidden 2xl:inline">System Activity Logs</span>
          <span className="hidden sm:inline 2xl:hidden">Logs</span>
        </button>
        <button
          onClick={() => setActiveTab('mail_template')}
          title="Email Templates"
          className={`px-3 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'mail_template' ? 'bg-white shadow-xs text-indigo-700' : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <Mail className="w-4 h-4 shrink-0" />
          <span className="hidden 2xl:inline">Email Templates</span>
          <span className="hidden sm:inline 2xl:hidden">Emails</span>
        </button>
        <button
          onClick={() => setActiveTab('trip_locks')}
          title="Trip Locks & Month-End"
          className={`px-3 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
            activeTab === 'trip_locks' ? 'bg-white shadow-xs text-indigo-700' : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <Lock className="w-4 h-4 shrink-0" />
          <span className="hidden 2xl:inline">Trip Locks &amp; Month-End</span>
          <span className="hidden sm:inline 2xl:hidden">Locks</span>
        </button>
        {isCurrentSuperAdmin && (
          <button
            onClick={() => setActiveTab('backup')}
            title="Backup & Restore"
            className={`px-3 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'backup' ? 'bg-white shadow-xs text-indigo-700' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Database className="w-4 h-4 shrink-0" />
            <span className="hidden 2xl:inline">Backup &amp; Restore</span>
            <span className="hidden sm:inline 2xl:hidden">Backup</span>
          </button>
        )}
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: USER ACCOUNTS                                                      */}
      {/* ========================================================================= */}
      {activeTab === 'users' && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden flex-1 min-h-0 flex flex-col">
          {/* Users KPI Strip + Filters */}
          <div className="p-3 border-b border-gray-100 space-y-2 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold">
                  Total: {userList.length}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                  Active: {userList.filter((u) => u.active === 1).length}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold">
                  Custom Perms: {userList.filter((u) => u.sidebarHiddenItems === 'CUSTOM').length}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-teal-50 text-teal-700 border border-teal-200 font-bold">
                  Shuttle Access: {userList.filter((u) => getUserEffectivePerms(u).includes('access_shuttle_module')).length}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <DualExcelExportButton
                  onExportFiltered={() =>
                    downloadExcelSheet(
                      filteredUsers.map((u) => ({
                        'User Code': u.userCode,
                        Name: u.name,
                        Email: u.email,
                        Role: u.role?.name || '-',
                        Plants: u.plants?.map((p: any) => p.plant?.code).join(', ') || 'All / None',
                        Status: u.active === 1 ? 'Active' : 'Disabled',
                      })),
                      'Users',
                      `STR_Users_FILTERED_${new Date().toISOString().slice(0, 10)}.xlsx`
                    )
                  }
                  onExportFull={() =>
                    downloadExcelSheet(
                      userList.map((u) => ({
                        'User Code': u.userCode,
                        Name: u.name,
                        Email: u.email,
                        Role: u.role?.name || '-',
                        Plants: u.plants?.map((p: any) => p.plant?.code).join(', ') || 'All / None',
                        Status: u.active === 1 ? 'Active' : 'Disabled',
                      })),
                      'Users',
                      `STR_Users_FULL_${new Date().toISOString().slice(0, 10)}.xlsx`
                    )
                  }
                  filteredCount={filteredUsers.length}
                  fullCount={userList.length}
                  label="Excel"
                />
                <button
                  type="button"
                  onClick={openAddUser}
                  title="Add New User"
                  className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-xs cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span className="hidden xl:inline">Add New User</span>
                  <span className="hidden sm:inline xl:hidden">Add User</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-gray-400" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search user by name, email, or role..."
                  className="w-full text-xs border border-gray-200 rounded-xl pl-8 pr-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <select
                value={userRoleFilter}
                onChange={(e) => setUserRoleFilter(e.target.value)}
                className="px-3 py-2 text-xs font-semibold text-gray-700 bg-slate-50 border border-gray-200 rounded-xl focus:outline-none cursor-pointer"
              >
                <option value="ALL">All Roles</option>
                {roles.map((r) => (
                  <option key={r.id} value={String(r.id)}>
                    {r.name}
                  </option>
                ))}
              </select>
              <select
                value={userModuleFilter}
                onChange={(e) => setUserModuleFilter(e.target.value as any)}
                className="px-3 py-2 text-xs font-semibold text-gray-700 bg-slate-50 border border-gray-200 rounded-xl focus:outline-none cursor-pointer"
              >
                <option value="ALL">All Modules</option>
                <option value="FG">FG Delivery Access</option>
                <option value="SHUTTLE">Shuttle Module Access</option>
              </select>
              <select
                value={userStatusFilter}
                onChange={(e) => setUserStatusFilter(e.target.value as any)}
                className="px-3 py-2 text-xs font-semibold text-gray-700 bg-slate-50 border border-gray-200 rounded-xl focus:outline-none cursor-pointer"
              >
                <option value="ALL">All Status</option>
                <option value="ACTIVE">Active Only</option>
                <option value="DISABLED">Disabled Only</option>
              </select>
            </div>
          </div>

          <div data-table-scroll="true" className="overflow-auto flex-1 min-h-0 scrollbar-thin">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-slate-100 text-gray-700 font-bold uppercase text-[10px] tracking-wider border-b border-gray-200 sticky top-0 z-20 shadow-xs">
                <tr>
                  <th className="py-2.5 px-3">User Code</th>
                  <th className="py-2.5 px-3">Full Name</th>
                  <th className="py-2.5 px-3">Email Address</th>
                  <th className="py-2.5 px-3">Role Designation</th>
                  <th className="py-2.5 px-3">Privileges</th>
                  <th className="py-2.5 px-3">Plant Scopes</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {usersPagination.paginatedItems.map((u) => (
                  <tr key={u.id} className="hover:bg-gray-50/70 transition-colors">
                    <td className="py-2.5 px-3 font-bold text-gray-900 tracking-tight">{u.userCode}</td>
                    <td className="py-2.5 px-3 font-semibold text-gray-900">{u.name}</td>
                    <td className="py-2.5 px-3 text-gray-600 font-medium">{u.email}</td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200/60">
                        {u.role?.name || 'User'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      {u.permissions && u.permissions.length > 0 ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                          <ShieldCheck className="w-2.5 h-2.5 text-emerald-600" />
                          {u.permissions.length} Custom
                        </span>
                      ) : (
                        <span className="text-[11px] text-gray-400 font-medium">Role Default</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex flex-wrap gap-1">
                        {u.plants && u.plants.length > 0 ? (
                          u.plants.map((p: any, i: number) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 rounded text-[10px] font-bold bg-gray-100 text-gray-700"
                            >
                              {p.plant?.code || `P-${p.plantId}`}
                            </span>
                          ))
                        ) : ['SUPER_ADMIN', 'ADMIN'].includes(u.role?.code?.toUpperCase() || '') ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            All Plants
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            No Plants Assigned
                          </span>
                        )}
                        {getUserEffectivePerms(u).includes('access_fg_module') && (
                          <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            FG
                          </span>
                        )}
                        {getUserEffectivePerms(u).includes('access_shuttle_module') && (
                          <span className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
                            Shuttle{u.shuttleLocation ? `: ${u.shuttleLocation.name}` : ''}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            u.active === 1
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : 'bg-rose-100 text-rose-800 border border-rose-300'
                          }`}
                        >
                          {u.active === 1 ? 'Active' : 'Disabled'}
                        </span>
                        {u.isLockedOut && (
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300"
                            title={`${u.failedLoginCount} failed login attempts in last 15 mins`}
                          >
                            Locked (15m)
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {(u.isLockedOut || u.active !== 1 || Number(u.failedLoginCount || 0) > 0) && (
                          <button
                            type="button"
                            disabled={unlockingUserId === u.id}
                            onClick={() => handleUnlockUser(u)}
                            className="px-2 py-1 rounded-lg text-[10.5px] font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-300 transition cursor-pointer inline-flex items-center gap-1 disabled:opacity-50"
                            title={
                              u.active !== 1
                                ? 'Unlock & Reactivate Account'
                                : 'Clear Failed Login Lockout'
                            }
                          >
                            <Unlock className="w-3 h-3" />
                            <span>{unlockingUserId === u.id ? '...' : 'Unlock'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openManageAccess(u)}
                          className="p-1.5 rounded-lg text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 border border-emerald-200/80 transition cursor-pointer"
                          title="Access Control Matrix & Granular Permissions"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditUser(u)}
                          className="p-1.5 rounded-lg text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 transition cursor-pointer"
                          title="Edit User"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPasswordResetUser(u);
                            setNewPassword('');
                            setShowResetPassword(false);
                            setResetPasswordCopied(false);
                          }}
                          className="p-1.5 rounded-lg text-gray-500 hover:text-amber-600 hover:bg-amber-50 transition cursor-pointer"
                          title="Reset Password"
                        >
                          <Key className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <TablePagination
            currentPage={usersPagination.currentPage}
            totalPages={usersPagination.totalPages}
            totalItems={usersPagination.totalItems}
            pageSize={usersPagination.pageSize}
            onPageChange={usersPagination.setCurrentPage}
            onPageSizeChange={usersPagination.setPageSize}
            itemLabel="users"
          />
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 1B: ROLES & DEFAULT PERMISSION TEMPLATES (SUPER ADMIN)               */}
      {/* ========================================================================= */}
      {activeTab === 'roles_templates' && isCurrentSuperAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-4 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-gray-900">System &amp; Custom Roles</h3>
              <p className="text-xs text-gray-500">Select a role to customize its default permissions</p>
            </div>
            <div className="space-y-1.5">
              {roleTemplates.map((r) => (
                <button
                  key={r.code}
                  type="button"
                  disabled={r.code === 'SUPER_ADMIN'}
                  onClick={() => {
                    setSelectedRoleCode(r.code);
                    setRoleDraftPerms(r.permissions || []);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-left transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                    selectedRoleCode === r.code
                      ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
                      : 'bg-white border-gray-200 hover:bg-gray-50 text-gray-800'
                  }`}
                >
                  <div>
                    <p className="text-xs font-bold">{r.name}</p>
                    <p className="text-[10px] font-mono text-gray-400">{r.code} • {r.userCount} users</p>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                    {r.permissions?.length || 0} perms
                  </span>
                </button>
              ))}
            </div>

            <form onSubmit={handleCreateCustomRole} className="pt-4 border-t border-gray-100 space-y-2.5">
              <h4 className="text-xs font-bold text-gray-800 uppercase tracking-wider">Create Custom Role</h4>
              <input
                type="text"
                value={newRoleCode}
                onChange={(e) => setNewRoleCode(e.target.value.toUpperCase())}
                placeholder="Role Code (e.g. FINANCE_AUDITOR)"
                required
                className="w-full px-3 py-2 text-xs font-mono border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              <input
                type="text"
                value={newRoleName}
                onChange={(e) => setNewRoleName(e.target.value)}
                placeholder="Display Name (e.g. Finance Auditor)"
                required
                className="w-full px-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              <button
                type="submit"
                disabled={savingRole}
                className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
              >
                + Create Role
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-200 shadow-xs p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-gray-900">
                  Default Template: <span className="text-indigo-700 font-mono">{selectedRoleCode || 'Select a role'}</span>
                </h3>
                <p className="text-xs text-gray-500">
                  New users assigned this role automatically inherit these permissions
                </p>
              </div>
              <button
                type="button"
                onClick={handleSaveRoleTemplate}
                disabled={savingRole || !selectedRoleCode}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
              >
                {savingRole ? 'Saving...' : 'Save Role Defaults'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[60vh] overflow-y-auto pr-1">
              {ALL_SYSTEM_PERMISSIONS.filter((p) => !p.isSuperAdminOnly).map((perm) => {
                const checked = roleDraftPerms.includes(perm.key);
                return (
                  <label
                    key={perm.key}
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                      checked ? 'bg-indigo-50/60 border-indigo-300' : 'bg-white border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setRoleDraftPerms((prev) =>
                          prev.includes(perm.key) ? prev.filter((k) => k !== perm.key) : [...prev, perm.key]
                        )
                      }
                      className="mt-0.5 rounded text-indigo-600"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-gray-900 leading-tight">{perm.name}</p>
                      <p className="text-[10px] text-gray-400">{perm.module} • {perm.key}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 1C: SYSTEM CONFIG (COMPACT POINT-BY-POINT LIST, SUPER ADMIN)          */}
      {/* ========================================================================= */}
      {activeTab === 'system_rules' && isCurrentSuperAdmin && (
        <SystemConfigPanel />
      )}

      {/* ========================================================================= */}
      {/* TAB 2: SYSTEM ACTIVITY LOGS                                               */}
      {/* ========================================================================= */}
      {activeTab === 'activity_logs' && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden flex-1 min-h-0 flex flex-col">
          <div className="p-3 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Module:</span>
              <select
                value={logFilterModule}
                onChange={(e) => setLogFilterModule(e.target.value)}
                className="px-3 py-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-300 rounded-xl focus:outline-none"
              >
                <option value="ALL">All Modules</option>
                <option value="REQUESTS">Requests</option>
                <option value="TRIPS">Trips &amp; Dispatch</option>
                <option value="ALLOCATIONS">Allocations</option>
                <option value="FLEET">Fleet &amp; Drivers</option>
                <option value="SHUTTLE">Shuttle Operation</option>
                <option value="USERS">Users &amp; Access</option>
                <option value="SETTINGS">Settings</option>
                <option value="AUTH">Authentication</option>
                <option value="SYSTEM">System</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={logDateFrom}
                onChange={(e) => setLogDateFrom(e.target.value)}
                className="h-8 px-2 text-xs font-semibold bg-slate-50 border border-gray-200 rounded-xl text-gray-700"
                title="From Date"
              />
              <span className="text-xs text-gray-400">–</span>
              <input
                type="date"
                value={logDateTo}
                onChange={(e) => setLogDateTo(e.target.value)}
                className="h-8 px-2 text-xs font-semibold bg-slate-50 border border-gray-200 rounded-xl text-gray-700"
                title="To Date"
              />
              <div className="relative min-w-[200px]">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-gray-400" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Search audit action or user..."
                  className="w-full text-xs border border-gray-200 rounded-xl pl-8 pr-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
              <DualExcelExportButton
                onExportFiltered={() =>
                  downloadExcelSheet(
                    filteredLogs.map((l) => ({
                      Timestamp: new Date(l.createdAt).toLocaleString(),
                      User: l.user?.name || `User #${l.userId}`,
                      Module: l.module,
                      Action: l.action,
                      Details: l.details || '-',
                      'Record ID': l.recordId || '-',
                      'IP Address': l.ipAddress || '-',
                    })),
                    'ActivityLogs',
                    `STR_Activity_Logs_FILTERED_${new Date().toISOString().slice(0, 10)}.xlsx`
                  )
                }
                onExportFull={() =>
                  downloadExcelSheet(
                    initialLogs.map((l) => ({
                      Timestamp: new Date(l.createdAt).toLocaleString(),
                      User: l.user?.name || `User #${l.userId}`,
                      Module: l.module,
                      Action: l.action,
                      Details: l.details || '-',
                      'Record ID': l.recordId || '-',
                      'IP Address': l.ipAddress || '-',
                    })),
                    'ActivityLogs',
                    `STR_Activity_Logs_FULL_${new Date().toISOString().slice(0, 10)}.xlsx`
                  )
                }
                filteredCount={filteredLogs.length}
                fullCount={initialLogs.length}
                label="Excel"
              />
            </div>
          </div>

          <div data-table-scroll="true" className="overflow-auto flex-1 min-h-0 scrollbar-thin">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-slate-100 text-gray-700 font-bold uppercase text-[10px] tracking-wider border-b border-gray-200 sticky top-0 z-20 shadow-xs">
                <tr>
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">User</th>
                  <th className="py-2.5 px-3">Module</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-3">Details</th>
                  <th className="py-2.5 px-3">Record ID</th>
                  <th className="py-2.5 px-3">IP Address</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-gray-400">
                      No system activity logs recorded for this criteria.
                    </td>
                  </tr>
                ) : (
                  logsPagination.paginatedItems.map((log) => (
                    <tr key={log.id} className="hover:bg-gray-50/70 transition-colors">
                      <td className="py-2.5 px-3 tabular-nums text-gray-500">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-gray-900">
                        {log.user?.name || `User #${log.userId}`}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700">
                          {log.module}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-gray-800 font-semibold">
                        {log.action}
                      </td>
                      <td className="py-2.5 px-3 text-gray-500 max-w-[320px] truncate" title={log.details || ''}>
                        {log.details || '-'}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-gray-500">
                        {log.recordId || '-'}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-gray-400">
                        {log.ipAddress || '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            currentPage={logsPagination.currentPage}
            totalPages={logsPagination.totalPages}
            totalItems={logsPagination.totalItems}
            pageSize={logsPagination.pageSize}
            onPageChange={logsPagination.setCurrentPage}
            onPageSizeChange={logsPagination.setPageSize}
            itemLabel="logs"
          />
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: EMAIL TEMPLATES (LIVE EDITOR WITH TOKENS)                          */}
      {/* ========================================================================= */}
      {activeTab === 'mail_template' && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Left Sidebar: Template Selection */}
          <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-2 h-fit">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3 px-1">
              Dispatch Templates ({templateList.length})
            </h3>
            {templateList.map((t, idx) => (
              <button
                key={t.id}
                type="button"
                onClick={() => selectTemplate(idx)}
                className={`w-full text-left p-3 rounded-xl transition-all flex flex-col gap-1 cursor-pointer ${
                  selectedTemplateIndex === idx
                    ? 'bg-indigo-50 border border-indigo-200 text-indigo-900 shadow-xs'
                    : 'hover:bg-gray-50 text-gray-700'
                }`}
              >
                <div className="font-bold text-xs flex items-center justify-between">
                  <span>{t.name}</span>
                  {selectedTemplateIndex === idx && <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600" />}
                </div>
                <div className="text-[10px] text-gray-500 truncate">{t.templateKey}</div>
              </button>
            ))}
          </div>

          {/* Right Area: Template Editor */}
          <div className="lg:col-span-3 bg-white p-6 rounded-2xl border border-gray-200 shadow-xs space-y-5">
            <div className="border-b border-gray-100 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-gray-900">
                  {currentTemplate?.name || 'Email Template'}
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  {currentTemplate?.description || 'Automated dispatch message'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSaveTemplate}
                disabled={isSavingTemplate}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-xs disabled:opacity-50 cursor-pointer"
              >
                {isSavingTemplate ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Saving Changes...
                  </>
                ) : templateSavedSuccess ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-300" /> Changes Saved!
                  </>
                ) : (
                  <span>Save Template</span>
                )}
              </button>
            </div>

            {/* Subject Field */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-gray-800 uppercase tracking-wider">
                Email Subject Line <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={tempSubject}
                onChange={(e) => setTempSubject(e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs font-medium rounded-xl border border-gray-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            {/* Token Insertion Chips */}
            <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                  Available Substitution Tokens (Click to insert):
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'trip_no',
                  'vehicle_number',
                  'vehicle_type',
                  'driver_name',
                  'driver_mobile',
                  'driver_nic',
                  'route_name',
                  'planned_km',
                  'allocation_date',
                  'request_code',
                  'plant_name',
                  'from_location',
                  'to_location',
                  'required_date',
                  'required_time',
                  'rejection_reason',
                  'cancellation_reason',
                  'total_kg',
                  'total_cbm',
                  'total_mtr',
                  'requests_breakdown',
                ].map((token) => (
                  <button
                    key={token}
                    type="button"
                    onClick={() => insertToken(token)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white text-indigo-700 border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50 transition shadow-2xs cursor-pointer"
                  >
                    +{`{${token}}`}
                  </button>
                ))}
              </div>
            </div>

            {/* Email Body Field */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-gray-800 uppercase tracking-wider">
                Message Body Content <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={12}
                value={tempBody}
                onChange={(e) => setTempBody(e.target.value)}
                className="w-full p-4 text-xs font-sans rounded-xl border border-gray-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 leading-relaxed"
              />
            </div>

            {/* Live Preview Box */}
            <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-gray-700">
                <Eye className="w-4 h-4 text-indigo-600" />
                <span>Simulated Email Preview:</span>
              </div>
              <div className="p-4 bg-white rounded-xl border border-gray-200 text-xs text-gray-800 whitespace-pre-wrap font-sans leading-relaxed shadow-2xs">
                <div className="border-b border-gray-100 pb-2 mb-3">
                  <strong>Subject:</strong> {tempSubject
                    .replace(/\{trip_no\}/gi, 'TRP-2026-0042')
                    .replace(/\{vehicle_number\}/gi, 'LK-6471')
                    .replace(/\{route_name\}/gi, 'Main Export Corridor')
                    .replace(/\{request_code\}/gi, 'REQ-2026-0001')
                    .replace(/\{plant_name\}/gi, 'STR 1 - Biyagama')}
                </div>
                {tempBody
                  .replace(/\{trip_no\}/gi, 'TRP-2026-0042')
                  .replace(/\{vehicle_number\}/gi, 'LK-6471')
                  .replace(/\{vehicle_type\}/gi, '14.5ft Covered Box')
                  .replace(/\{driver_name\}/gi, 'Sunil Perera')
                  .replace(/\{driver_nic\}/gi, '198512345678')
                  .replace(/\{driver_mobile\}/gi, '077-1234567')
                  .replace(/\{driver_license\}/gi, 'B-3498214')
                  .replace(/\{route_name\}/gi, 'STR 1 - BIYAGAMA -> MAS Thulhiriya')
                  .replace(/\{planned_km\}/gi, '65.4')
                  .replace(/\{allocation_date\}/gi, '10 Sep 2026')
                  .replace(/\{request_code\}/gi, 'REQ-2026-0001')
                  .replace(/\{plant_name\}/gi, 'STR 1 - Biyagama')
                  .replace(/\{from_location\}/gi, 'Plant STR 1')
                  .replace(/\{to_location\}/gi, 'MAS Thulhiriya')
                  .replace(/\{required_date\}/gi, '10 Sep 2026')
                  .replace(/\{required_time\}/gi, '08:30 AM')
                  .replace(/\{total_kg\}/gi, '2,450')
                  .replace(/\{total_cbm\}/gi, '18.50')
                  .replace(/\{total_mtr\}/gi, '12,500')
                  .replace(/\{requests_breakdown\}/gi, '• REQ-2026-0001 (500 KG / 4.2 CBM)\n• REQ-2026-0002 (1,950 KG / 14.3 CBM)')}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: SESSION & AUTO LOGOUT                                              */}
      {/* ========================================================================= */}
      {activeTab === 'session_security' && (
        <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs space-y-6 max-w-2xl">
          <div>
            <h2 className="text-base font-bold text-gray-900">
              Session Policies & Security Controls
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Control token validity windows, idle auto-logouts, and login throttling thresholds.
            </p>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-gray-700 mb-1.5">
                Idle Inactivity Auto-Logout Window
              </label>
              <select
                value={sessionTimeout}
                onChange={(e) => setSessionTimeout(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="15">15 Minutes of idle time</option>
                <option value="30">30 Minutes (Recommended default)</option>
                <option value="60">60 Minutes</option>
                <option value="120">2 Hours</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-gray-700 mb-1.5">
                Failed Password Attempts Before Lockout
              </label>
              <select
                value={maxLoginAttempts}
                onChange={(e) => setMaxLoginAttempts(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="3">3 Attempts</option>
                <option value="5">5 Attempts (Standard)</option>
                <option value="10">10 Attempts</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setSecuritySaved(true);
              setTimeout(() => setSecuritySaved(false), 2500);
            }}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-xs cursor-pointer"
          >
            {securitySaved ? 'Security Settings Saved!' : 'Save Security Settings'}
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: DATA DISPLAY LIMITS                                                */}
      {/* ========================================================================= */}
      {activeTab === 'display_limits' && (
        <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs space-y-6 max-w-2xl">
          <div>
            <h2 className="text-base font-bold text-gray-900">
              Data Pagination & Rendering Preferences
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Set default items per page for lists and tables across the enterprise portal.
            </p>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-gray-700 mb-1.5">
                Default Rows Per Table Page
              </label>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="10">10 Rows per page</option>
                <option value="25">25 Rows per page (Standard)</option>
                <option value="50">50 Rows per page</option>
                <option value="100">100 Rows per page</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-gray-700 mb-1.5">
                Default Display Date Format
              </label>
              <select
                value={dateFormat}
                onChange={(e) => setDateFormat(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="YYYY-MM-DD">ISO Standard (YYYY-MM-DD)</option>
                <option value="DD/MM/YYYY">British / Local (DD/MM/YYYY)</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setLimitsSaved(true);
              setTimeout(() => setLimitsSaved(false), 2500);
            }}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-xs cursor-pointer"
          >
            {limitsSaved ? 'Display Preferences Saved!' : 'Save Display Preferences'}
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 5B: TRIP LOCKS & MONTH-END PROTECTION                                 */}
      {/* ========================================================================= */}
      {activeTab === 'trip_locks' && (
        <div className="space-y-6">
          {tripLockMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
              {tripLockMsg}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Reopen Day Limit */}
            <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs space-y-4">
              <h3 className="text-sm font-extrabold text-gray-900 flex items-center gap-2">
                <Lock className="w-4 h-4 text-indigo-600" />
                Completed Trip Reopen Day Limit
              </h3>
              <p className="text-xs text-gray-500">
                After a trip is marked <strong>COMPLETED</strong>, the Reopen button will automatically disappear after this many days (default: 3 days). Set to <code>0</code> to disable the day limit.
              </p>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min={0}
                  value={reopenDayLimit}
                  onChange={(e) => setReopenDayLimit(e.target.value)}
                  className="w-32 text-sm font-bold border border-gray-300 rounded-xl px-3 py-2"
                />
                <span className="text-xs font-semibold text-gray-600">days after completion</span>
              </div>
              <button
                type="button"
                disabled={tripLockSaving}
                onClick={async () => {
                  setTripLockSaving(true);
                  setTripLockMsg(null);
                  try {
                    const res = await fetch('/api/settings/trip-locks', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ action: 'SAVE_DAY_LIMIT', reopenDayLimit }),
                    });
                    const data = await res.json();
                    if (data.success) {
                      setTripLockMsg(`Reopen day limit updated to ${data.config.reopenDayLimit} day(s).`);
                      router.refresh();
                    }
                  } finally {
                    setTripLockSaving(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                Save Day Limit
              </button>
            </div>

            {/* Manual Month Lock / Unlock */}
            <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs space-y-4">
              <h3 className="text-sm font-extrabold text-gray-900 flex items-center gap-2">
                <Lock className="w-4 h-4 text-rose-600" />
                Month-End Report Protection (Manual Lock / Unlock)
              </h3>
              <p className="text-xs text-gray-500">
                Locking a month prevents any completed trips in that month from being reopened, keeping Final Reports permanently immutable.
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="month"
                  value={monthToLock}
                  onChange={(e) => setMonthToLock(e.target.value)}
                  className="text-xs font-bold border border-gray-300 rounded-xl px-3 py-2"
                />
                <button
                  type="button"
                  disabled={tripLockSaving || !monthToLock}
                  onClick={async () => {
                    setTripLockSaving(true);
                    setTripLockMsg(null);
                    try {
                      const res = await fetch('/api/settings/trip-locks', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ action: 'LOCK_MONTH', month: monthToLock }),
                      });
                      const data = await res.json();
                      if (data.success) {
                        setLockedMonths(data.config.lockedMonths);
                        setTripLockMsg(`Month ${monthToLock} is now LOCKED.`);
                        router.refresh();
                      }
                    } finally {
                      setTripLockSaving(false);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                >
                  Lock Month
                </button>
              </div>

              <div className="space-y-2 pt-2 border-t border-gray-100">
                <div className="text-[11px] font-bold text-gray-500 uppercase">Locked Months ({lockedMonths.length})</div>
                {lockedMonths.length === 0 ? (
                  <div className="text-xs text-gray-400">No months locked yet.</div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {lockedMonths.map((m) => (
                      <div key={m} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800">
                        <span>{m}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await fetch('/api/settings/trip-locks', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ action: 'UNLOCK_MONTH', month: m }),
                            });
                            const data = await res.json();
                            if (data.success) {
                              setLockedMonths(data.config.lockedMonths);
                              setTripLockMsg(`Month ${m} unlocked.`);
                              router.refresh();
                            }
                          }}
                          className="text-[10px] underline text-rose-600 hover:text-rose-900 cursor-pointer"
                        >
                          Unlock
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 6: BACKUP & RESTORE                                                   */}
      {/* ========================================================================= */}
      {activeTab === 'shuttle_config' && (isCurrentSuperAdmin || currentUser?.roleCode?.toUpperCase() === 'ADMIN') && (
        <ShuttleConfigPanel
          initialLocations={shuttleLocations}
          initialSettings={shuttleSettings}
          initialSlas={shuttleSlas}
        />
      )}

      {activeTab === 'backup' && (
        <div className="space-y-6">

          {/* Standalone Shuttle Module Backups */}
          <div className="bg-white p-5 rounded-2xl border border-teal-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-gray-900">
                  Shuttle Operation Backups
                </h3>
                <p className="text-xs text-gray-500">
                  Download an isolated backup of Shuttle Gate Points, Visit Logs, Audit Trail &amp; SLA Settings
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href="/api/shuttle/backup?format=xlsx"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs transition"
              >
                <Download className="w-3.5 h-3.5" />
                Shuttle Excel (.xlsx)
              </a>
              <a
                href="/api/shuttle/backup?format=json"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition"
              >
                <Download className="w-3.5 h-3.5" />
                Shuttle JSON (.json)
              </a>
            </div>
          </div>

          {/* Excel Database Export Hub */}
          <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-xl shadow-xs">
                  <FileSpreadsheet className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-900">
                    Database Excel Backup (.xlsx)
                  </h3>
                  <p className="text-xs text-gray-500">
                    Export complete multi-table database workbooks or individual table sheets for audit & analysis
                  </p>
                </div>
              </div>

              <a
                href="/api/settings/backup/export-excel?table=all"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer transition whitespace-nowrap"
                title="Download all database tables formatted as a multi-sheet Excel spreadsheet"
              >
                <Download className="w-4 h-4" />
                <span>Download Complete Database (Excel .xlsx)</span>
              </a>
            </div>

            {/* Individual Table Export Grid */}
            <div>
              <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-3">
                Export Specific Table to Excel
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {[
                  { key: "vehicle_requests", name: "Vehicle Requests", desc: `${tableCounts?.requests ?? 0} requests` },
                  { key: "delivery_trips", name: "Delivery Trips", desc: `${tableCounts?.trips ?? 0} trip manifests` },
                  { key: "vehicles", name: "Vehicles Fleet", desc: `${tableCounts?.vehicles ?? 0} vehicles & rates` },
                  { key: "drivers", name: "Drivers", desc: `${tableCounts?.drivers ?? 0} drivers roster` },
                  { key: "locations", name: "Locations", desc: "Origins & destinations" },
                  { key: "routes", name: "Routes", desc: "Corridors & distances" },
                  { key: "users", name: "Users", desc: `${tableCounts?.users ?? userList.length} system users` },
                  { key: "plants", name: "Plants", desc: "Plants & business groups" },
                  { key: "shuttle_gate_logs", name: "Shuttle Gate Logs", desc: `${tableCounts?.shuttleLogs ?? 0} shuttle records` },
                ].map((tbl) => (
                  <a
                    key={tbl.key}
                    href={`/api/settings/backup/export-excel?table=${tbl.key}`}
                    className="p-3 bg-gray-50 hover:bg-emerald-50/70 border border-gray-200 hover:border-emerald-300 rounded-xl flex flex-col justify-between text-left transition group cursor-pointer"
                    title={`Download ${tbl.name} table as Excel`}
                  >
                    <div>
                      <span className="text-xs font-bold text-gray-800 group-hover:text-emerald-700 block">
                        {tbl.name}
                      </span>
                      <span className="text-[10px] text-gray-400 block mt-0.5">
                        {tbl.desc}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-1 text-[10.5px] font-bold text-emerald-600">
                      <Download className="w-3 h-3" />
                      <span>Download .xlsx</span>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-lg">
                <Database className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-gray-900">
                  Supabase Cloud PostgreSQL
                </h3>
                <p className="text-xs text-emerald-600 font-semibold">Active & Connected</p>
              </div>
            </div>

            <div className="p-4 bg-gray-50 rounded-xl border border-gray-100 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-gray-500">Database Engine:</span>
                <span className="font-bold text-gray-900">PostgreSQL (Supabase)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Total Requests / Trips:</span>
                <span className="font-bold text-gray-900 tabular-nums">
                  {(tableCounts?.requests ?? 0).toLocaleString()} reqs · {(tableCounts?.trips ?? 0).toLocaleString()} trips
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Shuttle Gate Visit Logs:</span>
                <span className="font-bold text-gray-900 tabular-nums">
                  {(tableCounts?.shuttleLogs ?? 0).toLocaleString()} logs
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const dump = {
                  timestamp: new Date().toISOString(),
                  engine: 'PostgreSQL',
                  users: userList,
                  templates: templateList,
                };
                const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `str-vms-backup-${new Date().toISOString().split('T')[0]}.json`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-xs cursor-pointer"
            >
              <Download className="w-4 h-4" /> Download System Backup (JSON)
            </button>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center text-lg">
                <RefreshCw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-gray-900">
                  Application Caches & Sessions
                </h3>
                <p className="text-xs text-gray-500">Maintenance & cache purging</p>
              </div>
            </div>

            <p className="text-xs text-gray-600 leading-relaxed">
              Flush server-side memory caches, session dictionaries, and cached rate sheets. This does not alter database entries.
            </p>

            <button
              type="button"
              onClick={() => {
                router.refresh();
                setCacheFlushed(true);
                setTimeout(() => setCacheFlushed(false), 2500);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold transition cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" /> {cacheFlushed ? 'Server Data Refreshed!' : 'Refresh Application Data'}
            </button>
          </div>
        </div>
      </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: ADD / EDIT USER                                                    */}
      {/* ========================================================================= */}
      {(isAddUserModal || editingUser) && (
        <div className="fixed inset-0 !mt-0 z-50 !m-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-2xl max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/80 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-900 text-base">
                  {editingUser ? `Edit User: ${editingUser.name}` : 'Provision New System User'}
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">Manage user credentials, security role, and authorized plant scopes</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsAddUserModal(false);
                  setEditingUser(null);
                }}
                className="text-gray-400 hover:text-gray-700 p-2 rounded-xl hover:bg-gray-100 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUserSubmit} className="p-6 space-y-4 text-xs">
              {userModalError && (
                <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl font-semibold">
                  {userModalError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1.5">
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1.5">
                    Email Address <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                  />
                </div>
              </div>

              {!editingUser && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block font-semibold text-gray-700">
                      Initial Password <span className="text-rose-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => generateSecurePassword('add')}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded-lg border border-indigo-200 transition cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" /> Auto Generate
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showFormPassword ? 'text' : 'password'}
                      required
                      value={formPassword}
                      onChange={(e) => setFormPassword(e.target.value)}
                      placeholder="Type custom or click Auto Generate"
                      className="w-full px-3.5 py-2.5 pr-20 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm font-mono"
                    />
                    <div className="absolute right-2 top-2 flex items-center gap-1">
                      {formPassword && (
                        <button
                          type="button"
                          onClick={() => copyPasswordToClipboard(formPassword, 'add')}
                          className="p-1.5 text-gray-400 hover:text-indigo-600 rounded-lg hover:bg-gray-100 transition cursor-pointer"
                          title="Copy Password"
                        >
                          {passwordCopied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowFormPassword(!showFormPassword)}
                        className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100 transition cursor-pointer"
                        title={showFormPassword ? 'Hide password' : 'Show password'}
                      >
                        {showFormPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="checkbox"
                      id="mustChangePwdCheck"
                      checked={formMustChangePassword}
                      onChange={(e) => setFormMustChangePassword(e.target.checked)}
                      className="rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    />
                    <label htmlFor="mustChangePwdCheck" className="text-[11px] font-medium text-gray-600 cursor-pointer">
                      Prompt user to update password on first login (Dismissible popup)
                    </label>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-gray-700 mb-1.5">
                  Assigned Security Role <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formRoleId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setFormRoleId(nextId);
                    const selectedRole = roles.find((r) => String(r.id) === String(nextId));
                    if (selectedRole?.code?.toUpperCase() !== 'SECURITY_GATE') {
                      setFormShuttleLocationId('');
                    }
                  }}
                  className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm"
                >
                  {roles
                    .filter((r) => isCurrentSuperAdmin || !['SUPER_ADMIN', 'ADMIN'].includes(r.code?.toUpperCase()))
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.code})
                      </option>
                    ))}
                </select>
              </div>

              {roles.find((r) => String(r.id) === String(formRoleId))?.code?.toUpperCase() === 'SECURITY_GATE' &&
                shuttleLocations.filter((l: any) => l.active === 1).length > 0 && (
                <div>
                  <label className="block font-semibold text-gray-700 mb-1.5">
                    Shuttle Security Gate Point Lock <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formShuttleLocationId}
                    onChange={(e) => setFormShuttleLocationId(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-teal-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/20 text-sm bg-teal-50/30"
                  >
                    <option value="">-- Select Assigned Security Gate Point --</option>
                    {shuttleLocations
                      .filter((loc: any) => loc.active === 1)
                      .map((loc: any) => (
                        <option key={loc.id} value={String(loc.id)}>
                          {loc.name} ({loc.code})
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block font-semibold text-gray-700">
                    Assigned Factory Plants (Required for non-Admin roles):
                  </label>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setFormPlantIds(plants.map((p: any) => p.id))}
                      className="text-indigo-600 hover:underline font-semibold cursor-pointer"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormPlantIds([])}
                      className="text-rose-600 hover:underline font-semibold cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5 p-3.5 bg-gray-50/80 rounded-xl border border-gray-200">
                  {plants.map((p) => {
                    const checked = formPlantIds.includes(p.id);
                    return (
                      <label key={p.id} className="flex items-center gap-2 cursor-pointer font-medium text-gray-700">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setFormPlantIds([...formPlantIds, p.id]);
                            } else {
                              setFormPlantIds(formPlantIds.filter((id) => id !== p.id));
                            }
                          }}
                          className="rounded text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>{p.code} ({p.name})</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="userActiveCheck"
                  checked={formActive}
                  onChange={(e) => setFormActive(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <label htmlFor="userActiveCheck" className="font-semibold text-gray-800 cursor-pointer">
                  Account is Active (Able to sign in)
                </label>
              </div>

              <div className="border-t border-gray-100 pt-4 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddUserModal(false);
                    setEditingUser(null);
                  }}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={userModalSubmitting}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                >
                  {userModalSubmitting ? 'Saving...' : editingUser ? 'Update User' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: RESET PASSWORD                                                     */}
      {/* ========================================================================= */}
      {passwordResetUser && (
        <div className="fixed inset-0 !mt-0 z-50 !m-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-lg max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/80 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-900 text-base">
                  Reset Password: {passwordResetUser.name}
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">Assign a new password credential for this user</p>
              </div>
              <button
                type="button"
                onClick={() => setPasswordResetUser(null)}
                className="text-gray-400 hover:text-gray-700 p-2 rounded-xl hover:bg-gray-100 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePasswordReset} className="p-6 space-y-4 text-xs">
              <p className="text-gray-600">
                Enter a new password for <span className="font-bold text-gray-900">{passwordResetUser.email}</span>:
              </p>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block font-semibold text-gray-700">
                    New Password <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => generateSecurePassword('reset')}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded-lg border border-indigo-200 transition cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" /> Auto Generate
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showResetPassword ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 6 characters or click Auto Generate"
                    className="w-full px-3.5 py-2.5 pr-20 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-sm font-mono"
                  />
                  <div className="absolute right-2 top-2 flex items-center gap-1">
                    {newPassword && (
                      <button
                        type="button"
                        onClick={() => copyPasswordToClipboard(newPassword, 'reset')}
                        className="p-1.5 text-gray-400 hover:text-indigo-600 rounded-lg hover:bg-gray-100 transition cursor-pointer"
                        title="Copy Password"
                      >
                        {resetPasswordCopied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowResetPassword(!showResetPassword)}
                      className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100 transition cursor-pointer"
                      title={showResetPassword ? 'Hide password' : 'Show password'}
                    >
                      {showResetPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-gray-500">
                  The user will be prompted to update this password on their next login (dismissible).
                </p>
              </div>

              <div className="border-t border-gray-100 pt-4 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setPasswordResetUser(null);
                    setNewPassword('');
                    setShowResetPassword(false);
                    setResetPasswordCopied(false);
                  }}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={userModalSubmitting}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                >
                  {userModalSubmitting ? 'Updating...' : 'Confirm Reset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: ACCESS CONTROL MATRIX & GRANULAR PERMISSION MANAGEMENT             */}
      {/* ========================================================================= */}
      {accessModalUser && mounted && createPortal(
        <div className="fixed inset-0 !mt-0 top-0 left-0 right-0 bottom-0 z-[9999] m-0 !m-0 p-0 bg-white flex flex-col w-screen h-screen overflow-hidden">
          <div className="bg-white w-full h-full flex flex-col overflow-hidden rounded-none border-0 m-0 p-0">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/90 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shadow-xs">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-base flex items-center gap-2">
                    <span>Access Control Matrix: {accessModalUser.name}</span>
                    <span className="text-xs font-mono font-normal text-gray-500 bg-gray-200/70 px-2 py-0.5 rounded-md">
                      {accessModalUser.userCode || `USR-${accessModalUser.id}`}
                    </span>
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {accessModalUser.email} • Customize module page visibility, operation triggers, and security privileges
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAccessModalUser(null)}
                className="text-gray-400 hover:text-gray-700 p-2 rounded-xl hover:bg-gray-200/60 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Top Toolbar: Role Preset Selector & Quick Action Buttons */}
            <div className="px-6 py-3 bg-slate-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                  Base Security Role:
                </span>
                <select
                  value={accessRoleId}
                  onChange={(e) => handleAccessRoleChange(e.target.value)}
                  className="px-3 py-1.5 text-xs font-bold text-indigo-900 bg-white border border-indigo-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 shadow-xs cursor-pointer"
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.code})
                    </option>
                  ))}
                </select>
                <select
                  value={copyFromUserId}
                  onChange={(e) => handleCopyAccessFromUser(e.target.value)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl focus:outline-none cursor-pointer"
                  title="Copy permissions from another user in 1 click"
                >
                  <option value="">Copy Access From User...</option>
                  {userList
                    .filter((u) => u.id !== accessModalUser?.id)
                    .map((u) => (
                      <option key={u.id} value={String(u.id)}>
                        {u.name} ({u.role?.code})
                      </option>
                    ))}
                </select>
                <select
                  value={accessDefaultLandingPage}
                  onChange={(e) => setAccessDefaultLandingPage(e.target.value)}
                  className="px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl focus:outline-none cursor-pointer"
                  title="Default page opened immediately after login"
                >
                  <option value="/">Landing: Auto / Dashboard</option>
                  {SIDEBAR_PAGE_OPTIONS.map((p) => (
                    <option key={p.href} value={p.href}>
                      Landing: {p.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Quick Action Pills */}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleResetRoleDefaults}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 shadow-2xs transition cursor-pointer"
                  title="Re-apply recommended defaults for the selected role"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-gray-500" />
                  <span>Role Defaults</span>
                </button>

                <button
                  type="button"
                  onClick={handleGrantAllOperations}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 shadow-2xs transition cursor-pointer"
                  title="Grant FG Operations (Requests, Allocations, Trips, Fleet, Locations, Analytics)"
                >
                  <Zap className="w-3.5 h-3.5 text-emerald-600" />
                  <span>FG Operations</span>
                </button>

                <button
                  type="button"
                  onClick={handleGrantShuttleGatePreset}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-teal-800 bg-teal-50 border border-teal-300 hover:bg-teal-100 shadow-2xs transition cursor-pointer"
                  title="Grant Shuttle Security Gate mobile capture access only"
                >
                  <Truck className="w-3.5 h-3.5 text-teal-600" />
                  <span>Shuttle Gate</span>
                </button>

                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-gray-600 hover:text-gray-900 hover:bg-gray-200/60 transition cursor-pointer"
                >
                  Select All
                </button>

                <button
                  type="button"
                  onClick={handleClearAll}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                >
                  Clear All
                </button>
              </div>
            </div>

            {/* Module Filter Horizontal Tabs + Permission Search */}
            <div className="px-6 py-2 bg-white border-b border-gray-100 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mr-1">Filter:</span>
                {['ALL', ...Array.from(new Set(ALL_SYSTEM_PERMISSIONS.map((p) => p.module)))].map((mod) => (
                  <button
                    key={mod}
                    type="button"
                    onClick={() => setSelectedModuleFilter(mod)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                      selectedModuleFilter === mod
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    {mod === 'ALL' ? 'All Modules' : mod}
                  </button>
                ))}
              </div>
              <div className="relative w-52">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-gray-400" />
                <input
                  type="text"
                  value={permSearch}
                  onChange={(e) => setPermSearch(e.target.value)}
                  placeholder="Search permission..."
                  className="w-full text-xs border border-gray-200 rounded-lg pl-8 pr-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>

            {/* Permissions Matrix Grid (Scrollable) */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6 bg-slate-50/40">
              {(() => {
                // Group permissions by module
                const modules = Array.from(
                  new Set(ALL_SYSTEM_PERMISSIONS.map((p) => p.module))
                ).filter(
                  (mod) => selectedModuleFilter === 'ALL' || selectedModuleFilter === mod
                );

                const getModuleIcon = (modName: string) => {
                  switch (modName) {
                    case 'Module Access':
                      return <ShieldCheck className="w-4 h-4 text-emerald-600" />;
                    case 'Overview':
                      return <MapIcon className="w-4 h-4 text-sky-600" />;
                    case 'Requests':
                      return <FileText className="w-4 h-4 text-indigo-600" />;
                    case 'Allocations':
                      return <Combine className="w-4 h-4 text-blue-600" />;
                    case 'Trips':
                      return <Truck className="w-4 h-4 text-amber-600" />;
                    case 'Shuttle Operation':
                      return <Truck className="w-4 h-4 text-teal-600" />;
                    case 'Fleet & Drivers':
                      return <Users className="w-4 h-4 text-purple-600" />;
                    case 'Masters':
                      return <MapPin className="w-4 h-4 text-rose-600" />;
                    case 'Intelligence & Reports':
                      return <BarChart3 className="w-4 h-4 text-cyan-600" />;
                    case 'System':
                      return <SettingsIcon className="w-4 h-4 text-slate-700" />;
                    default:
                      return <Layers className="w-4 h-4 text-gray-600" />;
                  }
                };

                return modules.map((modName) => {
                  const q = permSearch.toLowerCase().trim();
                  const permsInMod = ALL_SYSTEM_PERMISSIONS.filter(
                    (p) =>
                      p.module === modName &&
                      (!q ||
                        p.name.toLowerCase().includes(q) ||
                        p.key.toLowerCase().includes(q) ||
                        p.description.toLowerCase().includes(q))
                  );
                  if (permsInMod.length === 0) return null;
                  const activeCountInMod = permsInMod.filter((p) =>
                    accessPermissions.includes(p.key)
                  ).length;

                  return (
                    <div
                      key={modName}
                      className="bg-white rounded-2xl border border-gray-200 shadow-2xs overflow-hidden"
                    >
                      {/* Section Header */}
                      <div className="px-4 py-3 bg-gray-50/80 border-b border-gray-100 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {getModuleIcon(modName)}
                          <h4 className="text-xs font-bold uppercase tracking-wider text-gray-800">
                            {modName}
                          </h4>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const keys = permsInMod
                                .filter((p) => !p.isSuperAdminOnly || isCurrentSuperAdmin)
                                .map((p) => p.key);
                              setAccessPermissions((prev) => Array.from(new Set([...prev, ...keys])));
                            }}
                            className="text-[10.5px] font-bold text-indigo-600 hover:underline cursor-pointer"
                          >
                            Select All
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const keys = new Set(permsInMod.map((p) => p.key));
                              setAccessPermissions((prev) => prev.filter((k) => !keys.has(k)));
                            }}
                            className="text-[10.5px] font-bold text-rose-600 hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gray-200/70 text-gray-700">
                            {activeCountInMod} / {permsInMod.length} granted
                          </span>
                        </div>
                      </div>

                      {/* Cards Grid */}
                      <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                        {permsInMod.map((perm) => {
                          const isChecked = accessPermissions.includes(perm.key);
                          const isSuperRestricted = perm.isSuperAdminOnly;

                          return (
                            <div
                              key={perm.key}
                              onClick={() => {
                                if (!isSuperRestricted) {
                                  togglePermission(perm.key);
                                }
                              }}
                              className={`p-3.5 rounded-xl border transition-all flex flex-col justify-between select-none ${
                                isSuperRestricted
                                  ? 'bg-amber-50/30 border-amber-200/80 opacity-80 cursor-not-allowed'
                                  : isChecked
                                  ? 'bg-indigo-50/50 border-indigo-300 ring-1 ring-indigo-200 cursor-pointer shadow-2xs'
                                  : 'bg-white border-gray-200 hover:border-gray-300 hover:bg-gray-50/50 cursor-pointer'
                              }`}
                            >
                              <div>
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-start gap-2.5">
                                    <input
                                      type="checkbox"
                                      disabled={isSuperRestricted}
                                      checked={isChecked}
                                      onChange={() => {}}
                                      className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer disabled:cursor-not-allowed"
                                    />
                                    <div>
                                      <div className="font-bold text-xs text-gray-900 leading-tight">
                                        {perm.name}
                                      </div>
                                      <code className="text-[10px] font-mono text-gray-400">
                                        {perm.key}
                                      </code>
                                    </div>
                                  </div>

                                  {isSuperRestricted && (
                                    <span
                                      className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded border border-amber-300 shrink-0"
                                      title="This action is permanently locked to Super Administrators"
                                    >
                                      <Lock className="w-2.5 h-2.5 text-amber-700" />
                                      Super Admin
                                    </span>
                                  )}
                                </div>

                                <p className="text-[11px] text-gray-500 leading-relaxed mt-2 pl-6">
                                  {perm.description}
                                </p>
                              </div>

                              <div className="mt-3 pt-2 border-t border-gray-100/80 flex items-center justify-between text-[10px]">
                                <span className="text-gray-400 font-medium">Access Status:</span>
                                <span
                                  className={`font-bold ${
                                    isChecked ? 'text-indigo-600' : 'text-gray-400'
                                  }`}
                                >
                                  {isChecked ? 'Enabled' : 'Disabled'}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                });
              })()}

              {/* Admin Sidebar Page Visibility Control (Hide/Show specific pages for this user) */}
              <div className="mt-6 pt-5 border-t border-gray-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-extrabold text-gray-900 uppercase tracking-wider">
                      Sidebar Page Visibility (Admin Hide / Show)
                    </h4>
                    <p className="text-[11px] text-gray-500">
                      Uncheck any page to hide it from {accessModalUser.name}&apos;s sidebar even if their role permits it.
                    </p>
                  </div>
                  {accessAdminHiddenPages.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setAccessAdminHiddenPages([])}
                      className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                    >
                      Show All Pages ({accessAdminHiddenPages.length} hidden)
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
                  {SIDEBAR_PAGE_OPTIONS.map((page) => {
                    const isHidden = accessAdminHiddenPages.includes(page.href);
                    return (
                      <label
                        key={page.href}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs cursor-pointer transition ${
                          isHidden
                            ? 'bg-rose-50/60 border-rose-200 text-rose-700 line-through'
                            : 'bg-white border-gray-200 text-gray-800 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={!isHidden}
                          onChange={() =>
                            setAccessAdminHiddenPages((prev) =>
                              prev.includes(page.href)
                                ? prev.filter((x) => x !== page.href)
                                : [...prev, page.href]
                            )
                          }
                          className="rounded text-indigo-600"
                        />
                        <span className="truncate font-medium">{page.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-gray-200 bg-gray-50/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold text-gray-700">
                  Total Active Permissions:{' '}
                  <span className="font-bold text-indigo-700 font-mono text-sm">
                    {accessPermissions.length}
                  </span>{' '}
                  <span className="text-gray-400">/ {ALL_SYSTEM_PERMISSIONS.length}</span>
                </span>

                {accessSuccessMessage && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-100/80 px-2.5 py-1 rounded-lg border border-emerald-300 animate-in fade-in">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    {accessSuccessMessage}
                  </span>
                )}

                {accessErrorMessage && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 bg-rose-100/80 px-2.5 py-1 rounded-lg border border-rose-300 animate-in fade-in">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                    {accessErrorMessage}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setAccessModalUser(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveAccess}
                  disabled={accessSubmitting}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 shadow-xs disabled:opacity-50 transition cursor-pointer"
                >
                  {accessSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Saving Access...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" /> Save Access Configuration
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
