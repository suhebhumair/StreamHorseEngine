import React, { useState, useEffect } from 'react';
import {
  Ban,
  AlertTriangle,
  X,
  Building2,
  Target,
  Smartphone,
  ClipboardList,
  Handshake,
  Check,
  Package,
  Star,
  Award,
  Zap,
  Lock,
  FileText,
  RefreshCw,
  DollarSign,
  BarChart3,
  Save
} from 'lucide-react';

const PLATFORMS = [
  { key: 'instagram', name: 'Instagram', color: '#E4405F', prefix: '@', baseUrl: 'https://www.instagram.com/' },
  { key: 'tiktok', name: 'TikTok', color: '#000000', prefix: '@', baseUrl: 'https://www.tiktok.com/@' },
  { key: 'youtube', name: 'YouTube', color: '#FF0000', prefix: '@', baseUrl: 'https://www.youtube.com/@' },
  { key: 'facebook', name: 'Facebook', color: '#1877F2', prefix: '', baseUrl: 'https://www.facebook.com/' },
  { key: 'twitter', name: 'X / Twitter', color: '#1DA1F2', prefix: '@', baseUrl: 'https://x.com/' }
];

const ICONS = {
  instagram: (
    <svg className="w-4 h-4 fill-[#E4405F]" viewBox="0 0 24 24">
      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441-.645-1.441-1.44s.645-1.44 1.441-1.44c.795 0 1.439.645 1.439 1.44s-.644 1.44-1.439 1.44z"/>
    </svg>
  ),
  tiktok: (
    <svg className="w-4 h-4 fill-black dark:fill-white" viewBox="0 0 24 24">
      <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-1.01v8.86c0 2.45-1.12 4.88-3.08 6.14-2.34 1.55-5.51 1.48-7.79-.19-2.36-1.72-3.37-4.83-2.43-7.58.92-2.75 3.52-4.64 6.43-4.57.41 0 .82.04 1.22.12v4.06c-.46-.16-.95-.23-1.44-.22-1.28.02-2.5 1.05-2.71 2.33-.29 1.65.91 3.23 2.56 3.44 1.66.21 3.21-1.03 3.32-2.7.04-.63.02-1.26.02-1.89V.02h.07z"/>
    </svg>
  ),
  youtube: (
    <svg className="w-4 h-4 fill-[#FF0000]" viewBox="0 0 24 24">
      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
    </svg>
  ),
  facebook: (
    <svg className="w-4 h-4 fill-[#1877F2]" viewBox="0 0 24 24">
      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
    </svg>
  ),
  twitter: (
    <svg className="w-4 h-4 fill-slate-800 dark:fill-slate-200" viewBox="0 0 24 24">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
    </svg>
  )
};

const TAXONOMY = [
  'Equine Health & Wellness',
  'Tourism & Retreats',
  'Charity, Rescue & Therapy',
  'Media, Photography & Publishing',
  'Ranching & Working Equines',
  'Rodeo & Western Performance',
  'Sporting & Competition',
  'Equine Business & Products',
  'Training & Horsemanship',
  'Creator / Influencer'
];

export default function OverrideModal({ account, entity, entityName, isOpen, onClose, onSave }) {
  const [activeTab, setActiveTab] = useState(account ? 'socials' : 'funnel');

  // Category & Social accounts state
  const [category, setCategory] = useState(entity?.category_tag || 'Creator / Influencer');
  const [accounts, setAccounts] = useState([]);
  const [deletedIds, setDeletedIds] = useState([]);
  const [verifyingId, setVerifyingId] = useState(null);
  const [verifyingAll, setVerifyingAll] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Funnel Workflow State
  const [funnelColor, setFunnelColor] = useState(entity?.funnel_color || 'NONE');
  const [dateApplied, setDateApplied] = useState(entity?.date_applied || '');
  const [hadFirstCall, setHadFirstCall] = useState(Boolean(entity?.had_first_call));
  const [sentTerms, setSentTerms] = useState(Boolean(entity?.sent_terms));
  const [agreedTerms, setAgreedTerms] = useState(Boolean(entity?.agreed_terms));
  const [agreedTermsRaw, setAgreedTermsRaw] = useState(entity?.agreed_terms_raw || '');
  const [hadSecondCall, setHadSecondCall] = useState(Boolean(entity?.had_second_call));
  const [sentRequirements, setSentRequirements] = useState(Boolean(entity?.sent_requirements));
  const [confirmedRequirements, setConfirmedRequirements] = useState(Boolean(entity?.confirmed_requirements));
  const [signedExclusive, setSignedExclusive] = useState(Boolean(entity?.signed_exclusive));
  const [funnelNotes, setFunnelNotes] = useState(entity?.funnel_notes || '');
  const [savingFunnel, setSavingFunnel] = useState(false);

  // Secondary Post-Onboarding State
  const [postProfileVerified, setPostProfileVerified] = useState(Boolean(entity?.post_profile_verified));
  const [postDeliverablesSubmitted, setPostDeliverablesSubmitted] = useState(Boolean(entity?.post_deliverables_submitted || entity?.confirmed_requirements));
  const [exclusivityStatus, setExclusivityStatus] = useState(entity?.exclusivity_status || (entity?.signed_exclusive ? 'signed_exclusive' : 'none'));
  const [brandSurvey, setBrandSurvey] = useState(entity?.brand_survey || {});
  const [brandSurveyCompleted, setBrandSurveyCompleted] = useState(Boolean(entity?.brand_survey_completed));
  const [savingSurvey, setSavingSurvey] = useState(false);
  const [businessStatus, setBusinessStatus] = useState(entity?.business_status || 'active');
  const [defunctReason, setDefunctReason] = useState(entity?.defunct_reason || '');

  // Initialize all accounts from entity.social_accounts with multi-handle support
  useEffect(() => {
    if (!entity) return;

    setActiveTab(account ? 'socials' : 'funnel');

    const existingSocials = (entity.social_accounts || []).map((acc, idx) => ({
      id: acc.id,
      platform: acc.platform?.toLowerCase() || 'instagram',
      handle: acc.handle || '',
      followers: acc.current_followers !== null && acc.current_followers !== undefined ? String(acc.current_followers) : '',
      profileUrl: acc.profile_url || '',
      source: acc.follower_source || 'none',
      handleSource: acc.handle_source || 'none',
      isUnreachable: !!acc.is_unreachable,
      unreachableReason: acc.unreachable_reason,
      lastScrapedAt: acc.last_scraped_at,
      _key: acc.id ? `id_${acc.id}` : `temp_${idx}_${Date.now()}`
    }));

    PLATFORMS.forEach((p, idx) => {
      if (!existingSocials.some(a => a.platform === p.key)) {
        existingSocials.push({
          id: null,
          platform: p.key,
          handle: '',
          followers: '',
          profileUrl: '',
          source: 'none',
          handleSource: 'none',
          isUnreachable: false,
          unreachableReason: null,
          lastScrapedAt: null,
          _key: `empty_${p.key}_${idx}`
        });
      }
    });

    setAccounts(existingSocials);
    setDeletedIds([]);
    setCategory(entity.category_tag || 'Creator / Influencer');
    setFeedback(null);

    // Sync Funnel fields
    setFunnelColor(entity.funnel_color || 'NONE');
    setDateApplied(entity.date_applied || '');
    setHadFirstCall(Boolean(entity.had_first_call));
    setSentTerms(Boolean(entity.sent_terms));
    setAgreedTerms(Boolean(entity.agreed_terms));
    setAgreedTermsRaw(entity.agreed_terms_raw || '');
    setHadSecondCall(Boolean(entity.had_second_call));
    setSentRequirements(Boolean(entity.sent_requirements));
    setConfirmedRequirements(Boolean(entity.confirmed_requirements));
    setSignedExclusive(Boolean(entity.signed_exclusive || entity.exclusivity_status === 'signed_exclusive'));
    setFunnelNotes(entity.funnel_notes || '');

    // Sync Secondary Milestones & Brand Survey
    setPostProfileVerified(Boolean(entity.post_profile_verified));
    setPostDeliverablesSubmitted(Boolean(entity.post_deliverables_submitted || entity.confirmed_requirements));
    setExclusivityStatus(entity.exclusivity_status || (entity.signed_exclusive ? 'signed_exclusive' : 'none'));
    let parsedSurvey = entity.brand_survey;
    if (typeof parsedSurvey === 'string') {
      try { parsedSurvey = JSON.parse(parsedSurvey); } catch {}
    }
    setBrandSurvey(parsedSurvey || {});
    setBrandSurveyCompleted(Boolean(entity.brand_survey_completed));
    setBusinessStatus(entity.business_status || 'active');
    setDefunctReason(entity.defunct_reason || '');
  }, [entity, isOpen, account]);

  const handleAccountChange = (key, field, val) => {
    setAccounts(prev =>
      prev.map(item => {
        if (item._key !== key) return item;
        const isHandleEdit = field === 'handle';
        return {
          ...item,
          [field]: val,
          ...(isHandleEdit ? {
            isUnreachable: false,
            unreachableReason: null,
            source: 'manual'
          } : {})
        };
      })
    );
  };

  const handleAddPlatformAccount = (platKey) => {
    setAccounts(prev => [
      ...prev,
      {
        id: null,
        platform: platKey,
        handle: '',
        followers: '',
        profileUrl: '',
        source: 'none',
        handleSource: 'none',
        isUnreachable: false,
        unreachableReason: null,
        lastScrapedAt: null,
        _key: `new_${platKey}_${Date.now()}`
      }
    ]);
  };

  const handleRemoveAccount = (item) => {
    if (item.id) {
      setDeletedIds(prev => [...prev, item.id]);
    }
    setAccounts(prev => {
      const remaining = prev.filter(a => a._key !== item._key);
      if (!remaining.some(a => a.platform === item.platform)) {
        remaining.push({
          id: null,
          platform: item.platform,
          handle: '',
          followers: '',
          profileUrl: '',
          source: 'none',
          handleSource: 'none',
          isUnreachable: false,
          unreachableReason: null,
          lastScrapedAt: null,
          _key: `empty_${item.platform}_${Date.now()}`
        });
      }
      return remaining;
    });
  };

  const handleVerifyAccount = async (item) => {
    if (!item.handle || !item.handle.trim()) {
      setFeedback({ type: 'error', msg: `Please enter a handle for ${item.platform} first.` });
      return;
    }

    setVerifyingId(item._key);
    setFeedback(null);

    try {
      const endpoint = item.id
        ? `/api/socials/${item.id}/verify`
        : `/api/socials/test-verify`;

      const body = { platform: item.platform, handle: item.handle.trim() };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      const data = await res.json();
      const result = data.result || {};

      if (data.status === 'success' && result.success) {
        const liveCount = result.newFollowers !== undefined
          ? String(result.newFollowers)
          : data.account?.current_followers !== undefined
          ? String(data.account.current_followers)
          : item.followers;

        const verifiedHandle = result.cleanHandle || data.account?.handle || item.handle.replace(/^[@#]+/, '').trim();

        setAccounts(prev =>
          prev.map(a => {
            if (a._key !== item._key) return a;
            return {
              ...a,
              handle: verifiedHandle,
              followers: liveCount,
              source: 'scraped',
              handleSource: 'manual',
              isUnreachable: false,
              unreachableReason: null,
              lastScrapedAt: new Date().toLocaleTimeString()
            };
          })
        );
        setFeedback({
          type: 'success',
          msg: `Complete verification for ${item.platform.toUpperCase()} (@${verifiedHandle}): ${parseInt(liveCount, 10).toLocaleString()} followers!`
        });
      } else {
        const errorReason = result.reason || data.error || `Could not verify @${item.handle}.`;
        const is404 = Boolean(result.handleNotFound || (errorReason && errorReason.includes('404')));
        setAccounts(prev =>
          prev.map(a => {
            if (a._key !== item._key) return a;
            return {
              ...a,
              isUnreachable: is404,
              unreachableReason: is404 ? errorReason : (result.reason || a.unreachableReason),
              source: a.source === 'scraped' ? 'manual' : a.source
            };
          })
        );
        setFeedback({
          type: 'error',
          msg: errorReason
        });
      }
    } catch (err) {
      setFeedback({ type: 'error', msg: `Error verifying @${item.handle}: ${err.message}` });
    } finally {
      setVerifyingId(null);
    }
  };

  const handleVerifyAll = async () => {
    setVerifyingAll(true);
    setFeedback(null);

    try {
      const accountsPayload = accounts
        .filter(a => a.handle && a.handle.trim())
        .map(a => ({
          id: a.id,
          platform: a.platform,
          handle: a.handle.trim(),
          current_followers: a.followers,
          follower_source: a.source,
          is_unreachable: a.isUnreachable ? 1 : 0,
          unreachable_reason: a.unreachableReason
        }));

      await fetch(`/api/entities/${entity.id}/socials`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, accounts: accountsPayload, deletedIds })
      });

      const res = await fetch(`/api/entities/${entity.id}/verify-all`, {
        method: 'POST'
      });
      const data = await res.json();

      if (data.status === 'success') {
        const updatedSocials = data.accounts || [];
        const refreshedAccounts = updatedSocials.map(acc => ({
          id: acc.id,
          platform: acc.platform?.toLowerCase() || 'instagram',
          handle: acc.handle || '',
          followers: String(acc.current_followers || 0),
          profileUrl: acc.profile_url || '',
          source: acc.follower_source,
          handleSource: acc.handle_source,
          isUnreachable: !!acc.is_unreachable,
          unreachableReason: acc.unreachable_reason,
          lastScrapedAt: acc.last_scraped_at,
          _key: `id_${acc.id}`
        }));

        PLATFORMS.forEach((p, idx) => {
          if (!refreshedAccounts.some(a => a.platform === p.key)) {
            refreshedAccounts.push({
              id: null,
              platform: p.key,
              handle: '',
              followers: '',
              profileUrl: '',
              source: 'none',
              handleSource: 'none',
              isUnreachable: false,
              unreachableReason: null,
              lastScrapedAt: null,
              _key: `empty_${p.key}_${idx}`
            });
          }
        });

        setAccounts(refreshedAccounts);
        setDeletedIds([]);
        if (onSave) onSave(updatedSocials, data.entity);

        setFeedback({
          type: 'success',
          msg: `Live verification complete for ${entity.name}.`
        });
      } else {
        setFeedback({ type: 'error', msg: data.error || data.reason || 'Verification failed.' });
      }
    } catch (err) {
      setFeedback({ type: 'error', msg: `Failed verifying platforms: ${err.message}` });
    } finally {
      setVerifyingAll(false);
    }
  };

  const handleSaveSocials = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const accountsPayload = accounts
        .filter(a => a.handle && a.handle.trim())
        .map(a => ({
          id: a.id,
          platform: a.platform,
          handle: a.handle.trim(),
          current_followers: a.followers,
          follower_source: a.source,
          is_unreachable: a.isUnreachable ? 1 : 0,
          unreachable_reason: a.unreachableReason
        }));

      const res = await fetch(`/api/entities/${entity.id}/socials`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: category.trim(),
          accounts: accountsPayload,
          deletedIds
        })
      });

      const data = await res.json();
      if (data.status === 'success') {
        if (onSave) onSave(data.accounts, data.entity);
        setFeedback({ type: 'success', msg: 'Social handles and category saved successfully!' });
      } else {
        setFeedback({ type: 'error', msg: data.error || 'Failed to save changes.' });
      }
    } catch (err) {
      setFeedback({ type: 'error', msg: `Save error: ${err.message}` });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveFunnel = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setSavingFunnel(true);
    setFeedback(null);

    try {
      const payload = {
        category: category.trim(),
        color: funnelColor,
        date_applied: dateApplied || null,
        had_first_call: hadFirstCall ? 1 : 0,
        sent_terms: sentTerms ? 1 : 0,
        agreed_terms: agreedTerms ? 1 : 0,
        agreed_terms_raw: agreedTermsRaw,
        had_second_call: hadSecondCall ? 1 : 0,
        sent_requirements: sentRequirements ? 1 : 0,
        confirmed_requirements: confirmedRequirements || (postDeliverablesSubmitted ? 1 : 0),
        signed_exclusive: signedExclusive || exclusivityStatus === 'signed_exclusive' ? 1 : 0,
        post_profile_verified: postProfileVerified ? 1 : 0,
        post_deliverables_submitted: postDeliverablesSubmitted ? 1 : 0,
        exclusivity_status: exclusivityStatus,
        funnel_notes: funnelNotes
      };

      const res = await fetch(`/api/entities/${entity.id}/funnel`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (data.status === 'success') {
        if (onSave) onSave(entity.social_accounts, data.entity);
        setFeedback({
          type: 'success',
          msg: entity.entity_type === 'partner'
            ? 'Business profile, category, and notes updated!'
            : `Funnel status updated to ${data.entity?.funnel_stage_label} (${data.entity?.funnel_progress ?? 10}% progress)!`
        });
      } else {
        setFeedback({ type: 'error', msg: data.error || 'Failed to update funnel status.' });
      }
    } catch (err) {
      setFeedback({ type: 'error', msg: `Funnel update error: ${err.message}` });
    } finally {
      setSavingFunnel(false);
    }
  };

  const handleSaveSurvey = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setSavingSurvey(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/entities/${entity.id}/survey`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(brandSurvey || {})
      });

      const data = await res.json();
      if (data.status === 'success') {
        if (onSave) onSave(entity.social_accounts, data.entity);
        setFeedback({
          type: 'success',
          msg: 'Brand Partnership Survey responses updated successfully!'
        });
      } else {
        setFeedback({ type: 'error', msg: data.error || 'Failed to update survey responses.' });
      }
    } catch (err) {
      setFeedback({ type: 'error', msg: `Survey update error: ${err.message}` });
    } finally {
      setSavingSurvey(false);
    }
  };

  const handleMasterSave = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (activeTab === 'socials') {
      await handleSaveSocials(e);
    } else if (activeTab === 'survey') {
      await handleSaveSurvey(e);
    } else {
      await handleSaveFunnel(e);
    }
  };

  const handleSaveBusinessStatus = async (newStatus, reason = '') => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/entities/${entity.id}/business-status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ business_status: newStatus, defunct_reason: reason })
      });
      const data = await res.json();
      if (data.status === 'success') {
        setBusinessStatus(newStatus);
        setDefunctReason(reason || null);
        setFeedback({
          type: 'success',
          msg: `Operational status updated to ${newStatus.toUpperCase()}`
        });
        if (onSave) onSave(accounts, data.entity);
      } else {
        setFeedback({ type: 'error', msg: data.error || 'Failed updating status' });
      }
    } catch (err) {
      setFeedback({ type: 'error', msg: err.message });
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen || !entity) return null;

  const currentTotal = accounts.reduce((sum, item) => {
    const val = parseInt(String(item.followers || '0').replace(/[^\d]/g, ''), 10);
    return sum + (Number.isFinite(val) ? val : 0);
  }, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white dark:bg-[#131c31] rounded-2xl shadow-2xl border border-slate-200 dark:border-[rgba(148,163,184,0.18)] w-full max-w-3xl overflow-hidden flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="p-5 border-b border-slate-100 dark:border-[rgba(148,163,184,0.14)] flex items-center justify-between bg-slate-50/50 dark:bg-[#0f172a]">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-bold text-slate-900 dark:text-[#f8fafc]">
                {entity.name}
              </h3>
              <span className="text-xs px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#162033] text-slate-600 dark:text-slate-300 font-medium tabular-nums">
                #{entity.id}
              </span>
              <span className="text-xs px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 dark:bg-[rgba(99,102,241,0.16)] dark:text-indigo-200 font-medium border border-indigo-200 dark:border-[rgba(99,102,241,0.3)]">
                {entity.entity_type === 'partner'
                  ? (entity.funnel_stage_label || 'Legacy Partner')
                  : `${entity.funnel_stage_label || 'Just Applied'} (${entity.funnel_progress ?? 10}%)`}
              </span>
              {businessStatus === 'defunct' && (
                <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-700 dark:text-rose-300 font-medium border border-rose-500/25">
                  <Ban className="w-3 h-3" strokeWidth={1.75} />
                  <span>Defunct</span>
                </span>
              )}
              {businessStatus === 'needs_review' && (
                <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-300 font-medium border border-amber-500/25">
                  <AlertTriangle className="w-3 h-3" strokeWidth={1.75} />
                  <span>Needs Review</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {entity.email ? `${entity.email} • ` : ''}{entity.country ? `${entity.country} • ` : ''}Row #{entity.source_row_number || entity.id}
            </p>
          </div>
          
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-[#1e293b] transition-colors cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 dark:border-[rgba(148,163,184,0.14)] bg-slate-50/70 dark:bg-[#0f172a]/70 px-5 pt-2 gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('funnel')}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'funnel'
                ? 'border-[#6366f1] text-indigo-600 dark:text-indigo-300'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {entity.entity_type === 'partner' ? (
              <Building2 className="w-3.5 h-3.5" strokeWidth={1.75} />
            ) : (
              <Target className="w-3.5 h-3.5" strokeWidth={1.75} />
            )}
            <span>{entity.entity_type === 'partner' ? 'Business Profile' : 'Funnel Workflow & Position'}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('socials')}
            className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'socials'
                ? 'border-[#6366f1] text-indigo-600 dark:text-indigo-300'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Social Handles ({accounts.filter(a => a.handle).length})</span>
          </button>
          {entity.entity_type !== 'partner' && (
            <button
              type="button"
              onClick={() => setActiveTab('survey')}
              className={`pb-2.5 px-3 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'survey'
                  ? 'border-[#6366f1] text-indigo-600 dark:text-indigo-300'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Brand Survey (12 Questions) {brandSurveyCompleted ? <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block"></span> : null}</span>
            </button>
          )}
        </div>

        {/* Feedback Message */}
        {feedback && (
          <div
            className={`mx-6 mt-4 p-3 rounded-xl text-xs font-medium flex items-center justify-between ${
              feedback.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/25'
                : feedback.type === 'warning'
                ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300 border border-amber-200 dark:border-amber-500/25'
                : 'bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-300 border border-rose-200 dark:border-rose-500/25'
            }`}
          >
            <span>{feedback.msg}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="ml-3 font-bold opacity-60 hover:opacity-100 cursor-pointer"
              aria-label="Dismiss feedback"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        )}

        {/* TAB 1: FUNNEL WORKFLOW / PARTNER PROFILE */}
        {activeTab === 'funnel' && (
          <form onSubmit={handleSaveFunnel} className="p-6 overflow-y-auto space-y-6 flex-1 custom-scrollbar">
            {entity.entity_type === 'partner' ? (
              /* DEDICATED PARTNER BUSINESS PROFILE VIEW (Hides Creator Call Status & Terms) */
              <>
                {/* Partner Banner */}
                <div className="p-4 rounded-xl bg-gradient-to-r from-[#0f172a] to-[#1e1b4b] border border-[rgba(148,163,184,0.14)] text-white space-y-1">
                  <div className="flex items-center gap-2.5">
                    <Handshake className="w-5 h-5 text-indigo-300 shrink-0" strokeWidth={1.75} />
                    <div>
                      <div className="text-sm font-bold">Legacy Partner / Collaborative Brand</div>
                      <div className="text-xs text-slate-300 mt-0.5">
                        Established equine enterprise, media publication, or brand partner. Business entities do not participate in creator onboarding funnels.
                      </div>
                    </div>
                  </div>
                </div>

                {/* Operational Business Status & Defunct Handling */}
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.14)] bg-slate-50 dark:bg-[#0f172a] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5 flex-wrap">
                      <span>Operational Status:</span>
                      {businessStatus === 'defunct' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25">
                          <Ban className="w-3 h-3" strokeWidth={1.75} />
                          <span>Permanently Closed / Defunct</span>
                        </span>
                      ) : businessStatus === 'needs_review' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                          <AlertTriangle className="w-3 h-3" strokeWidth={1.75} />
                          <span>Needs Review</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                          <Check className="w-3 h-3" strokeWidth={1.75} />
                          <span>Active</span>
                        </span>
                      )}
                    </div>
                    {defunctReason && (
                      <p className="text-xs text-rose-600 dark:text-rose-400 mt-1 italic">
                        Reason: {defunctReason}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {businessStatus === 'defunct' ? (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleSaveBusinessStatus('active', null)}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-all cursor-pointer"
                      >
                        Reactivate (Mark Active)
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          const reason = prompt('Reason for marking permanently closed/defunct (requires explicit permanent closure evidence):', defunctReason || 'Curator verified permanent closure');
                          if (reason !== null) {
                            handleSaveBusinessStatus('defunct', reason || 'Curator marked permanently defunct');
                          }
                        }}
                        className="px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/25 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                        title="Mark this business as permanently defunct (100% obvious permanent closure only)"
                      >
                        Mark as Permanently Defunct
                      </button>
                    )}
                  </div>
                </div>

                {/* Business Intelligence & Digital Footprint Grid */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.14)] bg-white dark:bg-[#0f172a]/70 space-y-4">
                  <div className="text-xs font-semibold text-slate-900 dark:text-[#f8fafc] uppercase tracking-wider border-b border-slate-100 dark:border-[rgba(148,163,184,0.12)] pb-2 flex items-center gap-2">
                    <Building2 className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                    <span>Enterprise Metadata</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Official Website:
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          defaultValue={entity.website_url || ''}
                          readOnly
                          className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                        />
                        {entity.website_url && (
                          <a
                            href={entity.website_url.startsWith('http') ? entity.website_url : `https://${entity.website_url}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 rounded-lg text-xs font-bold shrink-0 no-underline"
                          >
                            ↗ Visit
                          </a>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Industry Sector:
                      </label>
                      <input
                        type="text"
                        defaultValue={entity.industry_sector || 'Business / Enterprise'}
                        readOnly
                        className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-semibold"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Domain Authority:
                      </label>
                      <div className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-bold text-indigo-600 dark:text-indigo-400">
                        {entity.domain_authority ? `DA ${entity.domain_authority}` : 'Not measured'}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Monthly Organic Pageviews:
                      </label>
                      <div className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-bold text-emerald-600 dark:text-emerald-400">
                        {entity.monthly_pageviews ? entity.monthly_pageviews.toLocaleString() + ' visits/mo' : 'Not measured'}
                      </div>
                    </div>
                  </div>

                  {/* Taxonomy Category */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Directory Category Tag:
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                    >
                      {TAXONOMY.map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>

                  {/* Notes / Collaboration History */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Partner Notes & Collaboration History:
                    </label>
                    <textarea
                      value={funnelNotes}
                      onChange={(e) => setFunnelNotes(e.target.value)}
                      placeholder="Log partnership terms, agreements, past collaborations..."
                      rows={3}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              </>
            ) : (
              /* DEDICATED CREATOR FUNNEL VIEW */
              <>
                {/* Visual Funnel Position Progress Banner */}
                <div className="p-4 rounded-xl bg-gradient-to-r from-slate-900 to-indigo-950 text-white shadow-md space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-indigo-300 font-bold">
                        Current Funnel Position
                      </div>
                      <div className="text-lg font-black mt-0.5 flex items-center gap-2">
                        <span>{entity.funnel_stage_label || 'Just Applied'}</span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-white/20 text-white font-medium">
                          {entity.funnel_progress ?? 10}%
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-300 font-semibold">Archived Date Applied</div>
                      <div className="text-sm font-bold text-white">
                        {dateApplied || entity.date_applied || 'Not recorded'}
                      </div>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full bg-white/20 rounded-full h-2 overflow-hidden">
                    <div
                      className={`h-2 rounded-full transition-all duration-500 ${
                        funnelColor === 'RED'
                          ? 'bg-rose-500'
                          : (entity.funnel_progress ?? 10) >= 95
                          ? 'bg-emerald-400'
                          : (entity.funnel_progress ?? 10) >= 75
                          ? 'bg-purple-400'
                          : 'bg-indigo-400'
                      }`}
                      style={{ width: `${Math.max(6, entity.funnel_progress ?? 10)}%` }}
                    ></div>
                  </div>
                </div>

                {/* Operational Business Status & Defunct Handling */}
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.14)] bg-slate-50 dark:bg-[#0f172a] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5 flex-wrap">
                      <span>Operational Status:</span>
                      {businessStatus === 'defunct' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25">
                          <Ban className="w-3 h-3" strokeWidth={1.75} />
                          <span>Permanently Closed / Defunct</span>
                        </span>
                      ) : businessStatus === 'needs_review' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                          <AlertTriangle className="w-3 h-3" strokeWidth={1.75} />
                          <span>Needs Review</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                          <Check className="w-3 h-3" strokeWidth={1.75} />
                          <span>Active</span>
                        </span>
                      )}
                    </div>
                    {defunctReason && (
                      <p className="text-xs text-rose-600 dark:text-rose-400 mt-1 italic">
                        Reason: {defunctReason}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {businessStatus === 'defunct' ? (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleSaveBusinessStatus('active', null)}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
                      >
                        Reactivate (Mark Active)
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          const reason = prompt('Reason for marking permanently closed/defunct (requires explicit permanent closure evidence):', defunctReason || 'Curator verified permanent closure');
                          if (reason !== null) {
                            handleSaveBusinessStatus('defunct', reason || 'Curator marked permanently defunct');
                          }
                        }}
                        className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800 rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
                        title="Mark this business as permanently defunct (100% obvious permanent closure only)"
                      >
                        Mark as Permanently Defunct
                      </button>
                    )}
                  </div>
                </div>

                {/* Step 1: 5-Column Call Status & Color Code Grid */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 flex items-center justify-center text-[11px]">1</span>
                      <span>Spreadsheet Call Status & Color Key</span>
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">5 Funnel States</span>
                  </div>

                  {/* Compact 5-Column Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <button
                      type="button"
                      onClick={() => { setFunnelColor('PURPLE'); setHadFirstCall(false); }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        funnelColor === 'PURPLE'
                          ? 'border-violet-500 bg-violet-50 dark:bg-violet-950/40 ring-2 ring-violet-500/20'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/40'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-violet-500 shrink-0"></span>
                        <span className="text-[11px] font-bold text-violet-900 dark:text-violet-300">PURPLE</span>
                      </div>
                      <div className="text-[10px] text-slate-600 dark:text-slate-300 font-semibold leading-tight">
                        Reach Out (Send App)
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => { setFunnelColor('GREEN'); setHadFirstCall(false); }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        funnelColor === 'GREEN'
                          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 ring-2 ring-emerald-500/20'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/40'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0"></span>
                        <span className="text-[11px] font-bold text-emerald-900 dark:text-emerald-300">GREEN</span>
                      </div>
                      <div className="text-[10px] text-slate-600 dark:text-slate-300 font-semibold leading-tight">
                        Need 1st Call
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => { setFunnelColor('ORANGE'); setHadFirstCall(false); }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        funnelColor === 'ORANGE'
                          ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 ring-2 ring-amber-500/20'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/40'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0"></span>
                        <span className="text-[11px] font-bold text-amber-900 dark:text-amber-300">ORANGE</span>
                      </div>
                      <div className="text-[10px] text-slate-600 dark:text-slate-300 font-semibold leading-tight">
                        Missed 1st Call
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => { setFunnelColor('BLUE'); setHadFirstCall(true); }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        funnelColor === 'BLUE'
                          ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 ring-2 ring-blue-500/20'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/40'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0"></span>
                        <span className="text-[11px] font-bold text-blue-900 dark:text-blue-300">BLUE</span>
                      </div>
                      <div className="text-[10px] text-slate-600 dark:text-slate-300 font-semibold leading-tight">
                        Call Done / Interested
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => { setFunnelColor('RED'); setHadFirstCall(true); }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        funnelColor === 'RED'
                          ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 ring-2 ring-rose-500/20'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/40'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0"></span>
                        <span className="text-[11px] font-bold text-rose-900 dark:text-rose-300">RED</span>
                      </div>
                      <div className="text-[10px] text-slate-600 dark:text-slate-300 font-semibold leading-tight">
                        Not Interested
                      </div>
                    </button>
                  </div>

                  {/* Date Applied Archive */}
                  <div className="pt-2 flex items-center gap-3">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Date Applied:
                    </label>
                    <input
                      type="date"
                      value={dateApplied}
                      onChange={(e) => setDateApplied(e.target.value)}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                    <span className="text-[11px] text-slate-400">Archived from Column A Timestamp</span>
                  </div>
                </div>

                {/* Step 2: Terms & Conditions Workflow */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 flex items-center justify-center text-[11px]">2</span>
                      <span>Terms & Conditions Workflow (Main Completion Gate)</span>
                    </span>
                    <span className="text-[11px] text-teal-600 dark:text-teal-400 font-bold">100% Funnel Trigger</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/30">
                      <input
                        type="checkbox"
                        checked={sentTerms}
                        onChange={(e) => setSentTerms(e.target.checked)}
                        className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <div>
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-200">Sent Terms & Conditions</div>
                        <div className="text-[11px] text-slate-500">T&C document emailed to applicant (80%)</div>
                      </div>
                    </label>

                    <label className="flex items-center gap-2.5 p-3 rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50/50 dark:bg-teal-950/20 cursor-pointer hover:bg-teal-50 dark:hover:bg-teal-900/30">
                      <input
                        type="checkbox"
                        checked={agreedTerms}
                        onChange={(e) => setAgreedTerms(e.target.checked)}
                        className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500"
                      />
                      <div>
                        <div className="text-xs font-bold text-teal-900 dark:text-teal-200 flex items-center gap-1.5">
                          <span>Agreed to Terms & Conditions</span>
                          <span className="text-[10px] px-1.5 py-0.2 bg-teal-200 dark:bg-teal-800 text-teal-900 dark:text-teal-100 rounded-full font-bold">100% Complete</span>
                        </div>
                        <div className="text-[11px] text-slate-500">Primary trigger marking creator as Fully Completed</div>
                      </div>
                    </label>
                  </div>

                  {agreedTerms && (
                    <div className="p-3 rounded-lg bg-teal-50 dark:bg-teal-500/10 border border-teal-300 dark:border-teal-500/25 text-teal-900 dark:text-teal-200 text-xs font-medium flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-teal-400 shrink-0" strokeWidth={1.75} />
                      <span><strong>100% Fully Completed:</strong> Agreeing to Terms places this creator into the core completed cohort.</span>
                    </div>
                  )}

                  {/* Agreed Terms Notes */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Agreement Details / Custom Notes (e.g. "wants to be paid", "too busy right now"):
                    </label>
                    <input
                      type="text"
                      value={agreedTermsRaw}
                      onChange={(e) => setAgreedTermsRaw(e.target.value)}
                      placeholder="Notes on agreement or negotiation..."
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Step 3: Second Call Milestone */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 space-y-2">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 flex items-center justify-center text-[11px]">3</span>
                      <span>Second Call (Tracked Milestone)</span>
                    </span>
                    <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold">Optional editorial call</span>
                  </div>

                  <label className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/30">
                    <input
                      type="checkbox"
                      checked={hadSecondCall}
                      onChange={(e) => setHadSecondCall(e.target.checked)}
                      className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200">Completed 2nd Call</div>
                      <div className="text-[11px] text-slate-500">Held with editorial & production team</div>
                    </div>
                  </label>
                </div>

                {/* Step 4: Secondary Post-Onboarding Checklist */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 flex items-center justify-center text-[11px]">4</span>
                      <span>Secondary Post-Onboarding Checklist</span>
                    </span>
                    <span className="text-[11px] text-teal-600 dark:text-teal-400 font-bold">Independent Tracker</span>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    These follow-on milestones track secondary deliverables & exclusive representation without altering or blocking the creator's 100% Fully Completed status.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/30">
                      <input
                        type="checkbox"
                        checked={postProfileVerified}
                        onChange={(e) => setPostProfileVerified(e.target.checked)}
                        className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                      />
                      <div>
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-emerald-500" strokeWidth={1.75} />
                          <span>Profile Verified</span>
                          {postProfileVerified && <span className="text-[10px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.2 rounded font-semibold">Verified</span>}
                        </div>
                        <div className="text-[11px] text-slate-500">All social profiles checked &amp; verified</div>
                      </div>
                    </label>

                    <label className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/30">
                      <input
                        type="checkbox"
                        checked={postDeliverablesSubmitted}
                        onChange={(e) => {
                          setPostDeliverablesSubmitted(e.target.checked);
                          setConfirmedRequirements(e.target.checked);
                        }}
                        className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500"
                      />
                      <div>
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <Package className="w-3.5 h-3.5 text-teal-400" strokeWidth={1.75} />
                          <span>Deliverables In</span>
                          {postDeliverablesSubmitted && <span className="text-[10px] bg-teal-500/15 text-teal-700 dark:text-teal-300 px-1.5 py-0.2 rounded font-semibold">Received</span>}
                        </div>
                        <div className="text-[11px] text-slate-500">Requirements, assets &amp; video footage submitted</div>
                      </div>
                    </label>
                  </div>

                  {/* Exclusivity Agreement Selector */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-700">
                    <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                      Exclusive Agency Representation Status:
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => { setExclusivityStatus('none'); setSignedExclusive(false); }}
                        className={`p-2.5 rounded-lg border text-xs font-semibold text-left transition-all cursor-pointer ${
                          exclusivityStatus === 'none'
                            ? 'border-slate-400 bg-slate-100 dark:bg-slate-700 text-slate-900 dark:text-white ring-2 ring-slate-400/20'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 hover:bg-slate-50 dark:text-slate-300'
                        }`}
                      >
                        <div className="font-bold">Standard</div>
                        <div className="text-[10px] text-slate-500">Non-exclusive creator</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => { setExclusivityStatus('interested'); setSignedExclusive(false); }}
                        className={`p-2.5 rounded-lg border text-xs font-semibold text-left transition-all cursor-pointer ${
                          exclusivityStatus === 'interested'
                            ? 'border-indigo-500 bg-indigo-50 dark:bg-[rgba(99,102,241,0.16)] text-indigo-900 dark:text-indigo-200 ring-1 ring-indigo-500/30'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 hover:bg-slate-50 dark:text-slate-300'
                        }`}
                      >
                        <div className="font-bold flex items-center gap-1.5">
                          <Star className="w-3.5 h-3.5 text-indigo-400" strokeWidth={1.75} />
                          <span>Interested</span>
                        </div>
                        <div className="text-[10px] text-slate-500">Requested exclusive agent call</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => { setExclusivityStatus('signed_exclusive'); setSignedExclusive(true); }}
                        className={`p-2.5 rounded-lg border text-xs font-semibold text-left transition-all cursor-pointer ${
                          exclusivityStatus === 'signed_exclusive'
                            ? 'border-amber-500 bg-amber-50 dark:bg-amber-500/10 text-amber-900 dark:text-amber-200 ring-1 ring-amber-500/30'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 hover:bg-slate-50 dark:text-slate-300'
                        }`}
                      >
                        <div className="font-bold flex items-center gap-1.5">
                          <Award className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
                          <span>Signed Exclusive</span>
                        </div>
                        <div className="text-[10px] text-slate-500">Signed exclusive agreement</div>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Disciplines & Categories Decipherer Review */}
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 space-y-3">
                  <div className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    Disciplines Sentence Decipherer & Category
                  </div>

                  {/* Deciphered Discipline Badges */}
                  <div>
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Deciphered Canonical Disciplines:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(entity.disciplines && entity.disciplines.length > 0) ? (
                        entity.disciplines.map((d, i) => (
                          <span key={i} className="px-2 py-0.5 rounded text-xs font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                            {d}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-slate-400">None extracted</span>
                      )}
                    </div>
                  </div>

                  {/* Raw Applicant Submission */}
                  {entity.raw_disciplines && (
                    <div>
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        Original Raw Discipline Submission (Archived):
                      </div>
                      <div className="p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 italic">
                        "{entity.raw_disciplines}"
                      </div>
                    </div>
                  )}

                  {/* Category selector */}
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Industry Category:
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                    >
                      {TAXONOMY.map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Operator Funnel Notes */}
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Funnel Notes & Call Outcomes:
                  </label>
                  <textarea
                    value={funnelNotes}
                    onChange={(e) => setFunnelNotes(e.target.value)}
                    placeholder="Log notes from calls, next steps, feedback..."
                    rows={3}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </>
            )}
          </form>
        )}

        {/* TAB 2: CONNECTED SOCIAL HANDLES */}
        {activeTab === 'socials' && (
          <form onSubmit={handleSaveSocials} className="p-6 overflow-y-auto space-y-5 flex-1">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Connected Platforms & Live Scraping
              </div>
              <button
                type="button"
                onClick={handleVerifyAll}
                disabled={verifyingAll || saving}
                className="px-3 py-1.5 bg-[#4f46e5] hover:bg-[#4338ca] disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{verifyingAll ? 'Verifying All...' : 'Verify All Platforms Live'}</span>
              </button>
            </div>

            {/* Platforms List */}
            <div className="space-y-4">
              {PLATFORMS.map(p => {
                const platformAccounts = accounts.filter(a => a.platform === p.key);

                return (
                  <div
                    key={p.key}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {ICONS[p.key]}
                        <span className="text-xs font-bold text-slate-900 dark:text-white">{p.name}</span>
                        {platformAccounts.filter(a => a.handle).length > 1 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                            {platformAccounts.filter(a => a.handle).length} accounts
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAddPlatformAccount(p.key)}
                        className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 flex items-center gap-1 cursor-pointer"
                      >
                        <span>+</span>
                        <span>Add another {p.name}</span>
                      </button>
                    </div>

                    <div className="space-y-2 pt-1">
                      {platformAccounts.map((item, accIdx) => {
                        const isVerifying = verifyingId === item._key;
                        const hasHandle = Boolean(item.handle && item.handle.trim());

                        return (
                          <div
                            key={item._key}
                            className={`p-2.5 rounded-lg border flex flex-col sm:flex-row sm:items-center gap-2.5 transition-all ${
                              item.isUnreachable
                                ? 'border-rose-300 bg-rose-50/40 dark:border-rose-800 dark:bg-rose-950/20'
                                : item.source === 'scraped'
                                ? 'border-emerald-200 bg-emerald-50/20 dark:border-emerald-800/60 dark:bg-emerald-950/10'
                                : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40'
                            }`}
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between mb-1">
                                <div className="flex items-center gap-1">
                                  <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                    {accIdx > 0 ? `Account #${accIdx + 1}` : 'Handle'}
                                  </span>
                                  {hasHandle && (
                                    <a
                                      href={`${p.baseUrl}${item.handle.replace(/^@/, '')}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-[10px] text-indigo-500 hover:text-indigo-700 inline-flex items-center gap-0.5 ml-1"
                                      title={`Open ${p.name} profile`}
                                    >
                                      ↗
                                    </a>
                                  )}
                                </div>

                                {item.isUnreachable ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.2 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-300">
                                    <AlertTriangle className="w-2.5 h-2.5" strokeWidth={1.75} />
                                    <span>Needs Fix</span>
                                  </span>
                                ) : item.source === 'scraped' ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.2 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                    <span>Verified</span>
                                  </span>
                                ) : item.handleSource === 'manual' ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.2 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300">
                                    <Lock className="w-2.5 h-2.5" strokeWidth={1.75} />
                                    <span>Manual</span>
                                  </span>
                                ) : hasHandle ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                    <FileText className="w-2.5 h-2.5" strokeWidth={1.75} />
                                    <span>Sheet</span>
                                  </span>
                                ) : null}
                              </div>

                              <div className="relative">
                                {p.prefix && (
                                  <span className="absolute inset-y-0 left-0 flex items-center pl-2.5 text-slate-400 text-xs font-semibold">
                                    {p.prefix}
                                  </span>
                                )}
                                <input
                                  type="text"
                                  value={item.handle}
                                  onChange={(e) => handleAccountChange(item._key, 'handle', e.target.value)}
                                  placeholder={`Enter ${p.name} handle...`}
                                  className={`w-full py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white ${
                                    p.prefix ? 'pl-6 pr-2.5' : 'px-2.5'
                                  }`}
                                />
                              </div>
                            </div>

                            <div className="w-full sm:w-64 flex items-center gap-1.5 shrink-0">
                              <div className="flex-1">
                                <div className="text-[10px] text-slate-400 dark:text-slate-500 font-semibold mb-1">
                                  Followers
                                </div>
                                <input
                                  type="text"
                                  value={item.followers}
                                  onChange={(e) => handleAccountChange(item._key, 'followers', e.target.value)}
                                  placeholder="0"
                                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                                />
                              </div>

                              <div className="flex flex-col justify-end pt-4">
                                <button
                                  type="button"
                                  onClick={() => handleVerifyAccount(item)}
                                  disabled={isVerifying || !hasHandle || verifyingAll}
                                  className="px-2.5 py-1.5 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-600 disabled:opacity-40 flex items-center gap-1 cursor-pointer"
                                  title="Live verify handle"
                                >
                                  {isVerifying ? (
                                    <RefreshCw className="w-3 h-3 animate-spin" strokeWidth={1.75} />
                                  ) : (
                                    <Zap className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
                                  )}
                                  <span>Verify</span>
                                </button>
                              </div>

                              {(platformAccounts.length > 1 || item.id) && (
                                <div className="flex flex-col justify-end pt-4">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveAccount(item)}
                                    className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg cursor-pointer"
                                    title="Remove this account"
                                  >
                                    <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Total Calculated Reach */}
            <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                Total Calculated Reach:
              </span>
              <span className="text-sm font-black text-slate-900 dark:text-white">
                {currentTotal.toLocaleString()} followers
              </span>
            </div>
          </form>
        )}

        {/* Tab 3: 12-Question Brand Partnership Survey */}
        {activeTab === 'survey' && (
          <form onSubmit={handleSaveSurvey} className="flex-1 overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-700">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-[#f8fafc] flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-slate-400" strokeWidth={1.75} />
                  <span>12-Question Brand Partnership Survey</span>
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Creator-submitted commercial rates, brand restrictions, turnaround commitments &amp; exclusivity preferences.
                </p>
              </div>
              <span className={`text-[11px] font-medium px-2.5 py-0.5 rounded-md border ${
                brandSurveyCompleted || Object.keys(brandSurvey || {}).length > 0
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                  : 'bg-slate-100 text-slate-500 dark:bg-[#0f172a] dark:text-slate-400 border-slate-200 dark:border-[rgba(148,163,184,0.14)]'
              }`}>
                {brandSurveyCompleted || Object.keys(brandSurvey || {}).length > 0 ? 'Survey On File' : 'Pending Survey'}
              </span>
            </div>

            {/* Section 1: Commercial Rates & Commitment Terms */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.14)] bg-white dark:bg-[#0f172a]/70 space-y-3">
              <span className="text-xs font-semibold text-slate-900 dark:text-[#f8fafc] uppercase tracking-wider flex items-center gap-1.5">
                <DollarSign className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                <span>Commercial Rates &amp; Turnaround</span>
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Minimum Rate for Brand Campaign:
                  </label>
                  <input
                    type="text"
                    value={brandSurvey?.minimum_rate || ''}
                    onChange={(e) => setBrandSurvey(prev => ({ ...prev, minimum_rate: e.target.value }))}
                    placeholder="e.g. $500 cash / $300 + keep product"
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Turnaround Commitment Timeframe:
                  </label>
                  <input
                    type="text"
                    value={brandSurvey?.turnaround_timeframe || ''}
                    onChange={(e) => setBrandSurvey(prev => ({ ...prev, turnaround_timeframe: e.target.value }))}
                    placeholder="e.g. within 2 weeks"
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Willing to Read Exact Copy Provided by Brand:
                  </label>
                  <input
                    type="text"
                    value={brandSurvey?.willing_read_copy || ''}
                    onChange={(e) => setBrandSurvey(prev => ({ ...prev, willing_read_copy: e.target.value }))}
                    placeholder="e.g. Yes"
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Leave Assets Up for Minimum 180 Days:
                  </label>
                  <input
                    type="text"
                    value={brandSurvey?.keep_assets_180_days || ''}
                    onChange={(e) => setBrandSurvey(prev => ({ ...prev, keep_assets_180_days: e.target.value }))}
                    placeholder="e.g. Yes"
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Send Analytics Whenever Requested (48h Turnaround):
                  </label>
                  <input
                    type="text"
                    value={brandSurvey?.send_analytics_48h || ''}
                    onChange={(e) => setBrandSurvey(prev => ({ ...prev, send_analytics_48h: e.target.value }))}
                    placeholder="e.g. Yes"
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Keep All Campaign Opportunities Confidential:
                  </label>
                  <input
                    type="text"
                    value={brandSurvey?.confidentiality_agreed || ''}
                    onChange={(e) => setBrandSurvey(prev => ({ ...prev, confidentiality_agreed: e.target.value }))}
                    placeholder="e.g. Yes"
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Channel Stats & Verified Metrics */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.14)] bg-white dark:bg-[#0f172a]/70 space-y-3">
              <span className="text-xs font-semibold text-slate-900 dark:text-[#f8fafc] uppercase tracking-wider flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                <span>Primary Channel &amp; Video Analytics</span>
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Primary Social Media Channel:
                  </label>
                  <input
                    type="text"
                    value={brandSurvey?.primary_channel || ''}
                    onChange={(e) => setBrandSurvey(prev => ({ ...prev, primary_channel: e.target.value }))}
                    placeholder="e.g. Instagram"
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Posting Frequency:
                  </label>
                  <input
                    type="text"
                    value={brandSurvey?.post_frequency || ''}
                    onChange={(e) => setBrandSurvey(prev => ({ ...prev, post_frequency: e.target.value }))}
                    placeholder="e.g. Daily, 3-4x/week"
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Follower Count on Primary Channel:
                  </label>
                  <input
                    type="text"
                    value={brandSurvey?.channel_followers || ''}
                    onChange={(e) => setBrandSurvey(prev => ({ ...prev, channel_followers: e.target.value }))}
                    placeholder="e.g. 25000"
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Audience Gender Breakdown:
                  </label>
                  <input
                    type="text"
                    value={brandSurvey?.gender_breakdown || ''}
                    onChange={(e) => setBrandSurvey(prev => ({ ...prev, gender_breakdown: e.target.value }))}
                    placeholder="e.g. 80% Female / 20% Male"
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    30-Day Avg Views on Last 10 Videos:
                  </label>
                  <input
                    type="text"
                    value={brandSurvey?.avg_views_last_10 || ''}
                    onChange={(e) => setBrandSurvey(prev => ({ ...prev, avg_views_last_10: e.target.value }))}
                    placeholder="e.g. 150K"
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Send Direct Platform Screenshots:
                  </label>
                  <input
                    type="text"
                    value={brandSurvey?.agree_screenshots || ''}
                    onChange={(e) => setBrandSurvey(prev => ({ ...prev, agree_screenshots: e.target.value }))}
                    placeholder="e.g. Yes"
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {/* Section 3: Formats, Opportunities & Whitelisted Brands */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-[rgba(148,163,184,0.14)] bg-white dark:bg-[#0f172a]/70 space-y-3">
              <span className="text-xs font-semibold text-slate-900 dark:text-[#f8fafc] uppercase tracking-wider flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
                <span>Partnership Formats &amp; Restrictions</span>
              </span>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Partnership Opportunities Available to Participate In:
                </label>
                <textarea
                  rows={2}
                  value={brandSurvey?.partnership_opportunities || ''}
                  onChange={(e) => setBrandSurvey(prev => ({ ...prev, partnership_opportunities: e.target.value }))}
                  placeholder="e.g. :15s Read, :30s Read with Promo Code, Product Placement, Full Review..."
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Disapproved Brands, Industries, or Existing Exclusive Deals:
                </label>
                <textarea
                  rows={2}
                  value={brandSurvey?.disallowed_brands || ''}
                  onChange={(e) => setBrandSurvey(prev => ({ ...prev, disallowed_brands: e.target.value }))}
                  placeholder="Note: Anything not listed here will be explicitly whitelisted..."
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Links to Prior Deals & Sales Examples for Brands:
                </label>
                <input
                  type="text"
                  value={brandSurvey?.prior_deals_links || ''}
                  onChange={(e) => setBrandSurvey(prev => ({ ...prev, prior_deals_links: e.target.value }))}
                  placeholder="URLs to past sponsored videos or brand collaborations..."
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Section 4: StreamHorse Exclusive Agent Representation */}
            <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-500/25 bg-amber-50/50 dark:bg-[#0f172a] space-y-2">
              <span className="text-xs font-semibold text-amber-900 dark:text-amber-200 uppercase tracking-wider flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
                <span>Exclusive Brand Partnership Agent Preference</span>
              </span>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                &quot;Would you like to make StreamHorse your exclusive brand partnership agent, proactively representing and supporting you across all projects?&quot;
              </p>
              <div className="flex items-center gap-3 pt-1">
                <input
                  type="text"
                  value={brandSurvey?.exclusive_agent_interest || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setBrandSurvey(prev => ({ ...prev, exclusive_agent_interest: val }));
                    if (val.toLowerCase().includes('yes') && exclusivityStatus === 'none') {
                      setExclusivityStatus('interested');
                    }
                  }}
                  placeholder="e.g. Yes / Interested / Schedule Call"
                  className="w-full sm:w-64 px-3 py-1.5 text-xs rounded-lg border border-amber-300 dark:border-[rgba(148,163,184,0.2)] bg-white dark:bg-[#131c31] text-slate-900 dark:text-white font-medium"
                />
                {brandSurvey?.exclusive_agent_interest && brandSurvey.exclusive_agent_interest.toLowerCase().includes('yes') && (
                  <span className="text-xs font-semibold text-amber-800 dark:text-amber-200 flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
                    <span>Exclusive Agent Call Requested</span>
                  </span>
                )}
              </div>
            </div>
          </form>
        )}

        {/* Pinned Sticky Modal Footer */}
        <div className="p-4 border-t border-slate-200 dark:border-[rgba(148,163,184,0.14)] bg-slate-50/95 dark:bg-[#0f172a] backdrop-blur-sm flex items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xs sm:max-w-md">
            {activeTab === 'funnel' && (entity.entity_type === 'partner' ? 'Editing partner metadata & notes' : 'Editing funnel position & milestones')}
            {activeTab === 'socials' && 'Editing social platform handles'}
            {activeTab === 'survey' && 'Editing 12-question brand survey'}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#162033] rounded-lg cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleMasterSave}
              disabled={saving || savingFunnel || savingSurvey}
              className="px-5 py-2 bg-[#4f46e5] hover:bg-[#4338ca] disabled:opacity-50 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{saving || savingFunnel || savingSurvey ? 'Saving Changes...' : 'Save Changes'}</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
