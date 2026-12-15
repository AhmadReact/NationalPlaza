import { EmailSettingsCard } from "@/components/admin/email-settings-card";
import { WhatsAppSettingsCard } from "@/components/admin/whatsapp-settings-card";
import { StoreSettingsForm } from "@/app/admin/(panel)/settings/store-settings-form";

export default function AdminSettingsPage() {
  return (
    <>
      <StoreSettingsForm />
      <div className="mt-5">
        <WhatsAppSettingsCard />
        <EmailSettingsCard />
      </div>
    </>
  );
}
