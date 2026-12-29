import { useState, useEffect, useMemo } from 'react';
import { Building, Key, Wind, Sun, User, ShieldCheck, Check, Circle, Mail, MapPin, Zap } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useProfile } from '@/hooks/useProfile';
import { useToast } from '@/store/toastStore';
import { useLanguage } from '@/components/design-system';
import { CampaignMap } from '@/components/organisms/CampaignMap';
import { Skeleton } from '@/components/atoms';
import { supabase } from '@/lib/supabase';

export function Profile() {
  const { data: profileData, isLoading } = useProfile();
  const toast = useToast();
  const { t } = useLanguage();
  const { roles, role } = useAuth();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [existingPassword, setExistingPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordUpdating, setPasswordUpdating] = useState(false);

  useEffect(() => {
    if (profileData) {
      setFirstName(profileData.firstName);
      setLastName(profileData.lastName);
    }
  }, [profileData]);

  const handleChangePassword = () => {
    setShowPasswordForm(true);
  };

  const handleCancelPassword = () => {
    setShowPasswordForm(false);
    setExistingPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  // Password validation rules
  const passwordRules = useMemo(() => [
    { label: t('profile.passwordMinChars'), valid: newPassword.length >= 8 },
    { label: t('profile.passwordLowercase'), valid: /[a-z]/.test(newPassword) },
    { label: t('profile.passwordUppercase'), valid: /[A-Z]/.test(newPassword) },
    { label: t('profile.passwordNumberSpecial'), valid: /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(newPassword) },
  ], [newPassword, t]);

  const passwordsMatch = newPassword.length > 0 && confirmPassword.length > 0 && newPassword === confirmPassword;
  const showMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

  const allPasswordValid = passwordRules.every((r) => r.valid) && existingPassword.length > 0 && passwordsMatch;

  const handleUpdatePassword = async () => {
    if (!allPasswordValid) return;
    setPasswordUpdating(true);
    try {
      // First verify existing password by signing in
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: profileData?.email ?? '',
        password: existingPassword,
      });
      if (signInError) {
        toast.error(t('toast.passwordIncorrect'));
        setPasswordUpdating(false);
        return;
      }
      // Update to new password
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) {
        toast.error(t('toast.passwordUpdateFailed'));
      } else {
        toast.success(t('toast.passwordUpdated'));
        handleCancelPassword();
      }
    } catch {
      toast.error(t('toast.passwordUpdateFailed'));
    }
    setPasswordUpdating(false);
  };

  if (isLoading) {
    return (
      <div style={pageStyle}>
        <div style={headerStyle}>
          <Skeleton variant="text" width="160px" height="28px" />
        </div>
        <div style={contentGrid} className="cards-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <Skeleton variant="rect" width="100%" height="320px" />
            <Skeleton variant="rect" width="100%" height="120px" />
          </div>
          <Skeleton variant="rect" width="100%" height="460px" />
        </div>
      </div>
    );
  }

  const companyName = profileData?.windFarms?.[0]?.name ?? '—';
  const fullName = [firstName, lastName].filter(Boolean).join(' ') || profileData?.email || '—';
  const initials = `${firstName[0] ?? ''}${lastName[0] ?? ''}`.toUpperCase() || '?';
  const roleNames = (roles && roles.length > 0 ? roles : role ? [role] : []).map((r) =>
    String(r).replace('_', ' '),
  );
  const farms = profileData?.windFarms ?? [];
  const farmCount = farms.length;

  return (
    <div style={pageStyle}>
      {/* Header */}
      <div style={headerStyle}>
        <h1 style={titleStyle}>{t('page.profile')}</h1>
      </div>

      <div style={scrollArea}>
        {/* Identity banner */}
        <div style={bannerStyle}>
          <span style={avatarStyle}>{initials}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={bannerNameStyle}>{fullName}</div>
            <div style={bannerMetaStyle}>
              <span style={metaItem}>
                <Mail size={13} /> {profileData?.email ?? '—'}
              </span>
              <span style={metaItem}>
                <Building size={13} /> {companyName}
              </span>
            </div>
          </div>
          {roleNames.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' }}>
              {roleNames.map((r) => (
                <span key={r} style={roleChip}>{r}</span>
              ))}
            </div>
          )}
        </div>

        {/* Content - 2 columns */}
        <div style={contentGrid} className="cards-grid">
          {/* Left column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', minWidth: 0 }}>
            {/* Card 1: Account information */}
            <div style={cardStyle}>
              <CardHeader icon={User} title={t('profile.accountInfo')} />
              <div style={cardBodyStyle}>
                <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
                  <div style={{ flex: 1 }}>
                    <label style={labelStyle}>{t('profile.firstName')}</label>
                    <input
                      type="text"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      style={inputStyle}
                      required
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={labelStyle}>{t('profile.lastName')}</label>
                    <input
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      style={inputStyle}
                      required
                    />
                  </div>
                </div>
                <div>
                  <label style={labelStyle}>{t('profile.email')}</label>
                  <input
                    type="email"
                    value={profileData?.email ?? ''}
                    disabled
                    style={inputDisabledStyle}
                  />
                </div>
              </div>
            </div>

            {/* Card 2: Security */}
            <div style={cardStyle}>
              <CardHeader icon={ShieldCheck} title={t('profile.security')} />
              <div style={cardBodyStyle}>
                {!showPasswordForm ? (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-3)' }}>
                    <span style={{ fontSize: 'var(--text-sm)', color: 'var(--color-neutral-500)' }}>
                      {t('profile.securityHint')}
                    </span>
                    <button onClick={handleChangePassword} style={outlinedBtnStyle}>
                      <Key size={14} />
                      {t('button.changePassword')}
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                    <div>
                      <label style={labelStyle}>{t('profile.existingPassword')}</label>
                      <input
                        type="password"
                        value={existingPassword}
                        onChange={(e) => setExistingPassword(e.target.value)}
                        autoComplete="current-password"
                        style={inputStyle}
                        required
                      />
                    </div>
                    <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                      <div style={{ flex: '1 1 200px' }}>
                        <label style={labelStyle}>{t('profile.newPassword')}</label>
                        <input
                          type="password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          autoComplete="new-password"
                          style={inputStyle}
                          required
                        />
                      </div>
                      <div style={{ flex: '1 1 200px' }}>
                        <label style={labelStyle}>{t('profile.confirmPassword')}</label>
                        <input
                          type="password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          autoComplete="new-password"
                          style={showMismatch ? inputErrorStyle : inputStyle}
                          required
                        />
                        {showMismatch && (
                          <span style={mismatchText}>{t('profile.passwordsNoMatch')}</span>
                        )}
                      </div>
                    </div>
                    {/* Validation rules */}
                    <div style={rulesContainer}>
                      {passwordRules.map((rule, i) => (
                        <div key={i} style={ruleRow}>
                          {rule.valid ? (
                            <Check size={14} color="#5A8F5A" strokeWidth={3} />
                          ) : (
                            <Circle size={12} color="var(--color-neutral-300)" />
                          )}
                          <span style={{ ...ruleText, color: rule.valid ? '#3F6B3F' : ruleText.color }}>
                            {rule.label}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)' }}>
                      <button type="button" onClick={handleCancelPassword} style={cancelBtnStyle}>
                        {t('button.cancel')}
                      </button>
                      <button
                        type="button"
                        onClick={handleUpdatePassword}
                        disabled={!allPasswordValid || passwordUpdating}
                        style={{
                          ...updatePasswordBtnStyle,
                          opacity: allPasswordValid && !passwordUpdating ? 1 : 0.5,
                          cursor: allPasswordValid && !passwordUpdating ? 'pointer' : 'not-allowed',
                        }}
                      >
                        {t('button.updatePassword')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Card 3: Asset summary */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
              <div style={assetCardStyle}>
                <div style={assetIconWrap}>
                  <Wind size={20} color="#3F6B3F" />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h3 style={assetTitleStyle}>{t('profile.wind')}</h3>
                  <p style={assetValueStyle}>
                    {farmCount}{' '}
                    <span style={assetUnitStyle}>
                      {farmCount !== 1 ? t('profile.assets') : t('profile.asset')}
                    </span>
                  </p>
                  <p style={assetStatStyle}>
                    <Zap size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                    {(profileData?.totalPowerKw ?? 0).toLocaleString()} {t('profile.totalPower')}
                  </p>
                </div>
              </div>
              <div style={assetCardStyle}>
                <div style={{ ...assetIconWrap, background: 'rgba(217, 119, 6, 0.10)' }}>
                  <Sun size={20} color="#B45309" />
                </div>
                <div style={{ flex: 1 }}>
                  <h3 style={assetTitleStyle}>{t('profile.solar')}</h3>
                  <p style={assetValueStyle}>
                    0 <span style={assetUnitStyle}>{t('profile.assets')}</span>
                  </p>
                  <p style={assetStatStyle}>{t('profile.noAssets')}</p>
                </div>
              </div>
            </div>

            {/* Card 4: Assigned farms */}
            {farmCount > 0 && (
              <div style={cardStyle}>
                <CardHeader icon={MapPin} title={t('profile.myFarms')} count={farmCount} />
                <div style={{ ...cardBodyStyle, flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {farms.map((f) => (
                    <a key={f.id} href={`/assets-wind/${f.id}`} style={farmChip}>
                      <Wind size={12} />
                      {f.name}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right column - Map */}
          <div style={mapContainerStyle}>
            <CampaignMap />
          </div>
        </div>
      </div>
    </div>
  );
}

function CardHeader({
  icon: Icon,
  title,
  count,
}: {
  icon: typeof User;
  title: string;
  count?: number;
}) {
  return (
    <div style={cardHeaderStyle}>
      <span style={cardIconStyle}>
        <Icon size={16} />
      </span>
      <h2 style={cardTitleStyle}>{title}</h2>
      {count != null && <span style={countBadge}>{count}</span>}
    </div>
  );
}

// ─── Styles (matching project design system) ────────────────────────────────

const pageStyle: React.CSSProperties = {
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  background: 'var(--color-neutral-50, #f8fafc)',
  overflow: 'hidden',
};

const headerStyle: React.CSSProperties = {
  padding: 'var(--space-4) var(--space-5)',
  background: 'var(--color-neutral-0, #ffffff)',
  borderBottom: '1px solid var(--color-neutral-200, #e2e8f0)',
  flexShrink: 0,
};
const titleStyle: React.CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-xl, 1.25rem)',
  fontWeight: 700,
  color: '#111827',
  borderLeft: '4px solid #5A8F5A',
  paddingLeft: '12px',
};
const scrollArea: React.CSSProperties = {
  flex: 1,
  minHeight: 0,
  overflow: 'auto',
  padding: 'var(--space-5)',
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-4)',
};
const contentGrid: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
  gap: 'var(--space-4)',
  flex: 1,
  minHeight: 0,
};
const bannerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-4)',
  padding: 'var(--space-4) var(--space-5)',
  background: 'linear-gradient(90deg, rgba(90, 143, 90, 0.10) 0%, rgba(90, 143, 90, 0.02) 100%), var(--color-neutral-0, #ffffff)',
  border: '1px solid var(--color-neutral-200, #e2e8f0)',
  borderRadius: 'var(--radius-lg, 12px)',
  boxShadow: '0 1px 2px rgba(16, 24, 40, 0.05)',
  flexWrap: 'wrap',
};
const avatarStyle: React.CSSProperties = {
  width: 56,
  height: 56,
  borderRadius: '50%',
  background: '#5A8F5A',
  color: '#ffffff',
  fontSize: '1.15rem',
  fontWeight: 700,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
  boxShadow: '0 0 0 4px rgba(90, 143, 90, 0.15)',
};
const bannerNameStyle: React.CSSProperties = {
  fontSize: 'var(--text-lg, 1.125rem)',
  fontWeight: 700,
  color: '#111827',
  lineHeight: 1.2,
};
const bannerMetaStyle: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-4)',
  marginTop: 4,
  fontSize: 'var(--text-xs, 0.75rem)',
  color: 'var(--color-neutral-500, #64748b)',
};
const metaItem: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
};
const roleChip: React.CSSProperties = {
  padding: '3px 10px',
  borderRadius: 12,
  fontSize: 'var(--text-xs, 0.75rem)',
  fontWeight: 600,
  background: 'rgba(90, 143, 90, 0.12)',
  color: '#3F6B3F',
  textTransform: 'capitalize',
};
const cardIconStyle: React.CSSProperties = {
  width: 32,
  height: 32,
  borderRadius: 8,
  background: 'rgba(90, 143, 90, 0.12)',
  color: '#3F6B3F',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
};
const countBadge: React.CSSProperties = {
  fontSize: 'var(--text-xs, 0.75rem)',
  fontWeight: 600,
  color: '#3F6B3F',
  background: 'rgba(90, 143, 90, 0.10)',
  borderRadius: 12,
  padding: '2px 10px',
};
const farmChip: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
  padding: '4px 10px',
  borderRadius: 6,
  fontSize: 'var(--text-xs, 0.75rem)',
  fontWeight: 500,
  background: 'var(--color-neutral-100, #f1f5f9)',
  color: 'var(--color-neutral-700, #334155)',
  textDecoration: 'none',
};
const assetValueStyle: React.CSSProperties = {
  margin: '2px 0',
  fontSize: 'var(--text-xl, 1.25rem)',
  fontWeight: 700,
  color: '#111827',
  fontVariantNumeric: 'tabular-nums',
};
const assetUnitStyle: React.CSSProperties = {
  fontSize: 'var(--text-xs, 0.75rem)',
  fontWeight: 500,
  color: 'var(--color-neutral-500, #64748b)',
};
const cardStyle: React.CSSProperties = {
  background: 'var(--color-neutral-0, #ffffff)',
  border: '1px solid var(--color-neutral-200, #e2e8f0)',
  borderRadius: 'var(--radius-lg, 12px)',
  overflow: 'hidden',
  boxShadow: '0 1px 2px rgba(16, 24, 40, 0.05)',
};
const cardHeaderStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 'var(--space-3)',
  padding: 'var(--space-3) var(--space-4)',
  borderBottom: '1px solid var(--color-neutral-100, #f1f5f9)',
};
const cardTitleStyle: React.CSSProperties = {
  margin: 0,
  flex: 1,
  fontSize: 'var(--text-sm, 0.875rem)',
  fontWeight: 700,
  color: '#111827',
};

const cardBodyStyle: React.CSSProperties = {
  padding: 'var(--space-5, 1.25rem)',
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-4, 1rem)',
};

const companyIconWrap: React.CSSProperties = {
  width: 48,
  height: 48,
  borderRadius: 'var(--radius-lg, 12px)',
  background: 'var(--color-neutral-100, #f1f5f9)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
};

const companyNameStyle: React.CSSProperties = {
  fontSize: 'var(--text-base, 1rem)',
  fontWeight: 600,
  color: 'var(--color-neutral-900, #0f172a)',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.75rem',
  fontWeight: 600,
  color: 'var(--color-neutral-700, #334155)',
  marginBottom: 6,
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  background: 'var(--color-neutral-0, #ffffff)',
  border: '1px solid var(--color-neutral-200, #e2e8f0)',
  borderRadius: 'var(--radius-md, 8px)',
  color: 'var(--color-neutral-800, #1e293b)',
  fontSize: 'var(--text-sm, 0.875rem)',
  outline: 'none',
  boxSizing: 'border-box',
  transition: 'border-color 200ms ease, box-shadow 200ms ease',
};

const inputDisabledStyle: React.CSSProperties = {
  ...inputStyle,
  background: 'var(--color-neutral-100, #f1f5f9)',
  color: 'var(--color-neutral-400, #94a3b8)',
  cursor: 'not-allowed',
};

const outlinedBtnStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  padding: '8px 14px',
  background: 'transparent',
  border: '1px solid var(--color-neutral-200)',
  borderRadius: 'var(--radius-md, 8px)',
  color: 'var(--color-neutral-800)',
  fontSize: 'var(--text-sm, 0.875rem)',
  fontWeight: 500,
  cursor: 'pointer',
  transition: 'border-color 200ms ease, background 200ms ease',
};

const assetCardStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: 'var(--space-3, 0.75rem)',
  background: 'var(--color-neutral-0, #ffffff)',
  border: '1px solid var(--color-neutral-200, #e2e8f0)',
  borderRadius: 'var(--radius-lg, 12px)',
  padding: 'var(--space-4, 1rem)',
  boxShadow: '0 1px 2px rgba(16, 24, 40, 0.05)',
  transition: 'box-shadow 200ms ease, transform 200ms ease',
};

const assetIconWrap: React.CSSProperties = {
  width: 40,
  height: 40,
  borderRadius: 'var(--radius-lg, 12px)',
  background: 'rgba(90, 143, 90, 0.12)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
};

const assetTitleStyle: React.CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-xs, 0.75rem)',
  fontWeight: 600,
  color: 'var(--color-neutral-500, #64748b)',
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  marginBottom: 2,
};

const assetStatStyle: React.CSSProperties = {
  margin: 0,
  fontSize: 'var(--text-sm, 0.875rem)',
  color: 'var(--color-neutral-500, #64748b)',
  lineHeight: 1.5,
};

const mapContainerStyle: React.CSSProperties = {
  background: 'var(--color-neutral-0, #ffffff)',
  border: '1px solid var(--color-neutral-200, #e2e8f0)',
  borderRadius: 'var(--radius-lg, 12px)',
  overflow: 'hidden',
  minHeight: 500,
  height: '100%',
  boxShadow: 'var(--shadow-xs, 0 1px 2px rgba(0, 0, 0, 0.05))',
};

// ─── Password Form Styles ───────────────────────────────────────────────────

const passwordFormStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 'var(--space-3, 0.75rem)',
  padding: 'var(--space-4, 1rem)',
  background: 'var(--color-neutral-50, #f8fafc)',
  borderRadius: 'var(--radius-lg, 12px)',
  border: '1px solid var(--color-neutral-200, #e2e8f0)',
};

const rulesContainer: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
};

const ruleRow: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
};

const ruleIconValid: React.CSSProperties = {
  fontSize: '1.5rem',
  lineHeight: 1,
  color: 'var(--color-success-500, #22c55e)',
  fontWeight: 700,
};

const ruleIconInvalid: React.CSSProperties = {
  fontSize: '1.5rem',
  lineHeight: 1,
  color: 'var(--color-neutral-400, #94a3b8)',
  fontWeight: 700,
};

const ruleText: React.CSSProperties = {
  fontSize: '0.75rem',
  color: 'var(--color-neutral-600, #475569)',
};

const cancelBtnStyle: React.CSSProperties = {
  padding: '8px 16px',
  background: 'var(--color-neutral-200, #e5e7eb)',
  border: 'none',
  borderRadius: 'var(--radius-md, 8px)',
  color: 'var(--color-neutral-700, #334155)',
  fontSize: 'var(--text-sm, 0.875rem)',
  fontWeight: 500,
  cursor: 'pointer',
};

const updatePasswordBtnStyle: React.CSSProperties = {
  padding: '8px 16px',
  background: '#5A8F5A',
  border: 'none',
  borderRadius: 'var(--radius-md, 8px)',
  color: '#ffffff',
  fontSize: 'var(--text-sm, 0.875rem)',
  fontWeight: 500,
  cursor: 'pointer',
};

const inputErrorStyle: React.CSSProperties = {
  ...inputStyle,
  borderColor: 'var(--color-danger-500, #ef4444)',
};

const mismatchText: React.CSSProperties = {
  display: 'block',
  marginTop: 4,
  fontSize: '0.72rem',
  color: 'var(--color-danger-500, #ef4444)',
};
