import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { TabBar } from '@/components/molecules';
import { useLanguage } from '@/components/design-system';
import { droneUploadService } from '@/services/drone-upload.service';
import type { UploadRecord } from '@/types';
import { headerStyle, headerTitleStyle, hintStyle, pageStyle, tabBarWrapperStyle } from './uploads/styles';
import { type TabId } from './uploads/shared';
import { PhotosTab } from './uploads/PhotosTab';
import { DefectsTab } from './uploads/DefectsTab';
import { TurbinesTab } from './uploads/TurbinesTab';

export function UploadsPage() {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<TabId>('photos');

  const { data, isLoading } = useQuery({
    queryKey: ['upload-records'],
    queryFn: () => droneUploadService.getUploadRecords(),
  });

  const records = useMemo<UploadRecord[]>(() => data ?? [], [data]);

  const tabs = useMemo(
    () => [
      { id: 'photos', label: t('uploads.tabPhotos') },
      { id: 'defects', label: t('uploads.tabDefects') },
      { id: 'turbines', label: t('uploads.tabTurbines') },
    ],
    [t],
  );

  return (
    <div style={pageStyle}>
      {/* Header */}
      <div style={headerStyle}>
        <h1 style={headerTitleStyle}>{t('page.uploads')}</h1>
        <p style={{ ...hintStyle, paddingLeft: '16px' }}>{t('uploads.pageSubtitle')}</p>
      </div>

      {/* Tabs */}
      <div style={tabBarWrapperStyle}>
        <TabBar
          tabs={tabs}
          activeTab={activeTab}
          onChange={(id) => setActiveTab(id as TabId)}
        />
      </div>

      {activeTab === 'photos' && <PhotosTab records={records} isLoading={isLoading} />}
      {activeTab === 'defects' && <DefectsTab />}
      {activeTab === 'turbines' && <TurbinesTab />}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// Tab 1 — Inspection photos
// ═══════════════════════════════════════════════════════════════════════════
