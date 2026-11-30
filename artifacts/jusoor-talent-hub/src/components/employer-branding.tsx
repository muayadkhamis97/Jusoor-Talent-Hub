import { useState } from "react";
import { ImagePlus, LoaderCircle, Upload } from "lucide-react";
import {
  getGetEmployerProfileQueryKey, getListJobsQueryKey,
  useGetEmployerProfile, useRequestEmployerLogoUpload, useCompleteEmployerLogoUpload,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { errMsg } from "@/lib/jusoor";
import { useLanguage } from "@/lib/language";

const MAX_LOGO_SIZE = 5 * 1024 * 1024;

function imageType(fileName: string): "image/png" | "image/jpeg" | "image/webp" | null {
  const extension = fileName.toLowerCase().match(/\.[^.]+$/)?.[0];
  if (extension === ".png") return "image/png";
  if (extension === ".jpg" || extension === ".jpeg") return "image/jpeg";
  if (extension === ".webp") return "image/webp";
  return null;
}

export function EmployerBranding() {
  const { t } = useLanguage();
  const profile = useGetEmployerProfile({ query: { queryKey: getGetEmployerProfileQueryKey() } });
  const requestUpload = useRequestEmployerLogoUpload();
  const completeUpload = useCompleteEmployerLogoUpload();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  const uploadLogo = async (file?: File) => {
    if (!file) return;
    const contentType = imageType(file.name);
    if (!contentType || file.size < 1 || file.size > MAX_LOGO_SIZE) {
      toast({ title: t("Could not upload logo"), description: t("Choose a PNG, JPG, or WEBP image up to 5 MB."), variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      const upload = await requestUpload.mutateAsync({
        data: { name: file.name, size: file.size, contentType },
      });
      const response = await fetch(upload.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": contentType },
        body: file,
      });
      if (!response.ok) throw new Error("The company logo could not be uploaded. Please try again.");
      await completeUpload.mutateAsync({ data: { uploadId: upload.uploadId } });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getGetEmployerProfileQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getListJobsQueryKey() }),
      ]);
      toast({ title: t("Company logo updated"), description: t("The logo will appear on your public job listings.") });
    } catch (error) {
      toast({ title: t("Could not upload logo"), description: t(errMsg(error)), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rise rounded-2xl border bg-card p-5 sm:p-6" aria-labelledby="employer-branding-title">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-clay">{t("Employer profile")}</p>
          <h2 id="employer-branding-title" className="mt-1 font-display text-2xl font-light">{t("Company logo")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("Add a logo to your public job listings. PNG, JPG, or WEBP up to 5 MB.")}</p>
        </div>
        <div className="flex items-center gap-4">
          {profile.data?.hasLogo && (
            <img src={`${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/employer/profile/logo`}
              alt={profile.data.logoName ? `${profile.data.logoName} logo` : t("Company logo")}
              className="h-14 w-14 rounded-xl border bg-white object-contain p-1" />
          )}
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2.5 text-sm transition hover:bg-muted focus-within:ring-2 focus-within:ring-clay/30">
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : profile.data?.hasLogo ? <ImagePlus className="h-4 w-4" /> : <Upload className="h-4 w-4" />}
            {t(busy ? "Uploading…" : profile.data?.hasLogo ? "Replace logo" : "Upload logo")}
            <input
              data-testid="input-employer-logo"
              type="file"
              className="sr-only"
              accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
              disabled={busy}
              onChange={(event) => {
                void uploadLogo(event.currentTarget.files?.[0]);
                event.currentTarget.value = "";
              }}
            />
          </label>
        </div>
      </div>
      {profile.error && <p role="status" className="mt-3 text-sm text-destructive">{t(errMsg(profile.error))}</p>}
    </section>
  );
}
