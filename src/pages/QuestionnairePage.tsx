import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  Loader2,
  PenLine,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  createDraftDanceCard,
  getOwnDanceCard,
  isMockMode,
  saveDraftDanceCard,
  updateActiveDanceCard,
  uploadPortfolioImageToSupabase,
  uploadProfilePhotoToSupabase,
} from '../lib/supabaseService.ts';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { CompletionRing, StatusBadge } from '../components/BrandMark.tsx';
import { DanceCardTemplate } from '../components/DanceCardTemplate.tsx';
import { ColorPalettePicker } from '../components/ColorPalettePicker.tsx';
import { SafeImage } from '../components/SafeImage.tsx';
import {
  loadSavedPalette,
  sanitizePalette,
  savePaletteToLocalStorage,
} from '../lib/colorPalette.ts';
import {
  calculateCompletion,
  type CardColorPalette,
  type ContactSphereEntry,
  type DanceCardRecord,
  type PortfolioItem,
} from '../shared/types.ts';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

const STEPS = [
  { id: 1, label: 'Personal', title: 'Personal & Business', subtitle: 'Photo, story, company & interests' },
  { id: 2, label: 'GAINS', title: 'Professional Profile', subtitle: 'GAINS, skills & top customers' },
  { id: 3, label: 'Networking', title: 'BNI Networking', subtitle: 'Contact sphere, asks & contact info' },
];

export function QuestionnairePage() {
  const { id } = useParams<{ id: string }>();
  const { member } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [mobileView, setMobileView] = useState<'form' | 'preview'>('form');
  const [card, setCard] = useState<DanceCardRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [localPhotoPreview, setLocalPhotoPreview] = useState<string | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [photoStatusText, setPhotoStatusText] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState('');
  const [regenerating, setRegenerating] = useState(false);
  const [regenerateMessage, setRegenerateMessage] = useState('');

  const [newSkill, setNewSkill] = useState('');
  const [newStrength, setNewStrength] = useState('');
  const [newCustomer, setNewCustomer] = useState('');
  const [newSphereCategory, setNewSphereCategory] = useState('');
  const [newSphereName, setNewSphereName] = useState('');
  const [newStatValue, setNewStatValue] = useState('');
  const [newStatLabel, setNewStatLabel] = useState('');
  const [newServiceTitle, setNewServiceTitle] = useState('');
  const [newServiceDesc, setNewServiceDesc] = useState('');
  const [newProjectTitle, setNewProjectTitle] = useState('');
  const [newProjectCategory, setNewProjectCategory] = useState('');
  const [newProjectUrl, setNewProjectUrl] = useState('');
  const [newProjectImage, setNewProjectImage] = useState<string | null>(null);
  const [uploadingWorkImg, setUploadingWorkImg] = useState(false);
  const [workImgError, setWorkImgError] = useState('');
  const [newTrigger, setNewTrigger] = useState('');
  const [newInterestTag, setNewInterestTag] = useState('');
  const [palette, setPalette] = useState<CardColorPalette>(() => loadSavedPalette());

  const isHydratedRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const saveSeqRef = useRef(0);
  const latestCardRef = useRef<DanceCardRecord | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!member) return;
      try {
        let loadedCard: DanceCardRecord;
        if (id && id !== 'new') {
          loadedCard = await getOwnDanceCard(id, member.id, member);
        } else {
          loadedCard = await createDraftDanceCard(member);
          navigate(`/dashboard/dance-card/edit/${loadedCard.id}`, { replace: true });
        }

        const net = {
          ...loadedCard.networkingInformation,
          contactMobile: loadedCard.networkingInformation?.contactMobile || member.mobile || '',
          contactEmail: loadedCard.networkingInformation?.contactEmail || member.email || '',
          contactSphere: loadedCard.networkingInformation?.contactSphere || [],
        };
        const prof = {
          ...loadedCard.professionalProfile,
          skills: loadedCard.professionalProfile?.skills || [],
          strengths: loadedCard.professionalProfile?.strengths || [],
          topCustomers: loadedCard.professionalProfile?.topCustomers || [],
        };

        const normalized: DanceCardRecord = {
          ...loadedCard,
          networkingInformation: net,
          professionalProfile: prof,
        };
        if (active) {
          setCard(normalized);
          latestCardRef.current = normalized;
          isHydratedRef.current = true;
          const storedPalette = normalized.personalInformation?.colorPalette;
          if (storedPalette) setPalette(sanitizePalette(storedPalette));
        }
      } catch (err) {
        if (active) {
          const msg = err instanceof Error ? err.message : 'Unable to load questionnaire.';
          setLoadError(msg);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [id, member, navigate]);

  const buildPayload = (c: DanceCardRecord) => ({
    profilePhotoAssetId: c.profilePhotoAssetId,
    profilePhotoUrl: c.profilePhotoUrl,
    personalInformation: c.personalInformation,
    businessInformation: c.businessInformation,
    familyInformation: c.familyInformation,
    personalInterests: c.personalInterests,
    professionalProfile: c.professionalProfile,
    networkingInformation: c.networkingInformation,
  });

  const persistDraft = useCallback(
    async (targetCard: DanceCardRecord) => {
      if (!member || targetCard.status === 'active') return;
      const seq = ++saveSeqRef.current;
      setSaveState('saving');
      setSaveError('');
      try {
        const saved = await saveDraftDanceCard(
          targetCard.id,
          member.id,
          buildPayload(targetCard),
          member,
        );
        if (seq === saveSeqRef.current) {
          setSaveState('saved');
          setCard((prev) =>
            prev
              ? { ...prev, completionPercent: saved.completionPercent, updatedAt: saved.updatedAt }
              : prev,
          );
        }
      } catch (err) {
        if (seq === saveSeqRef.current) {
          setSaveState('error');
          setSaveError(
            err instanceof Error ? err.message : 'Auto-save failed. Check your connection.',
          );
        }
      }
    },
    [member],
  );

  const updateCardState = useCallback(
    (updater: (prev: DanceCardRecord) => DanceCardRecord) => {
      setCard((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        const completionPercent = calculateCompletion(next);
        const updated = { ...next, completionPercent };
        latestCardRef.current = updated;

        if (isHydratedRef.current && updated.status !== 'active') {
          if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = window.setTimeout(() => {
            if (latestCardRef.current) {
              void persistDraft(latestCardRef.current);
            }
          }, 700);
        }
        return updated;
      });
    },
    [persistDraft],
  );

  const readAndOptimizeImage = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read the selected image file.'));
      reader.onload = () => {
        const rawDataUrl = String(reader.result);
        if (file.size <= 1.2 * 1024 * 1024) {
          resolve(rawDataUrl);
          return;
        }
        const img = new Image();
        img.onerror = () => resolve(rawDataUrl);
        img.onload = () => {
          const maxDim = 1200;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawDataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const outputMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          const compressed = canvas.toDataURL(outputMime, 0.86);
          resolve(compressed);
        };
        img.src = rawDataUrl;
      };
      reader.readAsDataURL(file);
    });

  const dataUrlToBlob = (
    dataUrl: string,
    fallbackMime: string,
  ): { blob: Blob; mimeType: string } => {
    const parts = dataUrl.split(',');
    const mimeMatch = /data:([^;]+);base64/.exec(parts[0] || '');
    const mimeType = mimeMatch?.[1] || fallbackMime || 'image/jpeg';
    const binary = atob(parts[1] || '');
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { blob: new Blob([bytes], { type: mimeType }), mimeType };
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !card || !member) return;
    setPhotoError('');
    setPhotoStatusText(null);

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setPhotoError('Please select a valid PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setPhotoError('Please select an image smaller than 6 MB.');
      return;
    }

    setSelectedFileName(file.name);
    setUploadingPhoto(true);
    setUploadProgress(15);

    try {
      const preparedDataUrl = await readAndOptimizeImage(file);
      setLocalPhotoPreview(preparedDataUrl);
      setUploadProgress(45);

      const { blob, mimeType } = dataUrlToBlob(preparedDataUrl, file.type);
      const uploaded = await uploadProfilePhotoToSupabase(
        member.id,
        card.id,
        blob,
        mimeType,
        card.profilePhotoUrl,
      );

      setUploadProgress(100);
      setLocalPhotoPreview(null);
      setPhotoStatusText(
        isMockMode()
          ? 'Uploaded & saved locally for this demo.'
          : 'Uploaded & saved to Supabase Storage.',
      );
      setCard((prev) => {
        if (!prev) return prev;
        const next: DanceCardRecord = {
          ...prev,
          profilePhotoAssetId: null,
          profilePhotoUrl: uploaded.publicUrl,
        };
        const completionPercent = calculateCompletion(next);
        const updated = { ...next, completionPercent };
        latestCardRef.current = updated;
        return updated;
      });
      setSaveState('saved');
    } catch (err) {
      setLocalPhotoPreview(null);
      setUploadProgress(0);
      setPhotoError(
        err instanceof Error ? err.message : 'Photo upload failed. Your previous photo was kept.',
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleGoToPreview = async () => {
    if (!card) return;
    if (!card.profilePhotoUrl) {
      setStep(1);
      setMobileView('form');
      setPhotoError('Please upload your profile photograph before previewing your Dance Card.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (card.status !== 'active') {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      await persistDraft(card);
    }
    navigate(`/dashboard/dance-card/preview/${card.id}`);
  };

  const handleRegenerate = async () => {
    if (!card || !member) return;
    setRegenerateMessage('');
    setSaveError('');
    if (!card.profilePhotoUrl) {
      setStep(1);
      setMobileView('form');
      setPhotoError('A profile photograph is required.');
      return;
    }
    setRegenerating(true);
    try {
      const updated = await updateActiveDanceCard(
        card.id,
        member.id,
        card.editCount,
        buildPayload(card),
        member,
      );
      setCard((prev) =>
        prev
          ? {
              ...prev,
              ...updated,
              domain: prev.domain,
              owner: prev.owner,
            }
          : prev,
      );
      setRegenerateMessage(
        'Published Dance Card updated. Your live link and subdomain remain unchanged.',
      );
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Update failed. Please try again.');
    } finally {
      setRegenerating(false);
    }
  };

  const addListItem = (
    field: 'skills' | 'strengths' | 'topCustomers',
    raw: string,
    clear: () => void,
  ) => {
    const val = raw.trim();
    if (!val) return;
    updateCardState((prev) => {
      const existing = prev.professionalProfile?.[field] || [];
      return {
        ...prev,
        professionalProfile: {
          ...prev.professionalProfile,
          [field]: [...existing, val],
        },
      };
    });
    clear();
  };

  const removeListItem = (field: 'skills' | 'strengths' | 'topCustomers', idx: number) => {
    updateCardState((prev) => {
      const existing = prev.professionalProfile?.[field] || [];
      return {
        ...prev,
        professionalProfile: {
          ...prev.professionalProfile,
          [field]: existing.filter((_, i) => i !== idx),
        },
      };
    });
  };

  const addContactSphere = () => {
    const category = newSphereCategory.trim();
    if (!category) return;
    const entry: ContactSphereEntry = { category, name: newSphereName.trim() || undefined };
    updateCardState((prev) => ({
      ...prev,
      networkingInformation: {
        ...prev.networkingInformation,
        contactSphere: [...(prev.networkingInformation?.contactSphere || []), entry],
      },
    }));
    setNewSphereCategory('');
    setNewSphereName('');
  };

  const removeContactSphere = (idx: number) => {
    updateCardState((prev) => ({
      ...prev,
      networkingInformation: {
        ...prev.networkingInformation,
        contactSphere: (prev.networkingInformation?.contactSphere || []).filter(
          (_, i) => i !== idx,
        ),
      },
    }));
  };

  const addJourneyStat = () => {
    const value = newStatValue.trim();
    const label = newStatLabel.trim();
    if (!value || !label) return;
    updateCardState((prev) => ({
      ...prev,
      professionalProfile: {
        ...prev.professionalProfile,
        journeyStats: [...(prev.professionalProfile?.journeyStats || []).slice(0, 3), { value, label }],
      },
    }));
    setNewStatValue('');
    setNewStatLabel('');
  };

  const removeJourneyStat = (idx: number) => {
    updateCardState((prev) => ({
      ...prev,
      professionalProfile: {
        ...prev.professionalProfile,
        journeyStats: (prev.professionalProfile?.journeyStats || []).filter((_, i) => i !== idx),
      },
    }));
  };

  const addService = () => {
    const title = newServiceTitle.trim();
    if (!title) return;
    updateCardState((prev) => ({
      ...prev,
      professionalProfile: {
        ...prev.professionalProfile,
        services: [
          ...(prev.professionalProfile?.services || []),
          { title, description: newServiceDesc.trim() || undefined },
        ],
      },
    }));
    setNewServiceTitle('');
    setNewServiceDesc('');
  };

  const removeService = (idx: number) => {
    updateCardState((prev) => ({
      ...prev,
      professionalProfile: {
        ...prev.professionalProfile,
        services: (prev.professionalProfile?.services || []).filter((_, i) => i !== idx),
      },
    }));
  };

  const handleWorkImageUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    replaceProjectId?: string,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !card || !member) return;
    setWorkImgError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setWorkImgError('Please select a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setWorkImgError('Please select an image smaller than 6 MB.');
      return;
    }
    setUploadingWorkImg(true);
    try {
      const prepared = await readAndOptimizeImage(file);
      const { blob, mimeType } = dataUrlToBlob(prepared, file.type);
      const uploaded = await uploadPortfolioImageToSupabase(member.id, card.id, blob, mimeType);
      if (replaceProjectId) {
        updateCardState((prev) => ({
          ...prev,
          professionalProfile: {
            ...prev.professionalProfile,
            portfolio: (prev.professionalProfile?.portfolio || []).map((item) =>
              item.id === replaceProjectId ? { ...item, imageUrl: uploaded.publicUrl } : item,
            ),
          },
        }));
      } else {
        setNewProjectImage(uploaded.publicUrl);
      }
    } catch (err) {
      setWorkImgError(err instanceof Error ? err.message : 'Could not upload project image.');
    } finally {
      setUploadingWorkImg(false);
    }
  };

  const addPortfolioItem = () => {
    const title = newProjectTitle.trim();
    if (!title) return;
    const item: PortfolioItem = {
      id: `work-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      category: newProjectCategory.trim() || undefined,
      url: newProjectUrl.trim() || undefined,
      linkLabel: 'View project',
      imageUrl: newProjectImage,
    };
    updateCardState((prev) => ({
      ...prev,
      professionalProfile: {
        ...prev.professionalProfile,
        portfolio: [...(prev.professionalProfile?.portfolio || []), item],
      },
    }));
    setNewProjectTitle('');
    setNewProjectCategory('');
    setNewProjectUrl('');
    setNewProjectImage(null);
  };

  const removePortfolioItem = (projectId: string) => {
    updateCardState((prev) => ({
      ...prev,
      professionalProfile: {
        ...prev.professionalProfile,
        portfolio: (prev.professionalProfile?.portfolio || []).filter((p) => p.id !== projectId),
      },
    }));
  };

  const addReferralTrigger = () => {
    const val = newTrigger.trim();
    if (!val) return;
    updateCardState((prev) => ({
      ...prev,
      networkingInformation: {
        ...prev.networkingInformation,
        referralTriggers: [...(prev.networkingInformation?.referralTriggers || []), val],
      },
    }));
    setNewTrigger('');
  };

  const removeReferralTrigger = (idx: number) => {
    updateCardState((prev) => ({
      ...prev,
      networkingInformation: {
        ...prev.networkingInformation,
        referralTriggers: (prev.networkingInformation?.referralTriggers || []).filter((_, i) => i !== idx),
      },
    }));
  };

  const addInterestTag = () => {
    const val = newInterestTag.trim();
    if (!val) return;
    updateCardState((prev) => ({
      ...prev,
      personalInterests: {
        ...prev.personalInterests,
        interestsTags: [...(prev.personalInterests?.interestsTags || []), val],
      },
    }));
    setNewInterestTag('');
  };

  const removeInterestTag = (idx: number) => {
    updateCardState((prev) => ({
      ...prev,
      personalInterests: {
        ...prev.personalInterests,
        interestsTags: (prev.personalInterests?.interestsTags || []).filter((_, i) => i !== idx),
      },
    }));
  };

  const livePreviewCard = useMemo(() => {
    if (!card) return null;
    return {
      ...card,
      profilePhotoUrl: localPhotoPreview || card.profilePhotoUrl,
    };
  }, [card, localPhotoPreview]);

  if (loading) {
    return (
      <DashboardLayout title="Dance Card Studio" breadcrumb="Dashboard / Editor" wide>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-4">
            <div className="h-24 animate-pulse rounded-2xl bg-black/[0.05]" />
            <div className="h-[480px] animate-pulse rounded-3xl bg-black/[0.05]" />
          </div>
          <div className="hidden lg:block lg:col-span-5">
            <div className="h-[600px] animate-pulse rounded-3xl bg-black/[0.05]" />
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (loadError || !card || !livePreviewCard) {
    return (
      <DashboardLayout title="Dance Card Studio" breadcrumb="Dashboard / Editor">
        <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-6 text-sm text-[#991B1B]">
          {loadError || 'Unable to load Dance Card.'}
          <div className="mt-4">
            <Link to="/dashboard" className="font-semibold underline">
              Back to Workspace
            </Link>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  const isActiveCard = card.status === 'active';

  const goToStep = (nextStep: number) => {
    setStep(nextStep);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <DashboardLayout
      title={isActiveCard ? 'Edit Published Card' : 'Dance Card Studio'}
      breadcrumb={`Editor / Step ${step} of 3`}
      wide
      actions={
        <div className="flex items-center gap-3">
          {!isActiveCard ? (
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[#71717A] whitespace-nowrap">
              {saveState === 'saving' && (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B91C1C]" />
                  Saving draft...
                </>
              )}
              {saveState === 'saved' && (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Saved
                </>
              )}
              {saveState === 'error' && <span className="text-[#B91C1C]">Save failed</span>}
            </span>
          ) : (
            <span className="hidden sm:inline-flex">
              <StatusBadge status="active" labelOverride="Unlimited Edits" />
            </span>
          )}
          <button
            type="button"
            onClick={isActiveCard ? handleRegenerate : handleGoToPreview}
            disabled={regenerating}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-lg bg-[#B91C1C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#991B1B] disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            {regenerating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {isActiveCard ? 'Update Live' : 'Full Preview'}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      }
    >
      {/* Mobile Sticky Segmented Toggle: Edit | Live Preview (>=44px tap targets) */}
      <div className="mb-4 lg:hidden sticky top-16 z-20 -mx-1 px-1 py-1 bg-[#FAFAFA]/90 backdrop-blur-md">
        <div className="glass-bar-white grid grid-cols-2 rounded-2xl p-1 gap-1">
          <button
            type="button"
            onClick={() => setMobileView('form')}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              mobileView === 'form'
                ? 'bg-[#0B0D10] text-white shadow-sm'
                : 'text-[#525866] hover:text-[#0B0D10]'
            }`}
          >
            <PenLine className="h-3.5 w-3.5" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => setMobileView('preview')}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              mobileView === 'preview'
                ? 'bg-[#B91C1C] text-white shadow-sm'
                : 'text-[#525866] hover:text-[#0B0D10]'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Live Preview
          </button>
        </div>
      </div>

      {/* Clean Desktop Split-Screen Layout */}
      <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-12">
        {/* LEFT PANE: Form Steps */}
        <div
          className={`lg:col-span-7 space-y-5 ${
            mobileView === 'preview' ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* Step Header & Completion */}
          <section className="surface-card rounded-2xl p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4 min-w-0">
                <CompletionRing percent={card.completionPercent} size={58} strokeWidth={5} />
                <div className="min-w-0">
                  <div className="text-sm font-bold tracking-[-0.015em] text-[#0B0D10]">
                    {STEPS[step - 1].title}
                  </div>
                  <div className="text-xs text-[#71717A]">
                    Step {step} of 3 · {STEPS[step - 1].subtitle}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 rounded-xl bg-[#F4F4F5] p-1 shrink-0">
                {STEPS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => goToStep(s.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-200 whitespace-nowrap cursor-pointer ${
                      step === s.id
                        ? 'bg-[#0B0D10] text-white shadow-xs'
                        : 'text-[#525866] hover:text-[#0B0D10]'
                    }`}
                  >
                    <span className="font-mono text-[10.5px] opacity-70 mr-1">{s.id}</span>
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Thin progress bar */}
            <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-black/[0.06]">
              <div
                className="h-full rounded-full bg-[#B91C1C]"
                style={{
                  width: `${(step / 3) * 100}%`,
                  transition: 'width 420ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              />
            </div>
          </section>

          {isActiveCard && (
            <div className="rounded-2xl border border-black/[0.08] bg-white px-4 py-3 text-xs text-[#525866]">
              Changes preview live on the right. Click{' '}
              <span className="font-semibold text-[#0B0D10]">Update &amp; Regenerate</span> whenever
              you’re ready to publish—your locked subdomain stays unchanged.
            </div>
          )}

          {saveError && (
            <div className="flex items-center gap-2 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#991B1B]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {saveError}
            </div>
          )}

          {regenerateMessage && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 animate-step-in">
              <span className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0" />
                {regenerateMessage}
              </span>
              {card.domain?.subdomain && (
                <Link
                  to={`/card/${card.domain.subdomain}`}
                  className="font-semibold underline whitespace-nowrap"
                >
                  View Live Card
                </Link>
              )}
            </div>
          )}

          {/* Animated Step Form Body */}
          <div
            key={step}
            className="animate-step-in surface-card rounded-3xl p-6 sm:p-8 space-y-8"
          >
            {step === 1 && (
              <>
                {/* Profile Photo Upload */}
                <section>
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#0B0D10]">
                      Profile Photograph <span className="text-[#B91C1C]">*</span>
                    </h2>
                    <span className="text-[11px] font-medium text-[#71717A]">PNG / JPG · max 6 MB</span>
                  </div>
                  <p className="mt-1 text-xs text-[#71717A]">
                    Updates instantly inside your live Dance Card preview.
                  </p>

                  <div className="mt-4 flex flex-col sm:flex-row sm:items-center gap-5">
                    <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl ring-1 ring-black/10 bg-[#F4F4F5]">
                      <SafeImage
                        src={localPhotoPreview || card.profilePhotoUrl}
                        alt="Profile photograph"
                        fallbackName={member?.fullName || 'BNI'}
                        className="h-full w-full object-cover object-top text-2xl"
                      />
                      {uploadingPhoto && (
                        <div className="absolute inset-0 flex items-center justify-center bg-[#0B0D10]/50 text-white">
                          <Loader2 className="h-5 w-5 animate-spin" />
                        </div>
                      )}
                    </div>
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="btn-tactile inline-flex cursor-pointer items-center gap-2 rounded-xl border border-black/[0.12] bg-white px-4 py-2.5 text-xs font-semibold text-[#0B0D10] hover:bg-[#FAFAFA]">
                          {uploadingPhoto ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Upload className="h-4 w-4" />
                          )}
                          {uploadingPhoto
                            ? 'Uploading...'
                            : localPhotoPreview || card.profilePhotoUrl
                              ? 'Replace Photo'
                              : 'Upload Photo'}
                          <input
                            type="file"
                            accept="image/png,image/jpeg"
                            onChange={handlePhotoUpload}
                            disabled={uploadingPhoto}
                            className="hidden"
                          />
                        </label>
                        {selectedFileName && (
                          <span className="text-xs text-[#71717A] truncate max-w-[200px]">
                            {selectedFileName}
                          </span>
                        )}
                      </div>

                      {uploadingPhoto && (
                        <div className="w-56 overflow-hidden rounded-full bg-black/[0.08] h-1.5">
                          <div
                            className="h-full bg-[#B91C1C] transition-all duration-200"
                            style={{ width: `${uploadProgress}%` }}
                          />
                        </div>
                      )}

                      {photoStatusText && !photoError && !uploadingPhoto && (
                        <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <Check className="h-3.5 w-3.5" />
                          {photoStatusText}
                        </p>
                      )}

                      {photoError && (
                        <p
                          className="flex items-center gap-1.5 text-xs font-medium text-[#B91C1C]"
                          role="alert"
                        >
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          {photoError}
                        </p>
                      )}
                    </div>
                  </div>
                </section>

                {/* Personal Introduction & Hero Tagline */}
                <section className="border-t border-black/[0.06] pt-7 space-y-4">
                  <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#0B0D10]">
                    Personal Introduction
                  </h2>
                  <div>
                    <label className="block text-xs font-semibold text-[#3F3F46]">
                      Hero Tagline (shown under your name)
                    </label>
                    <input
                      type="text"
                      value={card.personalInformation?.tagline || ''}
                      onChange={(e) =>
                        updateCardState((prev) => ({
                          ...prev,
                          personalInformation: {
                            ...prev.personalInformation,
                            tagline: e.target.value,
                          },
                        }))
                      }
                      placeholder="Your go-to partner for branding, design & everything in between."
                      className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#3F3F46]">
                      Brief Introduction / Professional Journey
                    </label>
                    <textarea
                      rows={3}
                      value={card.personalInformation?.introduction || ''}
                      onChange={(e) =>
                        updateCardState((prev) => ({
                          ...prev,
                          personalInformation: {
                            ...prev.personalInformation,
                            introduction: e.target.value,
                          },
                        }))
                      }
                      placeholder="Share your background, mission, and who you help best..."
                      className="input-exec mt-1.5 px-3.5 py-2.5 text-sm leading-relaxed"
                    />
                  </div>
                </section>

                {/* Business Information */}
                <section className="border-t border-black/[0.06] pt-7">
                  <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#0B0D10]">
                    Business Information
                  </h2>
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-[#3F3F46]">
                        Company Name
                      </label>
                      <input
                        type="text"
                        value={card.businessInformation?.companyName || ''}
                        onChange={(e) =>
                          updateCardState((prev) => ({
                            ...prev,
                            businessInformation: {
                              ...prev.businessInformation,
                              companyName: e.target.value,
                            },
                          }))
                        }
                        placeholder="Deshmukh BuildTech Pvt. Ltd."
                        className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#3F3F46]">
                        Business Category
                      </label>
                      <input
                        type="text"
                        value={card.businessInformation?.businessCategory || ''}
                        onChange={(e) =>
                          updateCardState((prev) => ({
                            ...prev,
                            businessInformation: {
                              ...prev.businessInformation,
                              businessCategory: e.target.value,
                            },
                          }))
                        }
                        placeholder="Commercial Architecture"
                        className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#3F3F46]">
                        Designation
                      </label>
                      <input
                        type="text"
                        value={card.businessInformation?.designation || ''}
                        onChange={(e) =>
                          updateCardState((prev) => ({
                            ...prev,
                            businessInformation: {
                              ...prev.businessInformation,
                              designation: e.target.value,
                            },
                          }))
                        }
                        placeholder="Managing Director"
                        className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#3F3F46]">
                        BNI Chapter Name
                      </label>
                      <input
                        type="text"
                        value={card.businessInformation?.chapterName || ''}
                        onChange={(e) =>
                          updateCardState((prev) => ({
                            ...prev,
                            businessInformation: {
                              ...prev.businessInformation,
                              chapterName: e.target.value,
                            },
                          }))
                        }
                        placeholder="BNI Synergy Pune"
                        className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#3F3F46]">
                        Years in Business
                      </label>
                      <input
                        type="text"
                        value={card.businessInformation?.yearsInBusiness || ''}
                        onChange={(e) =>
                          updateCardState((prev) => ({
                            ...prev,
                            businessInformation: {
                              ...prev.businessInformation,
                              yearsInBusiness: e.target.value,
                            },
                          }))
                        }
                        placeholder="12 Years"
                        className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#3F3F46]">
                        Office Location
                      </label>
                      <input
                        type="text"
                        value={card.businessInformation?.officeLocation || ''}
                        onChange={(e) =>
                          updateCardState((prev) => ({
                            ...prev,
                            businessInformation: {
                              ...prev.businessInformation,
                              officeLocation: e.target.value,
                            },
                          }))
                        }
                        placeholder="Baner, Pune"
                        className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#3F3F46]">
                        Website (optional)
                      </label>
                      <input
                        type="url"
                        value={card.businessInformation?.website || ''}
                        onChange={(e) =>
                          updateCardState((prev) => ({
                            ...prev,
                            businessInformation: {
                              ...prev.businessInformation,
                              website: e.target.value,
                            },
                          }))
                        }
                        placeholder="https://yourcompany.in"
                        className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#3F3F46]">
                        Previous Work Experience (optional)
                      </label>
                      <textarea
                        rows={3}
                        value={card.businessInformation?.previousExperience || ''}
                        onChange={(e) =>
                          updateCardState((prev) => ({
                            ...prev,
                            businessInformation: {
                              ...prev.businessInformation,
                              previousExperience: e.target.value,
                            },
                          }))
                        }
                        className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                  </div>
                </section>

                {/* Family Information */}
                <section className="border-t border-black/[0.06] pt-7">
                  <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#0B0D10]">
                    Family Information{' '}
                    <span className="text-xs font-normal text-[#71717A]">(Optional)</span>
                  </h2>
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {(
                      [
                        ['fatherName', "Father's Name"],
                        ['motherName', "Mother's Name"],
                        ['spouseName', "Spouse's Name"],
                        ['childrenNames', "Children's Names"],
                      ] as const
                    ).map(([key, label]) => (
                      <div key={key}>
                        <label className="block text-xs font-semibold text-[#3F3F46]">{label}</label>
                        <input
                          type="text"
                          value={card.familyInformation?.[key] || ''}
                          onChange={(e) =>
                            updateCardState((prev) => ({
                              ...prev,
                              familyInformation: { ...prev.familyInformation, [key]: e.target.value },
                            }))
                          }
                          className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                    ))}
                  </div>
                </section>

                {/* Personal Interests & Signature Quote */}
                <section className="border-t border-black/[0.06] pt-7 space-y-5">
                  <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#0B0D10]">
                    Personal Interests &amp; Quote Banner
                  </h2>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {(
                      [
                        ['hobbies', 'Hobbies'],
                        ['burningDesire', 'Burning Desire'],
                        ['keyToSuccess', 'Key to Success'],
                        ['unknownFact', "Something People Don't Know About You"],
                      ] as const
                    ).map(([key, label]) => (
                      <div key={key}>
                        <label className="block text-xs font-semibold text-[#3F3F46]">{label}</label>
                        <textarea
                          rows={2}
                          value={card.personalInterests?.[key] || ''}
                          onChange={(e) =>
                            updateCardState((prev) => ({
                              ...prev,
                              personalInterests: { ...prev.personalInterests, [key]: e.target.value },
                            }))
                          }
                          className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                    ))}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#3F3F46]">
                      Interests Pill Tags (Outside the studio)
                    </label>
                    <div className="mt-2 flex gap-2">
                      <input
                        type="text"
                        value={newInterestTag}
                        onChange={(e) => setNewInterestTag(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addInterestTag();
                          }
                        }}
                        placeholder="e.g. Badminton, Travel, Reading"
                        className="input-exec flex-1 px-3.5 py-2 text-sm"
                      />
                      <button
                        type="button"
                        onClick={addInterestTag}
                        className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-[#0B0D10] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F242D] cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                        Add
                      </button>
                    </div>
                    {(card.personalInterests?.interestsTags || []).length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {(card.personalInterests?.interestsTags || []).map((tag, idx) => (
                          <span
                            key={`${tag}-${idx}`}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-3 py-1 text-xs font-medium text-[#991B1B]"
                          >
                            {tag}
                            <button
                              type="button"
                              onClick={() => removeInterestTag(idx)}
                              aria-label={`Remove ${tag}`}
                              className="text-[#B91C1C]/70 hover:text-[#B91C1C] cursor-pointer"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#3F3F46]">
                      Bottom Red Quote Banner (optional)
                    </label>
                    <textarea
                      rows={2}
                      value={card.personalInterests?.signatureQuote || ''}
                      onChange={(e) =>
                        updateCardState((prev) => ({
                          ...prev,
                          personalInterests: {
                            ...prev.personalInterests,
                            signatureQuote: e.target.value,
                          },
                        }))
                      }
                      placeholder="A memorable highlight or personal story shown in the red bottom banner..."
                      className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
                    />
                  </div>
                </section>
              </>
            )}

            {step === 2 && (
              <>
                {/* Journey So Far Metrics */}
                <section>
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#0B0D10]">
                      Journey So Far Stats
                    </h2>
                    <span className="text-[11px] font-medium text-[#71717A]">Up to 4 metric cards</span>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                    <input
                      type="text"
                      value={newStatValue}
                      onChange={(e) => setNewStatValue(e.target.value)}
                      placeholder="Value (e.g. 6+)"
                      className="input-exec sm:col-span-4 px-3.5 py-2 text-sm tabular-nums"
                    />
                    <input
                      type="text"
                      value={newStatLabel}
                      onChange={(e) => setNewStatLabel(e.target.value)}
                      placeholder="Label (e.g. Years in business)"
                      className="input-exec sm:col-span-6 px-3.5 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={addJourneyStat}
                      className="btn-tactile sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-xl bg-[#0B0D10] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F242D] cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      Add
                    </button>
                  </div>
                  {(card.professionalProfile?.journeyStats || []).length > 0 && (
                    <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {(card.professionalProfile?.journeyStats || []).map((stat, idx) => (
                        <div
                          key={`${stat.label}-${idx}`}
                          className="relative rounded-xl border border-black/[0.08] bg-[#FAFAFA] px-3.5 py-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => removeJourneyStat(idx)}
                            aria-label={`Remove ${stat.label}`}
                            className="absolute right-2 top-2 text-[#9CA3AF] hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                          <div className="text-base font-bold text-[#0B0D10] tabular-nums">{stat.value}</div>
                          <div className="text-[11px] text-[#64748B] truncate pr-4">{stat.label}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Top Services */}
                <section className="border-t border-black/[0.06] pt-7">
                  <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#0B0D10]">
                    Top Services
                  </h2>
                  <p className="mt-1 text-xs text-[#71717A]">
                    Displayed as the 3-column red-accent service cards on your Dance Card.
                  </p>
                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                    <input
                      type="text"
                      value={newServiceTitle}
                      onChange={(e) => setNewServiceTitle(e.target.value)}
                      placeholder="Service title"
                      className="input-exec sm:col-span-5 px-3.5 py-2 text-sm"
                    />
                    <input
                      type="text"
                      value={newServiceDesc}
                      onChange={(e) => setNewServiceDesc(e.target.value)}
                      placeholder="Short description"
                      className="input-exec sm:col-span-5 px-3.5 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={addService}
                      className="btn-tactile sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-xl bg-[#0B0D10] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F242D] cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      Add
                    </button>
                  </div>
                  {(card.professionalProfile?.services || []).length > 0 && (
                    <ul className="mt-3 divide-y divide-black/[0.06]">
                      {(card.professionalProfile?.services || []).map((svc, idx) => (
                        <li
                          key={`${svc.title}-${idx}`}
                          className="flex items-start justify-between gap-3 py-2.5 text-sm"
                        >
                          <div>
                            <div className="font-semibold text-[#0B0D10]">{svc.title}</div>
                            {svc.description && (
                              <div className="text-xs text-[#64748B]">{svc.description}</div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => removeService(idx)}
                            aria-label={`Remove ${svc.title}`}
                            className="text-[#71717A] hover:text-[#B91C1C] cursor-pointer mt-0.5"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* Our Work Portfolio Grid with Image Uploads */}
                <section className="border-t border-black/[0.06] pt-7">
                  <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#0B0D10]">
                    Our Work / Portfolio Projects
                  </h2>
                  <p className="mt-1 text-xs text-[#71717A]">
                    Upload project or product images to showcase in the 2-column portfolio grid.
                  </p>

                  <div className="mt-4 rounded-2xl border border-black/[0.08] bg-[#FAFAFA] p-4 space-y-3">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <input
                        type="text"
                        value={newProjectTitle}
                        onChange={(e) => setNewProjectTitle(e.target.value)}
                        placeholder="Project title (e.g. Rasika Overseas)"
                        className="input-exec px-3.5 py-2 text-sm"
                      />
                      <input
                        type="text"
                        value={newProjectCategory}
                        onChange={(e) => setNewProjectCategory(e.target.value)}
                        placeholder="Category (e.g. Packaging)"
                        className="input-exec px-3.5 py-2 text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-center">
                      <input
                        type="url"
                        value={newProjectUrl}
                        onChange={(e) => setNewProjectUrl(e.target.value)}
                        placeholder="Project link URL (optional)"
                        className="input-exec sm:col-span-6 px-3.5 py-2 text-sm"
                      />
                      <label className="btn-tactile sm:col-span-4 inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs font-semibold text-[#0B0D10] hover:bg-[#FEF2F2]">
                        {uploadingWorkImg ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        {newProjectImage ? 'Change Image' : 'Upload Image'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => handleWorkImageUpload(e)}
                          disabled={uploadingWorkImg}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={addPortfolioItem}
                        disabled={!newProjectTitle.trim() || uploadingWorkImg}
                        className="btn-tactile sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-xl bg-[#B91C1C] px-3 py-2 text-xs font-semibold text-white hover:bg-[#991B1B] disabled:opacity-45 cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                        Add
                      </button>
                    </div>
                    {workImgError && (
                      <p className="text-xs font-medium text-[#B91C1C]">{workImgError}</p>
                    )}
                    {newProjectImage && (
                      <div className="flex items-center gap-3">
                        <img
                          src={newProjectImage}
                          alt="Uploaded project preview"
                          className="h-14 w-20 rounded-lg object-cover border border-black/[0.08]"
                        />
                        <span className="text-xs font-medium text-emerald-700">
                          Image ready — click Add to include it
                        </span>
                      </div>
                    )}
                  </div>

                  {(card.professionalProfile?.portfolio || []).length > 0 && (
                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {(card.professionalProfile?.portfolio || []).map((proj) => (
                        <div
                          key={proj.id}
                          className="rounded-xl border border-black/[0.08] bg-white p-3 flex items-center gap-3"
                        >
                          <div className="h-14 w-16 shrink-0 overflow-hidden rounded-lg bg-[#FEF2F2] border border-black/[0.06] flex items-center justify-center">
                            {proj.imageUrl ? (
                              <img
                                src={proj.imageUrl}
                                alt={proj.title}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="text-[10px] font-semibold text-[#B91C1C]">IMG</span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-bold text-[#0B0D10]">
                              {proj.title}
                            </div>
                            <div className="truncate text-[11px] text-[#64748B]">
                              {proj.category || 'Project'}
                            </div>
                            <label className="mt-1 inline-block cursor-pointer text-[11px] font-semibold text-[#B91C1C] hover:underline">
                              {proj.imageUrl ? 'Replace photo' : 'Upload photo'}
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                onChange={(e) => handleWorkImageUpload(e, proj.id)}
                                disabled={uploadingWorkImg}
                                className="hidden"
                              />
                            </label>
                          </div>
                          <button
                            type="button"
                            onClick={() => removePortfolioItem(proj.id)}
                            aria-label={`Remove ${proj.title}`}
                            className="text-[#71717A] hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="border-t border-black/[0.06] pt-7">
                  <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#0B0D10]">
                    GAINS &amp; Achievements
                  </h2>
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {(
                      [
                        ['professionalGoal', 'Professional Goal'],
                        ['accomplishments', 'Major Accomplishments (one per line for bullets)'],
                        ['activitiesInterests', 'Activities & Interests'],
                        ['networks', 'Networks / Associations (one per line for bullets)'],
                      ] as const
                    ).map(([key, label]) => (
                      <div key={key}>
                        <label className="block text-xs font-semibold text-[#3F3F46]">{label}</label>
                        <textarea
                          rows={3}
                          value={card.professionalProfile?.[key] || ''}
                          onChange={(e) =>
                            updateCardState((prev) => ({
                              ...prev,
                              professionalProfile: {
                                ...prev.professionalProfile,
                                [key]: e.target.value,
                              },
                            }))
                          }
                          className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                    ))}
                  </div>
                </section>

                {/* Skills */}
                <section className="border-t border-black/[0.06] pt-7">
                  <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#0B0D10]">
                    Key Professional Skills
                  </h2>
                  <div className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={newSkill}
                      onChange={(e) => setNewSkill(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addListItem('skills', newSkill, () => setNewSkill(''));
                        }
                      }}
                      placeholder="Add a skill (e.g. Turnkey Design-Build)"
                      className="input-exec flex-1 px-3.5 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => addListItem('skills', newSkill, () => setNewSkill(''))}
                      className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-[#0B0D10] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F242D] cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="h-4 w-4" />
                      Add
                    </button>
                  </div>
                  <ul className="mt-3 divide-y divide-black/[0.06]">
                    {(card.professionalProfile?.skills || []).map((skill, idx) => (
                      <li
                        key={`${skill}-${idx}`}
                        className="flex items-center justify-between py-2.5 text-sm text-[#0B0D10]"
                      >
                        <span>{skill}</span>
                        <button
                          type="button"
                          onClick={() => removeListItem('skills', idx)}
                          aria-label={`Remove ${skill}`}
                          className="text-[#71717A] hover:text-[#B91C1C] transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>

                {/* Strengths */}
                <section className="border-t border-black/[0.06] pt-7">
                  <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#0B0D10]">
                    Core Strengths / Expertise
                  </h2>
                  <div className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={newStrength}
                      onChange={(e) => setNewStrength(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addListItem('strengths', newStrength, () => setNewStrength(''));
                        }
                      }}
                      placeholder="Add a core strength"
                      className="input-exec flex-1 px-3.5 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        addListItem('strengths', newStrength, () => setNewStrength(''))
                      }
                      className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-[#0B0D10] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F242D] cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="h-4 w-4" />
                      Add
                    </button>
                  </div>
                  <ul className="mt-3 divide-y divide-black/[0.06]">
                    {(card.professionalProfile?.strengths || []).map((item, idx) => (
                      <li
                        key={`${item}-${idx}`}
                        className="flex items-center justify-between py-2.5 text-sm text-[#0B0D10]"
                      >
                        <span>{item}</span>
                        <button
                          type="button"
                          onClick={() => removeListItem('strengths', idx)}
                          aria-label={`Remove ${item}`}
                          className="text-[#71717A] hover:text-[#B91C1C] transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>

                {/* Top Customers */}
                <section className="border-t border-black/[0.06] pt-7">
                  <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#0B0D10]">
                    Top Customers / Clients
                  </h2>
                  <div className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={newCustomer}
                      onChange={(e) => setNewCustomer(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addListItem('topCustomers', newCustomer, () => setNewCustomer(''));
                        }
                      }}
                      placeholder="Client or organization name"
                      className="input-exec flex-1 px-3.5 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        addListItem('topCustomers', newCustomer, () => setNewCustomer(''))
                      }
                      className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-[#0B0D10] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F242D] cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="h-4 w-4" />
                      Add
                    </button>
                  </div>
                  <ul className="mt-3 divide-y divide-black/[0.06]">
                    {(card.professionalProfile?.topCustomers || []).map((client, idx) => (
                      <li
                        key={`${client}-${idx}`}
                        className="flex items-center justify-between py-2.5 text-sm text-[#0B0D10]"
                      >
                        <span>{client}</span>
                        <button
                          type="button"
                          onClick={() => removeListItem('topCustomers', idx)}
                          aria-label={`Remove ${client}`}
                          className="text-[#71717A] hover:text-[#B91C1C] transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              </>
            )}

            {step === 3 && (
              <>
                {/* Contact Sphere */}
                <section>
                  <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#0B0D10]">
                    Contact Sphere
                  </h2>
                  <p className="mt-1 text-xs text-[#71717A]">
                    5–7 complementary professions recommended. Add as many or as few as you need.
                  </p>
                  <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                    <input
                      type="text"
                      value={newSphereCategory}
                      onChange={(e) => setNewSphereCategory(e.target.value)}
                      placeholder="Profession (e.g. Chartered Accountant)"
                      className="input-exec sm:col-span-6 px-3.5 py-2 text-sm"
                    />
                    <input
                      type="text"
                      value={newSphereName}
                      onChange={(e) => setNewSphereName(e.target.value)}
                      placeholder="Partner note (optional)"
                      className="input-exec sm:col-span-4 px-3.5 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={addContactSphere}
                      className="btn-tactile sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-xl bg-[#0B0D10] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F242D] cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      Add
                    </button>
                  </div>
                  <ul className="mt-4 divide-y divide-black/[0.06] rounded-2xl border border-black/[0.08] overflow-hidden">
                    {(card.networkingInformation?.contactSphere || []).length === 0 ? (
                      <li className="px-4 py-3.5 text-xs text-[#71717A] bg-[#FAFAFA]">
                        No contact sphere entries added yet.
                      </li>
                    ) : (
                      (card.networkingInformation?.contactSphere || []).map((entry, idx) => (
                        <li
                          key={`${entry.category}-${idx}`}
                          className="flex items-center justify-between gap-4 px-4 py-3 text-sm bg-white"
                        >
                          <div>
                            <span className="font-semibold text-[#0B0D10]">{entry.category}</span>
                            {entry.name && (
                              <span className="ml-2 text-xs text-[#71717A]">· {entry.name}</span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => removeContactSphere(idx)}
                            aria-label={`Remove ${entry.category}`}
                            className="text-[#71717A] hover:text-[#B91C1C] transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </li>
                      ))
                    )}
                  </ul>
                </section>

                {/* Who to refer me to & Dark Callout Hooks */}
                <section className="border-t border-black/[0.06] pt-7 space-y-5">
                  <div>
                    <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#0B0D10]">
                      Who to Refer Me To
                    </h2>
                    <p className="mt-1 text-xs text-[#71717A]">
                      Add ideal referral triggers shown in the red-dot checklist beside the dark callout card.
                    </p>
                    <div className="mt-3 flex gap-2">
                      <input
                        type="text"
                        value={newTrigger}
                        onChange={(e) => setNewTrigger(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addReferralTrigger();
                          }
                        }}
                        placeholder="e.g. New business owners building a brand from scratch"
                        className="input-exec flex-1 px-3.5 py-2 text-sm"
                      />
                      <button
                        type="button"
                        onClick={addReferralTrigger}
                        className="btn-tactile inline-flex items-center gap-1 rounded-xl bg-[#0B0D10] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F242D] cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                        Add
                      </button>
                    </div>
                    {(card.networkingInformation?.referralTriggers || []).length > 0 && (
                      <ul className="mt-3 divide-y divide-black/[0.06]">
                        {(card.networkingInformation?.referralTriggers || []).map((item, idx) => (
                          <li
                            key={`${item}-${idx}`}
                            className="flex items-center justify-between gap-3 py-2 text-sm"
                          >
                            <span className="text-[#0B0D10]">{item}</span>
                            <button
                              type="button"
                              onClick={() => removeReferralTrigger(idx)}
                              aria-label={`Remove ${item}`}
                              className="text-[#71717A] hover:text-[#B91C1C] cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-[#3F3F46]">
                        Dark Callout Hook Line 1 (White)
                      </label>
                      <input
                        type="text"
                        value={card.networkingInformation?.referralHookPrimary || ''}
                        onChange={(e) =>
                          updateCardState((prev) => ({
                            ...prev,
                            networkingInformation: {
                              ...prev.networkingInformation,
                              referralHookPrimary: e.target.value,
                            },
                          }))
                        }
                        placeholder="I am starting a new business."
                        className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#3F3F46]">
                        Dark Callout Hook Line 2 (Red Highlight)
                      </label>
                      <input
                        type="text"
                        value={card.networkingInformation?.referralHookSecondary || ''}
                        onChange={(e) =>
                          updateCardState((prev) => ({
                            ...prev,
                            networkingInformation: {
                              ...prev.networkingInformation,
                              referralHookSecondary: e.target.value,
                            },
                          }))
                        }
                        placeholder="I need a new logo."
                        className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-4">
                    {(
                      [
                        ['specificReferrals', 'Specific referrals you are seeking (fallback bullets)'],
                        ['targetConnections', 'Business connections you want to build'],
                        ['helpfulIntroductions', 'Dark callout helper subtext / ideal introductions'],
                      ] as const
                    ).map(([key, label]) => (
                      <div key={key}>
                        <label className="block text-xs font-semibold text-[#3F3F46]">{label}</label>
                        <textarea
                          rows={2}
                          value={card.networkingInformation?.[key] || ''}
                          onChange={(e) =>
                            updateCardState((prev) => ({
                              ...prev,
                              networkingInformation: {
                                ...prev.networkingInformation,
                                [key]: e.target.value,
                              },
                            }))
                          }
                          className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                    ))}
                  </div>
                </section>

                {/* Contact Details */}
                <section className="border-t border-black/[0.06] pt-7">
                  <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#0B0D10]">
                    Contact Details
                  </h2>
                  <p className="mt-1 text-xs text-[#71717A]">
                    Mobile and email are prefilled from your account. Update them for your card anytime.
                  </p>
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-[#3F3F46]">
                        Mobile Number
                      </label>
                      <input
                        type="tel"
                        value={card.networkingInformation?.contactMobile || ''}
                        onChange={(e) =>
                          updateCardState((prev) => ({
                            ...prev,
                            networkingInformation: {
                              ...prev.networkingInformation,
                              contactMobile: e.target.value,
                            },
                          }))
                        }
                        className="input-exec mt-1.5 px-3.5 py-2.5 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#3F3F46]">
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={card.networkingInformation?.contactEmail || ''}
                        onChange={(e) =>
                          updateCardState((prev) => ({
                            ...prev,
                            networkingInformation: {
                              ...prev.networkingInformation,
                              contactEmail: e.target.value,
                            },
                          }))
                        }
                        className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#3F3F46]">
                        Office Address
                      </label>
                      <textarea
                        rows={2}
                        value={card.networkingInformation?.officeAddress || ''}
                        onChange={(e) =>
                          updateCardState((prev) => ({
                            ...prev,
                            networkingInformation: {
                              ...prev.networkingInformation,
                              officeAddress: e.target.value,
                            },
                          }))
                        }
                        className="input-exec mt-1.5 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                  </div>
                </section>
              </>
            )}

            {/* Step Navigation Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] pt-6">
              <button
                type="button"
                onClick={() => {
                  if (step > 1) {
                    goToStep(step - 1);
                  } else {
                    navigate('/dashboard');
                  }
                }}
                className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-black/[0.12] bg-white px-4 py-2.5 text-sm font-semibold text-[#0B0D10] hover:bg-[#FAFAFA] cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                {step > 1 ? 'Previous' : 'Dashboard'}
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                {isActiveCard ? (
                  <>
                    {step < 3 && (
                      <button
                        type="button"
                        onClick={() => goToStep(step + 1)}
                        className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-black/[0.12] bg-white px-4 py-2.5 text-sm font-semibold text-[#0B0D10] hover:bg-[#FAFAFA] cursor-pointer"
                      >
                        Next Step
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={regenerating}
                      onClick={handleRegenerate}
                      className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[#B91C1C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#991B1B] disabled:opacity-50 shadow-[0_8px_20px_-8px_rgba(185,28,28,0.45)] cursor-pointer"
                    >
                      {regenerating && <Loader2 className="h-4 w-4 animate-spin" />}
                      Update &amp; Regenerate
                    </button>
                  </>
                ) : step < 3 ? (
                  <button
                    type="button"
                    onClick={() => goToStep(step + 1)}
                    className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[#B91C1C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#991B1B] shadow-[0_8px_20px_-8px_rgba(185,28,28,0.45)] cursor-pointer"
                  >
                    Next Step
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleGoToPreview}
                    className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[#B91C1C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#991B1B] shadow-[0_8px_20px_-8px_rgba(185,28,28,0.45)] cursor-pointer"
                  >
                    Preview Dance Card
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT PANE: Sticky Real-Time Live Cinematic Preview */}
        <aside
          className={`lg:col-span-5 lg:sticky lg:top-22 ${
            mobileView === 'form' ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="glass-preview-panel rounded-3xl p-3.5 sm:p-4">
            <div className="mb-3 flex items-center justify-between gap-2 px-1.5">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#525866]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#B91C1C]" aria-hidden="true" />
                Live Dossier Preview
              </div>
              <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
                {card.completionPercent}% ready
              </span>
            </div>

            <div className="mb-3">
              <ColorPalettePicker
                value={palette}
                onChange={(nextPalette) => {
                  const clean = savePaletteToLocalStorage(nextPalette);
                  setPalette(clean);
                  updateCardState((prev) => ({
                    ...prev,
                    personalInformation: {
                      ...prev.personalInformation,
                      colorPalette: clean,
                    },
                  }));
                }}
                compact
              />
            </div>

            <div className="scroll-subtle max-h-[calc(100vh-300px)] overflow-y-auto rounded-2xl pr-0.5">
              <DanceCardTemplate
                card={livePreviewCard}
                isPreview={card.status !== 'active'}
                compact
                paletteOverride={palette}
              />
            </div>

            {mobileView === 'preview' && (
              <div className="mt-3 lg:hidden">
                <button
                  type="button"
                  onClick={() => setMobileView('form')}
                  className="btn-tactile flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B0D10] py-2.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <PenLine className="h-3.5 w-3.5" />
                  Back to Editing
                </button>
              </div>
            )}
          </div>
        </aside>
      </div>
    </DashboardLayout>
  );
}
