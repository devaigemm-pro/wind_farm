import { useState, useEffect, useMemo } from 'react';
import { Plus, Pencil, Trash2, Search, X } from 'lucide-react';
import { Button } from '@/components/atoms';
import { Skeleton } from '@/components/atoms/Skeleton';
import { EmptyState } from '@/components/molecules';
import { ConfirmDialog } from '@/components/organisms/ConfirmDialog';
import { useLanguage } from '@/components/design-system';
import { useToast } from '@/store/toastStore';
import {
  useUsersList,
  useAdminWindFarms,
  useCreateUser,
  useUpdateUser,
  useDeleteUser,
  useUserFarms,
  useUserRoles,
} from '@/hooks/useUsers';
import type { UserWithAssignments } from '@/services/users.service';
import { validateRut, validatePassword, formatRut } from '@/utils/validation';
import { USER_ROLES, type Profile, type UserRole } from '@/types';

// Roles offered by the maintainer. 'client' is excluded because the DB check
// constraint on profiles.role only allows inspector/supervisor/admin.
const MANAGED_ROLES: UserRole[] = USER_ROLES.filter(
  (r): r is UserRole => r !== 'client',
);

// Human-readable labels for roles whose internal value is not display-friendly.
// Roles not listed here fall back to their raw value.
const ROLE_LABELS: Partial<Record<UserRole, string>> = {
  analyst_ss: 'analyst ss',
  analyst_sr: 'analyst sr',
};

const roleLabel = (r: UserRole): string => ROLE_LABELS[r] ?? r;

// Lowercase + strip accents so "maria" matches "María".
const normalize = (v: string): string =>
  v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// RUT without dots/hyphen so "12345678" matches "12.345.678-5".
const compactRut = (v: string): string => v.replace(/[.\-\s]/g, '').toLowerCase();

const initials = (user: Profile): string =>
  `${user.name?.[0] ?? ''}${user.last_name?.[0] ?? ''}`.toUpperCase() || '?';

export const UsersAdmin = () => {
  const { t } = useLanguage();
  const toast = useToast();

  const { data: users, isLoading } = useUsersList();
  const { data: farms, isLoading: farmsLoading } = useAdminWindFarms();
  const deleteUser = useDeleteUser();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Profile | null>(null);
  const [toDelete, setToDelete] = useState<Profile | null>(null);
  const [search, setSearch] = useState('');

  const farmNameById = useMemo(() => {
    const map = new Map<string, string>();
    (farms ?? []).forEach((f) => map.set(f.id, f.name));
    return map;
  }, [farms]);
  const filteredUsers = useMemo(() => {
    const list = users ?? [];
    const q = normalize(search.trim());
    if (!q) return list;
    const qRut = compactRut(search.trim());
    return list.filter((u) => {
      const haystack = normalize(
        [
          u.name,
          u.last_name,
          u.email,
          u.role ? roleLabel(u.role as UserRole) : '',
          ...u.roles.map((r) => roleLabel(r)),
          ...u.farmIds.map((id) => farmNameById.get(id) ?? ''),
        ]
          .filter(Boolean)
          .join(' '),
      );
      return haystack.includes(q) || (!!qRut && !!u.rut && compactRut(u.rut).includes(qRut));
    });
  }, [users, search, farmNameById]);


  const handleNew = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const handleEdit = (user: Profile) => {
    setEditing(user);
    setModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deleteUser.mutateAsync(toDelete.id);
      toast.success(t('users.deleted'));
    } catch (err) {
      // Show the real reason (e.g. user has historical records) when available.
      toast.error(err instanceof Error ? err.message : t('users.deleteFailed'));
    } finally {
      setToDelete(null);
    }
  };

  if (isLoading) {
    return (
      <div style={styles.page}>
        <div style={styles.toolbar}>
          <h1 style={styles.title}>{t('users.title')}</h1>
        </div>
        <div style={styles.content}>
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} variant="rect" height="52px" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div style={styles.page}>
      {/* Toolbar */}
      <div style={styles.toolbar}>
        <h1 style={styles.title}>
          {t('users.title')}
          <span style={styles.countBadge}>{(users ?? []).length}</span>
        </h1>
        <div style={styles.toolbarRight}>
          <div style={styles.searchContainer}>
            <Search size={16} style={{ color: 'var(--color-neutral-400)', flexShrink: 0 }} />
            <input
              type="text"
              placeholder={t('users.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={styles.searchInput}
              aria-label={t('users.searchPlaceholder')}
            />
            {search && (
              <button style={styles.clearBtn} onClick={() => setSearch('')} aria-label="clear">
                <X size={14} />
              </button>
            )}
          </div>
          <Button variant="primary" icon={Plus} onClick={handleNew} style={{ backgroundColor: '#5A8F5A' }}>
            {t('users.new')}
          </Button>
        </div>
      </div>

      {/* Table */}
      <div style={styles.content}>
        {(users ?? []).length === 0 ? (
          <EmptyState title={t('users.empty')} description={t('users.emptyDesc')} />
        ) : filteredUsers.length === 0 ? (
          <EmptyState title={t('users.noResults')} description={t('users.noResultsDesc')} />
        ) : (
          <div style={styles.tableWrapper}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>{t('users.name')}</th>
                  <th style={styles.th}>{t('users.rut')}</th>
                  <th style={styles.th}>{t('users.email')}</th>
                  <th style={styles.th}>{t('users.roles')}</th>
                  <th style={styles.th}>{t('users.assignedFarms')}</th>
                  <th style={{ ...styles.th, width: '110px' }}>{t('users.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((user) => (
                  <UserRow
                    key={user.id}
                    user={user}
                    farmNameById={farmNameById}
                    farmsLoading={farmsLoading}
                    onEdit={() => handleEdit(user)}
                    onDelete={() => setToDelete(user)}
                  />
                ))}
              </tbody>
            </table>
            {search.trim() && (
              <div style={styles.footerInfo}>
                {filteredUsers.length} / {(users ?? []).length} {t('users.title').toLowerCase()}
              </div>
            )}
          </div>
        )}
      </div>

      {modalOpen && (
        <UserFormModal
          user={editing}
          onClose={() => setModalOpen(false)}
        />
      )}

      <ConfirmDialog
        open={!!toDelete}
        title={t('users.delete')}
        message={t('users.confirmDelete')}
        variant="danger"
        confirmLabel={t('users.delete')}
        cancelLabel={t('users.cancel')}
        onConfirm={handleConfirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
};

// ─── Row (loads its assigned farms) ───────────────────────────────────────────

interface UserRowProps {
  user: UserWithAssignments;
  farmNameById: Map<string, string>;
  farmsLoading: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

function UserRow({ user, farmNameById, farmsLoading, onEdit, onDelete }: UserRowProps) {
  // Roles and farm ids come with the list (single request), no per-row fetch.
  const farmIds = user.farmIds;
  const userRoles = user.roles;
  const farmNames = farmIds.map((id) => farmNameById.get(id) ?? '—');

  // Prefer the fetched multi-role set; fall back to the legacy single role.
  const roleNames =
    userRoles && userRoles.length > 0
      ? userRoles.map((r) => roleLabel(r))
      : user.role
        ? [roleLabel(user.role as UserRole)]
        : [];

  const fullName = [user.name, user.last_name].filter(Boolean).join(' ');

  return (
    <tr
      style={styles.row}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(90, 143, 90, 0.04)';
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent';
      }}
    >
      <td style={styles.td}>
        <div style={styles.nameCell}>
          <span style={styles.avatar}>{initials(user)}</span>
          <span style={styles.nameText}>{fullName || '—'}</span>
        </div>
      </td>
      <td style={{ ...styles.td, ...styles.rutText }}>{user.rut ?? '—'}</td>
      <td style={{ ...styles.td, color: 'var(--color-neutral-600)' }}>{user.email}</td>
      <td style={styles.td}>
        {roleNames.length === 0 ? (
          '—'
        ) : (
          <div style={styles.chips}>
            {roleNames.map((r) => (
              <span key={r} style={styles.roleChip}>{r}</span>
            ))}
          </div>
        )}
      </td>
      <td style={{ ...styles.td, whiteSpace: 'normal', maxWidth: '300px' }}>
        {farmNames.length === 0 ? (
          <span style={{ color: 'var(--color-neutral-400)' }}>—</span>
        ) : farmsLoading ? (
          <Skeleton variant="rect" width="120px" height="18px" />
        ) : (
          <div style={styles.chips}>
            {farmNames.map((f, i) => (
              <span key={`${f}-${i}`} style={styles.farmChip}>{f}</span>
            ))}
          </div>
        )}
      </td>
      <td style={styles.td}>
        <div style={{ display: 'flex', gap: '4px' }}>
          <button style={styles.iconBtn} onClick={onEdit} aria-label="edit">
            <Pencil size={16} color="#5A8F5A" />
          </button>
          <button style={styles.iconBtn} onClick={onDelete} aria-label="delete">
            <Trash2 size={16} color="#999" />
          </button>
        </div>
      </td>
    </tr>
  );
}

// ─── Create / Edit Modal ──────────────────────────────────────────────────────

interface UserFormModalProps {
  user: Profile | null;
  onClose: () => void;
}

function UserFormModal({ user, onClose }: UserFormModalProps) {
  const { t } = useLanguage();
  const toast = useToast();
  const isEdit = !!user;

  const { data: farms } = useAdminWindFarms();
  const { data: existingFarmIds } = useUserFarms(user?.id);
  const { data: existingRoles } = useUserRoles(user?.id);
  const createUser = useCreateUser();
  const updateUser = useUpdateUser();

  const [name, setName] = useState(user?.name ?? '');
  const [lastName, setLastName] = useState(user?.last_name ?? '');
  const [rut, setRut] = useState(user?.rut ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [password, setPassword] = useState('');
  // Multi-role: track a set of selected roles. Default to inspector on create.
  const [roles, setRoles] = useState<Set<UserRole>>(
    new Set(user?.role ? [user.role as UserRole] : ['inspector']),
  );
  const [selectedFarms, setSelectedFarms] = useState<Set<string>>(new Set());
  const [rutError, setRutError] = useState<string | undefined>(undefined);
  const [rolesError, setRolesError] = useState<string | undefined>(undefined);
  const [passwordError, setPasswordError] = useState<string | undefined>(undefined);

  // Seed selected farms once the existing assignments load (edit mode).
  useEffect(() => {
    if (existingFarmIds) {
      setSelectedFarms(new Set(existingFarmIds));
    }
  }, [existingFarmIds]);

  // Seed selected roles once the existing roles load (edit mode).
  useEffect(() => {
    if (existingRoles && existingRoles.length > 0) {
      setRoles(new Set(existingRoles));
    }
  }, [existingRoles]);

  const toggleFarm = (id: string) => {
    setSelectedFarms((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleRole = (r: UserRole) => {
    setRoles((prev) => {
      const next = new Set(prev);
      if (next.has(r)) next.delete(r);
      else next.add(r);
      return next;
    });
    if (rolesError) setRolesError(undefined);
  };

  const isSaving = createUser.isPending || updateUser.isPending;

  const handleSave = async () => {
    // RUT validation (only when a value is provided).
    if (!rut.trim()) {
      setRutError(t('users.rutRequired'));
      return;
    }
    if (!validateRut(rut.trim())) {
      setRutError(t('users.rutInvalid'));
      return;
    }
    setRutError(undefined);

    if (!name.trim()) {
      toast.error(t('users.nameRequired'));
      return;
    }

    // At least one role must be selected.
    if (roles.size === 0) {
      setRolesError(t('users.rolesRequired'));
      return;
    }
    setRolesError(undefined);

    // Password strength (required on create; on edit only when a new one is typed).
    const pwd = password.trim();
    if ((!isEdit || pwd) && !validatePassword(pwd)) {
      setPasswordError(t('users.passwordWeak'));
      return;
    }
    setPasswordError(undefined);

    // Preserve a stable role order (matching the checkbox list order).
    const rolesList = MANAGED_ROLES.filter((r) => roles.has(r));

    try {
      if (isEdit && user) {
        await updateUser.mutateAsync({
          userId: user.id,
          name: name.trim(),
          last_name: lastName.trim(),
          rut: rut.trim(),
          roles: rolesList,
          password: password.trim() || undefined,
          windFarmIds: Array.from(selectedFarms),
        });
        toast.success(t('users.saved'));
      } else {
        if (!email.trim() || !password.trim()) {
          toast.error(t('users.credentialsRequired'));
          return;
        }
        await createUser.mutateAsync({
          email: email.trim(),
          password: password.trim(),
          name: name.trim(),
          last_name: lastName.trim(),
          rut: rut.trim(),
          roles: rolesList,
          windFarmIds: Array.from(selectedFarms),
        });
        toast.success(t('users.created'));
      }
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('users.saveFailed'));
    }
  };

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
        <h2 style={modalTitleStyle}>{isEdit ? t('users.edit') : t('users.new')}</h2>

        <div style={fieldGridStyle}>
          <div>
            <label style={labelStyle}>{t('users.name')} *</label>
            <input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label style={labelStyle}>{t('users.lastName')}</label>
            <input style={inputStyle} value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </div>
          <div>
            <label style={labelStyle}>{t('users.rut')} *</label>
            <input
              style={{ ...inputStyle, borderColor: rutError ? 'var(--color-danger-500)' : 'var(--color-neutral-300)' }}
              value={rut}
              onChange={(e) => {
                // Auto-insert the hyphen before the verifier digit as the user types.
                const value = formatRut(e.target.value);
                setRut(value);
                // Live validation: required + Chilean RUT format.
                const trimmed = value.trim();
                if (!trimmed) {
                  setRutError(t('users.rutRequired'));
                } else if (!validateRut(trimmed)) {
                  setRutError(t('users.rutInvalid'));
                } else {
                  setRutError(undefined);
                }
              }}
              placeholder="12.345.678-5"
            />
            {rutError && <span style={errorTextStyle}>{rutError}</span>}
          </div>
          <div>
            <label style={labelStyle}>{t('users.roles')} *</label>
            <div
              style={{
                ...farmsBoxStyle,
                maxHeight: '160px',
                borderColor: rolesError ? 'var(--color-danger-500)' : 'var(--color-neutral-200)',
              }}
            >
              {MANAGED_ROLES.map((r) => (
                <label key={r} style={farmItemStyle}>
                  <input
                    type="checkbox"
                    checked={roles.has(r)}
                    onChange={() => toggleRole(r)}
                  />
                  <span>{roleLabel(r)}</span>
                </label>
              ))}
            </div>
            {rolesError && <span style={errorTextStyle}>{rolesError}</span>}
          </div>
          <div>
            <label style={labelStyle}>{t('users.email')} {isEdit ? '' : '*'}</label>
            <input
              style={{ ...inputStyle, ...(isEdit ? disabledInputStyle : {}) }}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isEdit}
            />
          </div>
          <div>
            <label style={labelStyle}>
              {t('users.password')} {isEdit ? `(${t('users.passwordOptional')})` : '*'}
            </label>
            <span style={{ ...errorTextStyle, color: 'var(--color-neutral-400)' }}>{t('users.passwordHint')}</span>
            <input
              style={{ ...inputStyle, borderColor: passwordError ? 'var(--color-danger-500)' : 'var(--color-neutral-300)' }}
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (passwordError) setPasswordError(undefined);
              }}
              autoComplete="new-password"
            />
            {passwordError && <span style={errorTextStyle}>{passwordError}</span>}
          </div>
        </div>

        {/* Farms checklist */}
        <div style={{ marginTop: 'var(--space-4)' }}>
          <label style={labelStyle}>{t('users.farms')}</label>
          <div style={farmsBoxStyle}>
            {(farms ?? []).length === 0 ? (
              <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--color-neutral-400)' }}>
                {t('users.noFarms')}
              </p>
            ) : (
              (farms ?? []).map((f) => (
                <label key={f.id} style={farmItemStyle}>
                  <input
                    type="checkbox"
                    checked={selectedFarms.has(f.id)}
                    onChange={() => toggleFarm(f.id)}
                  />
                  <span>{f.name}</span>
                </label>
              ))
            )}
          </div>
        </div>

        {/* Footer */}
        <div style={footerStyle}>
          <button style={cancelBtnStyle} onClick={onClose} disabled={isSaving}>
            {t('users.cancel')}
          </button>
          <button style={saveBtnStyle} onClick={handleSave} disabled={isSaving}>
            {isSaving ? t('users.saving') : isEdit ? t('users.save') : t('users.create')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles: Record<string, React.CSSProperties> = {
  page: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    fontFamily: 'var(--font-family-sans)',
  },
  toolbar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 'var(--space-4) var(--space-5)',
    borderBottom: '1px solid var(--color-neutral-100)',
    flexShrink: 0,
  },
  title: {
    margin: 0,
    fontSize: 'var(--text-xl)',
    fontWeight: 700,
    color: '#111827',
    borderLeft: '4px solid #5A8F5A',
    paddingLeft: '12px',
    display: 'flex',
    alignItems: 'center',
    gap: 'var(--space-2)',
  },
  countBadge: {
    fontSize: 'var(--text-xs)',
    fontWeight: 600,
    color: '#3F6B3F',
    backgroundColor: 'rgba(90, 143, 90, 0.10)',
    borderRadius: '12px',
    padding: '2px 10px',
  },
  toolbarRight: {
    display: 'flex',
    alignItems: 'center',
    gap: 'var(--space-3)',
    flexWrap: 'wrap',
  },
  searchContainer: {
    display: 'flex',
    alignItems: 'center',
    gap: 'var(--space-2)',
    padding: 'var(--space-2) var(--space-4)',
    borderRadius: '20px',
    border: '1px solid var(--color-neutral-200)',
    backgroundColor: 'var(--color-neutral-0)',
    minWidth: '280px',
  },
  searchInput: {
    border: 'none',
    outline: 'none',
    fontSize: 'var(--text-sm)',
    fontFamily: 'var(--font-family-sans)',
    flex: 1,
    color: 'var(--color-neutral-800)',
    backgroundColor: 'transparent',
  },
  clearBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: 'none',
    background: 'transparent',
    color: 'var(--color-neutral-400)',
    cursor: 'pointer',
    padding: 0,
  },
  content: {
    flex: 1,
    overflow: 'auto',
    padding: 'var(--space-5)',
    backgroundColor: 'var(--color-neutral-50)',
  },
  tableWrapper: {
    overflowX: 'auto',
    backgroundColor: 'var(--color-neutral-0)',
    border: '1px solid var(--color-neutral-200)',
    borderRadius: 'var(--radius-lg)',
    boxShadow: '0 1px 2px rgba(16, 24, 40, 0.05)',
  },
  footerInfo: {
    padding: 'var(--space-3) var(--space-4)',
    borderTop: '1px solid var(--color-neutral-100)',
    fontSize: 'var(--text-xs)',
    color: 'var(--color-neutral-500)',
    textAlign: 'right',
  },
  nameCell: {
    display: 'flex',
    alignItems: 'center',
    gap: 'var(--space-3)',
  },
  avatar: {
    width: '32px',
    height: '32px',
    borderRadius: '50%',
    backgroundColor: 'rgba(90, 143, 90, 0.14)',
    color: '#3F6B3F',
    fontSize: 'var(--text-xs)',
    fontWeight: 700,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  nameText: {
    fontWeight: 600,
    color: '#111827',
  },
  rutText: {
    fontVariantNumeric: 'tabular-nums',
    color: 'var(--color-neutral-700)',
  },
  chips: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '4px',
  },
  roleChip: {
    display: 'inline-block',
    padding: '2px 10px',
    borderRadius: '12px',
    fontSize: 'var(--text-xs)',
    fontWeight: 600,
    backgroundColor: 'rgba(90, 143, 90, 0.10)',
    color: '#3F6B3F',
    textTransform: 'capitalize',
  },
  farmChip: {
    display: 'inline-block',
    padding: '2px 8px',
    borderRadius: '6px',
    fontSize: 'var(--text-xs)',
    fontWeight: 500,
    backgroundColor: 'var(--color-neutral-100)',
    color: 'var(--color-neutral-700)',
    whiteSpace: 'nowrap',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    backgroundColor: 'var(--color-neutral-0)',
  },
  th: {
    textAlign: 'left',
    padding: 'var(--space-3) var(--space-4)',
    fontSize: '11px',
    fontWeight: 600,
    color: 'var(--color-neutral-500)',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    backgroundColor: 'var(--color-neutral-50)',
    borderBottom: '1px solid var(--color-neutral-200)',
    whiteSpace: 'nowrap',
  },
  row: {
    borderBottom: '1px solid var(--color-neutral-100)',
    transition: 'background-color var(--duration-fast) var(--easing-default)',
  },
  td: {
    padding: 'var(--space-3) var(--space-4)',
    fontSize: 'var(--text-sm)',
    color: 'var(--color-neutral-800)',
    whiteSpace: 'nowrap',
  },
  iconBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '32px',
    height: '32px',
    backgroundColor: 'transparent',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
  },
};

const overlayStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  backgroundColor: 'rgba(0,0,0,0.5)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000,
};

const modalStyle: React.CSSProperties = {
  backgroundColor: 'var(--color-neutral-0)',
  borderRadius: 'var(--radius-lg)',
  padding: 'var(--space-6)',
  width: '90%',
  maxWidth: '640px',
  maxHeight: '85vh',
  display: 'flex',
  flexDirection: 'column',
  overflowY: 'auto',
  boxShadow: 'var(--shadow-xl)',
};

const modalTitleStyle: React.CSSProperties = {
  fontSize: 'var(--text-lg)',
  fontWeight: 700,
  color: '#111827',
  borderLeft: '4px solid #5A8F5A',
  paddingLeft: '12px',
  margin: '0 0 var(--space-4) 0',
};

const fieldGridStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: 'var(--space-3)',
};

const labelStyle: React.CSSProperties = {
  fontSize: 'var(--text-xs)',
  fontWeight: 600,
  color: 'var(--color-neutral-700)',
  display: 'block',
  marginBottom: '4px',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: 'var(--space-2) var(--space-3)',
  border: '1px solid var(--color-neutral-300)',
  borderRadius: 'var(--radius-md)',
  fontSize: 'var(--text-sm)',
  boxSizing: 'border-box',
  backgroundColor: 'var(--color-neutral-0)',
  color: 'var(--color-neutral-900)',
  fontFamily: 'var(--font-family-sans)',
};

const disabledInputStyle: React.CSSProperties = {
  backgroundColor: 'var(--color-neutral-100)',
  color: 'var(--color-neutral-500)',
  cursor: 'not-allowed',
};

const errorTextStyle: React.CSSProperties = {
  fontSize: 'var(--text-xs)',
  color: 'var(--color-danger-500)',
  marginTop: '2px',
  display: 'block',
};

const farmsBoxStyle: React.CSSProperties = {
  border: '1px solid var(--color-neutral-200)',
  borderRadius: 'var(--radius-md)',
  padding: 'var(--space-3)',
  maxHeight: '160px',
  overflowY: 'auto',
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-2)',
};

const farmItemStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-2)',
  fontSize: 'var(--text-sm)',
  color: 'var(--color-neutral-800)',
  cursor: 'pointer',
};

const footerStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'flex-end',
  gap: 'var(--space-3)',
  marginTop: 'var(--space-5)',
  paddingTop: 'var(--space-4)',
  borderTop: '1px solid var(--color-neutral-200)',
};

const cancelBtnStyle: React.CSSProperties = {
  padding: 'var(--space-2) var(--space-4)',
  backgroundColor: '#e0e0e0',
  color: '#333B46',
  border: 'none',
  borderRadius: 'var(--radius-md)',
  fontSize: 'var(--text-sm)',
  fontWeight: 500,
  cursor: 'pointer',
};

const saveBtnStyle: React.CSSProperties = {
  padding: 'var(--space-2) var(--space-4)',
  backgroundColor: '#5A8F5A',
  color: '#ffffff',
  border: 'none',
  borderRadius: 'var(--radius-md)',
  fontSize: 'var(--text-sm)',
  fontWeight: 500,
  cursor: 'pointer',
};
