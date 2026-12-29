import { containerStyle } from './AnnotateStep.styles';
import { useAnnotateStep, type AnnotateStepProps } from './annotate-step/useAnnotateStep';
import { AnnotateSidebar, AnnotateMainViewer, AnnotateRightPanel, BladeConfirmModal } from './annotate-step/views';

export type { AnnotateStepProps } from './annotate-step/useAnnotateStep';

export function AnnotateStep(props: AnnotateStepProps) {
  const vm = useAnnotateStep(props);
  if (vm.isLoading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', padding: 48 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: '50%', border: '3px solid #eee', borderTopColor: '#5A8F5A', animation: 'spin 1s linear infinite' }} />
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          <span style={{ fontSize: 13, color: '#888' }}>Loading...</span>
        </div>
      </div>
    );
  }
  return (
    <div style={containerStyle}>
      <AnnotateSidebar vm={vm} />
      <AnnotateMainViewer vm={vm} />
      <AnnotateRightPanel vm={vm} />
      <BladeConfirmModal vm={vm} />
    </div>
  );
}
