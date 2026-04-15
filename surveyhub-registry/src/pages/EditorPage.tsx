import React, { useEffect, useState, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useSubmissions } from '@/contexts/SubmissionContext';
import { ChangeKind, SubmissionPayload } from '@/types/submission';
import { RightsEvent, RightsEventKind } from '@/types/rights';
import { DocRef } from '@/types/document';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Save, Send, ArrowLeft, RotateCcw, Check, Upload, GitBranch, History } from 'lucide-react';
import StatusBadge from '@/components/shared/StatusBadge';
import WizardStepper from '@/components/editor/WizardStepper';
import ParcelStep from '@/components/editor/steps/ParcelStep';
import BuildingsStep from '@/components/editor/steps/BuildingsStep';
import FloorsStep from '@/components/editor/steps/FloorsStep';
import ComponentsStep from '@/components/editor/steps/ComponentsStep';
import RightsStep from '@/components/editor/steps/RightsStep';
import ReviewStep from '@/components/editor/steps/ReviewStep';
import InspectorPanel from '@/components/editor/InspectorPanel';
import JsonPanel from '@/components/editor/JsonPanel';
import Viewer3D from '@/components/viewer/Viewer3D';
import RevisionInfoBanner from '@/components/revision/RevisionInfoBanner';
import RevisionHistoryPanel from '@/components/revision/RevisionHistoryPanel';
import CreateRevisionModal from '@/components/revision/CreateRevisionModal';
import { toast } from 'sonner';
import { isSubmissionLocked, isSubmissionEditable } from '@/lib/revisions';

const STEPS = [
  { id: 1, label: 'Parcel', description: 'Define parcel and anchors' },
  { id: 2, label: 'Buildings', description: 'Add buildings to parcel' },
  { id: 3, label: 'Floors', description: 'Define floor levels' },
  { id: 4, label: 'Components', description: 'Add floor components' },
  { id: 5, label: 'Rights / Claims', description: 'Define ownership & claims' },
  { id: 6, label: 'Review & Submit', description: 'Validate and submit' },
];

const EditorPage: React.FC = () => {
  const { submissionId } = useParams<{ submissionId: string }>();
  const navigate = useNavigate();
  const {
    currentSubmission,
    loadSubmission,
    saveDraft,
    submitSubmission,
    returnSubmission,
    approveSubmission,
    updateCurrentSubmission,
    createRevision,
    submissions,
  } = useSubmissions();

  const [currentStep, setCurrentStep] = useState(1);
  const [showViewer, setShowViewer] = useState(false);
  const [showJson, setShowJson] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [selectedEntity, setSelectedEntity] = useState<any>(null);
  const [showRevisionModal, setShowRevisionModal] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (submissionId && (!currentSubmission || currentSubmission.meta.submission_id !== submissionId)) {
      loadSubmission(submissionId);
    }
  }, [submissionId, currentSubmission, loadSubmission]);

  if (!currentSubmission) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-muted-foreground">Loading submission...</p>
      </div>
    );
  }

  const isLocked = isSubmissionLocked(currentSubmission);
  const isEditable = isSubmissionEditable(currentSubmission);
  const revisionNumber = currentSubmission.meta.revision_number ?? 1;

  const handleSaveDraft = async () => {
    if (isLocked) {
      toast.error('Locked record cannot be saved');
      return;
    }
    await saveDraft();
    toast.success('Draft saved successfully');
  };

  const handleSubmit = async (changeKind?: ChangeKind, changeNote?: string) => {
    if (isLocked) {
      toast.error('Locked record cannot be submitted');
      return;
    }
    await submitSubmission(changeKind && changeNote ? { change_kind: changeKind, change_note: changeNote } : undefined);
    toast.success('Submission submitted for review');
    navigate('/app/submissions');
  };

  // Find parent submission for revision context
  const parentSubmission = useMemo(() => {
    if (!currentSubmission?.meta.parent_submission_id) return null;
    return submissions.find(s => s.meta.submission_id === currentSubmission.meta.parent_submission_id) ?? null;
  }, [currentSubmission?.meta.parent_submission_id, submissions]);

  const handleSimulateReturn = async () => {
    await returnSubmission('Please review the parcel boundaries and resubmit.');
    toast.info('Submission returned with comments');
  };

  const handleSimulateApprove = async () => {
    await approveSubmission();
    toast.success('Submission approved!');
  };

  const handleImportClick = () => {
    if (isLocked) {
      toast.error('Locked record cannot be modified');
      return;
    }
    fileInputRef.current?.click();
  };

  const handleImportJson = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const importedData = JSON.parse(content) as Partial<SubmissionPayload>;

        // Preserve the current submission's meta info (id, created_by) but update content
        const synthesizeRightsEvents = (data: Partial<SubmissionPayload>): RightsEvent[] => {
          if (data.rights_events && data.rights_events.length > 0) return data.rights_events;
          if (!data.claims || data.claims.length === 0) return [];

          return (data.claims || []).map((claim: any) => {
            let kind: RightsEventKind = 'ADD_OWNERSHIP';
            let payload: any = {};

            switch (claim.kind) {
              case 'OWNERSHIP':
                kind = 'ADD_OWNERSHIP';
                payload = { holder: claim.holder, share: claim.share };
                break;
              case 'LEASE':
                kind = 'ADD_LEASE';
                payload = { lessor: claim.holder, lessee: claim.tenant, start_date: claim.active.from, end_date: claim.active.to, rent_amount: claim.rent_amount };
                break;
              case 'OCCUPANCY':
                kind = 'ADD_OCCUPANCY';
                payload = { occupant: claim.tenant || claim.holder };
                break;
              case 'DISPUTE':
                kind = 'OPEN_DISPUTE';
                payload = { claimant: claim.holder, respondent: claim.tenant, nature: claim.nature || 'Legacy property dispute', case_no: claim.case_no };
                break;
              case 'MORTGAGE':
                kind = 'ADD_MORTGAGE';
                payload = { mortgagor: claim.holder, mortgagee: claim.tenant, principal: claim.principal };
                break;
              case 'EASEMENT':
                kind = 'ADD_EASEMENT';
                payload = { beneficiary: claim.holder, nature: claim.nature || 'Easement' };
                break;
            }

            return {
              event_id: `evt_legacy_${claim.claim_id}`,
              kind,
              ts: claim.active.from + "T00:00:00.000Z",
              target: { level: (claim.target.kind || 'unit').toUpperCase() as any, id: claim.target.id },
              payload,
              docs: (claim.docs || []).map((d: any) => typeof d === 'string' ? { id: d, name: d, type: 'other' as any } : d),
              origin: 'APPROVED_BASELINE',
              created_at: new Date().toISOString(),
              created_by: 'system_import'
            };
          });
        };


        const migrateDocs = (docs: any[]): DocRef[] => {
          return (docs || []).map(d => typeof d === 'string' ? { id: d, name: d, type: 'other' as any } : d);
        };

        const importedParcel = importedData.parcel || currentSubmission.parcel;
        const migratedParcel = {
          ...importedParcel,
          docs: migrateDocs(importedParcel.docs)
        };

        const updatedSubmission: Partial<SubmissionPayload> = {
          parcel: migratedParcel,
          buildings: (importedData.buildings || currentSubmission.buildings).map(b => ({ ...b, docs: migrateDocs(b.docs) })),
          floors: (importedData.floors || currentSubmission.floors).map(f => ({ ...f, docs: migrateDocs(f.docs) })),
          components: (importedData.components || currentSubmission.components).map(c => ({ ...c, docs: migrateDocs(c.docs) })),
          claims: importedData.claims || currentSubmission.claims,
          rights_events: synthesizeRightsEvents(importedData),
          topology_events: importedData.topology_events || currentSubmission.topology_events,
          geometry_store: importedData.geometry_store || currentSubmission.geometry_store,
          documents: importedData.documents || currentSubmission.documents,
          documents_index: importedData.documents_index || currentSubmission.documents_index || {},
        };

        if (importedData.meta) {
          updatedSubmission.meta = {
            ...currentSubmission.meta,
            schema_version: importedData.meta.schema_version || currentSubmission.meta.schema_version,
          };
        }

        updateCurrentSubmission(updatedSubmission);
        toast.success('JSON imported and migrated!');

      } catch (error) {
        toast.error('Failed to parse JSON file.');
        console.error('Import error:', error);
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const handleCreateRevision = async (changeKind: ChangeKind, changeNote: string) => {
    const newId = await createRevision(currentSubmission.meta.submission_id, changeKind, changeNote);
    setShowRevisionModal(false);

    if (newId) {
      navigate(`/app/editor/${newId}`);
    }
  };

  const renderStep = () => {
    const stepProps = {
      submission: currentSubmission,
      onUpdate: updateCurrentSubmission,
      isEditable,
      setSelectedEntity
    };

    switch (currentStep) {
      case 1: return <ParcelStep {...stepProps} />;
      case 2: return <BuildingsStep {...stepProps} />;
      case 3: return <FloorsStep {...stepProps} />;
      case 4: return <ComponentsStep {...stepProps} />;
      case 5: return <RightsStep {...stepProps} />;
      case 6: return <ReviewStep {...stepProps} onSubmit={handleSubmit} parentSubmission={parentSubmission} />;
      default: return null;
    }
  };

  return (
    <div className="h-full flex flex-col">
      <div className="h-12 border-b border-[hsl(var(--panel-border))] bg-[hsl(var(--panel-header))] flex items-center justify-between px-4 flex-shrink-0">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={() => navigate('/app/submissions')}>
            <ArrowLeft className="w-4 h-4 mr-1" />
            Back
          </Button>
          <div className="h-6 w-px bg-border" />
          <span className="font-semibold text-sm uppercase tracking-wide truncate max-w-[200px]">
            {currentSubmission.parcel.name || 'Untitled Submission'}
          </span>
          <StatusBadge status={currentSubmission.meta.status} size="sm" />
          {revisionNumber > 1 && (
            <Badge variant="outline" className="font-mono text-xs">Rev. #{revisionNumber}</Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => { setShowHistory(!showHistory); if (!showHistory) setShowJson(false); }}>
            <History className="w-4 h-4 mr-1" /> History
          </Button>
          <Button variant="outline" size="sm" onClick={() => { setShowJson(!showJson); if (!showJson) setShowHistory(false); }}>
            {showJson ? 'Hide' : 'Show'} JSON
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowViewer(!showViewer)}>
            {showViewer ? 'Hide' : 'Show'} 3D View
          </Button>
          {isEditable && (
            <>
              <input type="file" ref={fileInputRef} onChange={handleImportJson} accept=".json,application/json" className="hidden" />
              <Button variant="outline" size="sm" onClick={handleImportClick}>
                <Upload className="w-4 h-4 mr-1" /> Import JSON
              </Button>
              <Button variant="outline" size="sm" onClick={handleSaveDraft}>
                <Save className="w-4 h-4 mr-1" /> Save Draft
              </Button>
            </>
          )}
          {currentSubmission.meta.status === 'SUBMITTED' && (
            <>
              <Button variant="outline" size="sm" onClick={handleSimulateReturn}>
                <RotateCcw className="w-4 h-4 mr-1" /> Return
              </Button>
              <Button size="sm" onClick={handleSimulateApprove}>
                <Check className="w-4 h-4 mr-1" /> Approve
              </Button>
            </>
          )}
          {currentSubmission.meta.status === 'APPROVED' && (
            <Button size="sm" onClick={() => setShowRevisionModal(true)}>
              <GitBranch className="w-4 h-4 mr-1" /> Create Revision
            </Button>
          )}
        </div>
      </div>

      <RevisionInfoBanner submission={currentSubmission} onCreateRevision={() => setShowRevisionModal(true)} />

      <div className="flex-1 flex overflow-hidden">
        <div className="wizard-nav flex-shrink-0 overflow-y-auto custom-scrollbar">
          <WizardStepper steps={STEPS} currentStep={currentStep} onStepChange={setCurrentStep} />
        </div>

        <div className="wizard-content flex-1 overflow-y-auto custom-scrollbar">
          {showViewer ? (
            <div className="h-full"><Viewer3D submission={currentSubmission} onSelect={setSelectedEntity} /></div>
          ) : (
            renderStep()
          )}
        </div>

        <div className="wizard-inspector flex-shrink-0 overflow-y-auto custom-scrollbar">
          {showHistory ? (
            <div className="p-4"><RevisionHistoryPanel currentSubmission={currentSubmission} allSubmissions={submissions} onClose={() => setShowHistory(false)} /></div>
          ) : showJson ? (
            <JsonPanel submission={currentSubmission} />
          ) : (
            <InspectorPanel submission={currentSubmission} selectedEntity={selectedEntity} />
          )}
        </div>
      </div>

      <CreateRevisionModal open={showRevisionModal} onOpenChange={setShowRevisionModal} onConfirm={handleCreateRevision} parentSubmission={currentSubmission} />
    </div>
  );
};

export default EditorPage;
