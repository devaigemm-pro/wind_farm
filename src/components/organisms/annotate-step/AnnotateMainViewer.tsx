import type { AnnotateVM } from './useAnnotateStep';
import { AnnotateImageToolbar } from './AnnotateImageToolbar';
import { AnnotateCanvas } from './AnnotateCanvas';
import { AnnotationPopover } from './AnnotationPopover';

export function AnnotateMainViewer({ vm }: { vm: AnnotateVM }) {
  return (
    <>
    {/* ═══ MAIN VIEWER ═══ */}
    <div className="annotate-viewer" style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'auto', position: 'relative' }}>
      <AnnotateImageToolbar vm={vm} />
      <AnnotateCanvas vm={vm} />
      <AnnotationPopover vm={vm} />
    </div>
    </>
  );
}
