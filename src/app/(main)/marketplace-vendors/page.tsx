"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { userApiService } from "@/services/user-api-service";
import { publicApiService } from "@/services/public-api-service";
import {
  AdminEventVendorProfile,
  EventVendorReviewStatus,
  marketplaceApiService,
} from "@/services/marketplace-api-service";
import { normalizeExternalWebLink } from "@/helpers/external-web-link";
import { ReadOnlyComplianceSnapshot } from "@/components/read-only-compliance-snapshot";

const CATEGORY_LABELS: Record<string, string> = {
  ARTISANS_CRAFTERS: "Artisans and Crafters",
  APPAREL_ACCESSORIES: "Apparel and Accessory Vendors",
  COMMERCIAL_RETAIL: "Commercial and Retail Vendors",
  LOCAL_MAKERS_SPECIALTY: "Local Makers and Specialty Goods",
};

export default function MarketplaceVendorsPage() {
  const [status, setStatus] = useState<EventVendorReviewStatus | "">("PENDING_REVIEW");
  const [selected, setSelected] = useState<AdminEventVendorProfile | null>(null);
  const [reason, setReason] = useState("");
  const [reactivatingTerminalId, setReactivatingTerminalId] = useState<string | null>(null);
  const [referralCode, setReferralCode] = useState("");
  const [savingReferralCode, setSavingReferralCode] = useState(false);
  const [foodVendorPlanId, setFoodVendorPlanId] = useState("");
  const [convertingToFoodVendor, setConvertingToFoodVendor] = useState(false);
  const listQuery = useQuery({
    queryKey: ["marketplace-vendors", status],
    queryFn: () => marketplaceApiService.listEventVendorProfiles(status),
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 30_000,
  });
  const detailQuery = useQuery({
    queryKey: ["marketplace-vendor", selected?.profile_id],
    queryFn: () => marketplaceApiService.getEventVendorProfile(selected!.profile_id),
    enabled: !!selected,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const foodPlansQuery = useQuery({
    queryKey: ["food-vendor-plans"],
    queryFn: () => publicApiService.getPlanList("", 1, 100),
    staleTime: 5 * 60_000,
  });
  const profileValue = listQuery.data?.data?.data?.profileList;
  const profiles = Array.isArray(profileValue) ? profileValue : [];
  const detail = detailQuery.data?.data?.data;
  const foodVendorPlans = (foodPlansQuery.data?.data?.data?.planList || []).filter(
    (plan: any) =>
      plan?.slug !== "SUB_MARKETPLACE_VENDOR" &&
      plan?.capabilities?.vendorSubtype !== "EVENT_VENDOR" &&
      !plan?.capabilities?.eventVendorOnly,
  );
  useEffect(() => {
    setReferralCode(detail?.eventVendorProfile?.vendor_user_id?.referralCode || "");
    setFoodVendorPlanId("");
  }, [detail?.eventVendorProfile?.vendor_user_id?._id, detail?.eventVendorProfile?.vendor_user_id?.referralCode]);

  const review = async (reviewStatus: "APPROVED" | "REJECTED") => {
    if (!selected) return;
    if (reviewStatus === "REJECTED" && !reason.trim()) {
      toast.error("Enter a rejection reason.");
      return;
    }
    try {
      await marketplaceApiService.reviewEventVendorProfile(selected.profile_id, reviewStatus, reason.trim());
      toast.success(`Marketplace Vendor ${reviewStatus.toLowerCase()}.`);
      setSelected(null);
      setReason("");
      await listQuery.refetch();
    } catch {
      toast.error("Unable to update this Marketplace Vendor. Please try again.");
    }
  };

  const requireTapToPayReactivation = async (terminalId: string) => {
    if (!selected) return;
    setReactivatingTerminalId(terminalId);
    try {
      await marketplaceApiService.updateEventVendorTapToPayTerminal(
        selected.profile_id,
        terminalId,
        "REQUIRE_REACTIVATION",
        "Requested by RTC support",
      );
      toast.success("Tap to Pay reactivation request sent.");
      await detailQuery.refetch();
    } catch {
      toast.error("Unable to request Tap to Pay reactivation.");
    } finally {
      setReactivatingTerminalId(null);
    }
  };
  const saveReferralCode = async () => {
    const userId = detail?.eventVendorProfile?.vendor_user_id?._id;
    if (!userId) return;
    setSavingReferralCode(true);
    try {
      await userApiService.assignReferralCode(userId, referralCode.trim());
      toast.success(referralCode.trim() ? "Referral code updated." : "Referral code cleared.");
      await detailQuery.refetch();
      await listQuery.refetch();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Unable to update referral code.");
    } finally { setSavingReferralCode(false); }
  };
  const convertToFoodVendor = async () => {
    if (!selected || !foodVendorPlanId) {
      toast.error("Select the food-vendor plan first.");
      return;
    }
    const plan = foodVendorPlans.find((item: any) => item._id === foodVendorPlanId);
    if (!window.confirm(`Convert this Marketplace Vendor to a Food Vendor on the ${plan?.name || "selected"} plan? Their Marketplace profile will be archived, not deleted.`)) return;
    setConvertingToFoodVendor(true);
    try {
      await marketplaceApiService.convertEventVendorToFoodVendor(selected.profile_id, foodVendorPlanId);
      toast.success("Vendor converted to Food Vendor. Their Marketplace profile was archived.");
      setSelected(null);
      setFoodVendorPlanId("");
      await listQuery.refetch();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Unable to convert this vendor.");
    } finally {
      setConvertingToFoodVendor(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold">Marketplace Vendors</h1>
        <select className="rounded border p-2" value={status} onChange={(event) => setStatus(event.target.value as EventVendorReviewStatus | "")}>
          <option value="">All</option>
          <option value="PENDING_REVIEW">Pending</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="DRAFT">Draft</option>
        </select>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          {listQuery.isLoading ? <p>Loading Marketplace Vendors…</p> : null}
          {listQuery.isError ? (
            <div className="rounded border border-red-200 bg-red-50 p-4 text-red-800">
              <p>Marketplace Vendors could not be loaded.</p>
              <Button className="mt-3" variant="outline" onClick={() => listQuery.refetch()}>Retry</Button>
            </div>
          ) : null}
          {!listQuery.isLoading && !listQuery.isError ? profiles.map((profile) => {
            const vendorTypes = Array.isArray(profile.vendor_types) ? profile.vendor_types : [];
            const vendorUser = profile.vendor_user_id || null;
            return (
            <button key={profile.profile_id} className="w-full rounded-lg border bg-white p-4 text-left" onClick={() => setSelected(profile)}>
              <div className="font-semibold">{profile.business_name || "Incomplete Marketplace Vendor"}</div>
              <div>{vendorUser ? `${vendorUser.firstName || ""} ${vendorUser.lastName || ""} · ${vendorUser.email || "No email"}` : "Vendor account unavailable"}</div>
              <div className="text-sm text-slate-600">{vendorTypes.join(", ") || "No vendor type"} · {profile.review_status === "PENDING_REVIEW" && Number(profile.submission_count || 0) > 1 ? "RESUBMITTED" : profile.review_status}</div>
              <div className="text-sm text-slate-500">Submitted: {profile.submitted_at ? new Date(profile.submitted_at).toLocaleString() : "Not submitted"}</div>
            </button>
          );}) : null}
          {!listQuery.isLoading && !listQuery.isError && !profiles.length ? <p>No Marketplace Vendor profiles match this status.</p> : null}
        </div>
        {selected && detail?.eventVendorProfile ? (
          <div className="rounded-lg border bg-white p-5">
            <h2 className="text-2xl font-semibold">{detail.eventVendorProfile.business_name}</h2>
            <p className="mt-2">{detail.eventVendorProfile.business_description}</p>
            <p className="mt-2"><strong>Types:</strong> {(detail.eventVendorProfile.vendor_types || []).join(", ") || "None"}</p>
            <p><strong>Categories:</strong> {(detail.eventVendorProfile.merchandise_categories || []).map((item) => CATEGORY_LABELS[item] || item).join(", ") || "None"}</p>
            <p><strong>Contact:</strong> {detail.eventVendorProfile.vendor_user_id?.email || "Vendor account unavailable"}</p>
            <div className="mt-4 rounded border border-amber-300 bg-amber-50 p-3">
              <h3 className="font-semibold">Convert to Food Vendor</h3>
              <p className="mt-1 text-sm text-slate-700">Use only when this account selected the Marketplace plan by mistake. This creates a food-vendor profile and archives the Marketplace profile; it does not delete the account or its history.</p>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <div className="w-full max-w-sm space-y-2">
                  <label className="text-sm font-medium">Food-vendor plan</label>
                  <select className="w-full rounded border bg-white p-2" value={foodVendorPlanId} onChange={(event) => setFoodVendorPlanId(event.target.value)} disabled={convertingToFoodVendor || foodPlansQuery.isLoading}>
                    <option value="">{foodPlansQuery.isLoading ? "Loading plans…" : "Select a plan"}</option>
                    {foodVendorPlans.map((plan: any) => <option key={plan._id} value={plan._id}>{plan.name}</option>)}
                  </select>
                </div>
                <Button variant="outline" disabled={!foodVendorPlanId || convertingToFoodVendor} onClick={convertToFoodVendor}>
                  {convertingToFoodVendor ? "Converting…" : "Convert to Food Vendor"}
                </Button>
              </div>
            </div>
            <div className="mt-4 rounded border p-3"><h3 className="font-semibold">Referral Attribution</h3><p className="mt-1 text-sm text-slate-600">Admin-only. This is not shown in the Marketplace Vendor profile.</p><div className="mt-3 flex flex-wrap items-end gap-3"><div className="w-full max-w-sm space-y-2"><label className="text-sm font-medium">Referral Code</label><Input value={referralCode} onChange={(event) => setReferralCode(event.target.value.toUpperCase())} placeholder="Leave blank to clear" /></div><Button disabled={savingReferralCode || !detail.eventVendorProfile.vendor_user_id?._id} onClick={saveReferralCode}>{savingReferralCode ? "Saving…" : "Save Referral Code"}</Button></div></div>
            <div className="mt-4 rounded border p-3">
              <h3 className="font-semibold">Tap to Pay Activation</h3>
              <p className="text-sm text-slate-600">Terminal serial suffix: {detail.eventVendorProfile.tap_to_pay_serial_number ? `••••${detail.eventVendorProfile.tap_to_pay_serial_number.slice(-4)}` : "Not activated"}</p>
              {(detail.tapToPayTerminals || []).map((terminal) => (
                <div key={terminal._id} className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded bg-slate-50 p-2 text-sm">
                  <div>
                    <div>{terminal.device_label || "iPhone"} · ••••{terminal.device_id_suffix || "----"}</div>
                    <div>
                      {terminal.status === "PENDING_ACTIVATION"
                        ? "Pending Activation"
                        : terminal.status === "ACTIVE"
                          ? "Active"
                          : "Historical"}
                      {" · "}
                      {terminal.reactivation_required
                        ? "Reactivation required"
                        : terminal.last_activation_status === "SUCCEEDED"
                          ? "SDK activation confirmed"
                          : terminal.last_activation_status === "FAILED"
                            ? "Activation not completed"
                            : "Awaiting SDK confirmation"}
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    disabled={reactivatingTerminalId === terminal._id}
                    onClick={() => requireTapToPayReactivation(terminal._id)}
                  >
                    {reactivatingTerminalId === terminal._id
                      ? "Sending…"
                      : terminal.reactivation_required
                        ? "Resend Reactivation"
                        : "Request Reactivation"}
                  </Button>
                </div>
              ))}
            </div>
            {detail.eventVendorProfile.logo_url ? <img className="mt-3 h-32 w-32 rounded object-contain" src={detail.eventVendorProfile.logo_url} alt="Business logo" /> : null}
            <div className="mt-3 space-y-1">{(detail.eventVendorProfile.social_links || []).map((link) => {
              const href = normalizeExternalWebLink(link);
              return href ? <a key={link} href={href} target="_blank" rel="noreferrer" className="block text-blue-700 underline">{link}</a> : <span key={link} className="block text-slate-500">{link}</span>;
            })}</div>
            <div className="mt-4 grid grid-cols-2 gap-2">{(detail.photoList || []).map((photo) => <div key={photo.photo_id}><img src={photo.file_url} alt={photo.original_name || "Portfolio"} className="h-32 w-full rounded object-cover" /><div className="text-xs">{CATEGORY_LABELS[photo.category || ""] || photo.category}</div></div>)}</div>
            <ReadOnlyComplianceSnapshot snapshot={detail.marketplaceCompliance} />
            {detail.eventVendorProfile.review_status === "PENDING_REVIEW" ? <div className="mt-5 space-y-3"><textarea className="w-full rounded border p-2" placeholder="Rejection reason" value={reason} onChange={(event) => setReason(event.target.value)} /><div className="flex gap-2"><Button onClick={() => review("APPROVED")}>Approve</Button><Button variant="destructive" onClick={() => review("REJECTED")}>Reject</Button></div></div> : null}
            {detail.eventVendorProfile.rejection_reason ? <p className="mt-3 text-red-700">Rejection reason: {detail.eventVendorProfile.rejection_reason}</p> : null}
          </div>
        ) : selected && detailQuery.isLoading ? <p>Loading profile…</p> : selected && detailQuery.isError ? <p className="text-red-700">This Marketplace Vendor profile could not be loaded.</p> : null}
      </div>
    </div>
  );
}
