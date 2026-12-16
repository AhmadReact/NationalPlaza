"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  AdminPageHeader,
  AdminPanel,
  AdminPrimaryButton,
} from "@/components/admin/ui";
import {
  useGetStoreProfileQuery,
  useUpdateStoreProfileMutation,
  type StoreProfile,
} from "@/app/admin/(panel)/settings/store/storeSettingsAPI";
import { useAppDispatch } from "@/lib/store/hooks";
import { toast } from "@/lib/store/snackbarSlice";

const fallbackProfile: StoreProfile = {
  companyName: "National Electronics",
  addressLine1: "Thana Bazar",
  city: "Arifwala",
  country: "Pakistan",
  email: "info@nationaleshop.com",
  phone: "+92 334 4376840",
  taxId: "",
  currency: "PKR",
  timezone: "Asia/Karachi",
};

const timezones = ["Asia/Karachi", "UTC"];

const inputClass =
  "w-full rounded-xl border-2 border-brand-900/10 bg-slate-50 px-4 py-2.5 text-sm outline-none transition-colors focus:border-brand-600 focus:bg-white";

function previewMoney(currency: string): string {
  const code = /^[A-Za-z]{3}$/.test(currency.trim())
    ? currency.trim().toUpperCase()
    : "PKR";
  return `${code} 1,099.00`;
}

export function StoreSettingsForm() {
  const dispatch = useAppDispatch();
  const { data, isLoading, isError, refetch } = useGetStoreProfileQuery();
  const [updateStoreProfile, { isLoading: isSaving }] =
    useUpdateStoreProfileMutation();
  const [form, setForm] = useState<StoreProfile>(fallbackProfile);

  useEffect(() => {
    if (data?.data) setForm(data.data);
  }, [data]);

  function setField<K extends keyof StoreProfile>(key: K, value: StoreProfile[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const result = await updateStoreProfile({
        ...form,
        currency: form.currency.trim().toUpperCase(),
        taxId: form.taxId.trim(),
      }).unwrap();
      dispatch(toast.success(result.message || "Store settings saved"));
    } catch {
      // The API interceptor already shows the error.
    }
  }

  const currencyOptions = ["PKR", "USD"];
  if (form.currency && !currencyOptions.includes(form.currency)) {
    currencyOptions.push(form.currency);
  }
  const timezoneOptions = timezones.includes(form.timezone)
    ? timezones
    : [form.timezone, ...timezones];

  return (
    <>
      <AdminPageHeader
        title="Settings"
        description="Store profile printed on invoices. Amounts use the currency you choose here."
      />
      <AdminPanel title="Store profile">
        {isLoading ? (
          <p className="text-sm text-slate-500">Loading store settings…</p>
        ) : (
          <form onSubmit={onSubmit}>
            {isError ? (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                <p>
                  Live store settings could not be loaded. The form shows the
                  National Electronics defaults. Save after the API is updated.
                </p>
                <button
                  type="button"
                  onClick={() => void refetch()}
                  className="font-semibold text-brand-800 hover:underline"
                >
                  Retry
                </button>
              </div>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-sm font-semibold text-brand-950">
                  Store name
                </span>
                <input
                  required
                  value={form.companyName}
                  onChange={(event) => setField("companyName", event.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-sm font-semibold text-brand-950">
                  Street address
                </span>
                <input
                  required
                  value={form.addressLine1}
                  onChange={(event) =>
                    setField("addressLine1", event.target.value)
                  }
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-brand-950">
                  City
                </span>
                <input
                  required
                  value={form.city}
                  onChange={(event) => setField("city", event.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-brand-950">
                  Country
                </span>
                <input
                  required
                  value={form.country}
                  onChange={(event) => setField("country", event.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-brand-950">
                  Support email
                </span>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(event) => setField("email", event.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-brand-950">
                  Phone
                </span>
                <input
                  required
                  value={form.phone}
                  onChange={(event) => setField("phone", event.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-brand-950">
                  Tax ID
                </span>
                <input
                  value={form.taxId}
                  onChange={(event) => setField("taxId", event.target.value)}
                  placeholder="Optional"
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-brand-950">
                  Currency
                </span>
                <select
                  value={form.currency}
                  onChange={(event) => setField("currency", event.target.value)}
                  className={inputClass}
                >
                  {currencyOptions.map((code) => (
                    <option key={code} value={code}>
                      {code === "PKR" ? "PKR (Rs.)" : code}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-brand-950">
                  Timezone
                </span>
                <select
                  value={form.timezone}
                  onChange={(event) => setField("timezone", event.target.value)}
                  className={inputClass}
                >
                  {timezoneOptions.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone === "Asia/Karachi" ? "Asia/Karachi (PKT)" : zone}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="mt-4 text-sm text-slate-500">
              Invoice amounts print as {previewMoney(form.currency)}. The header
              uses this name, address, email, and phone.
            </p>
            <div className="mt-6 flex justify-end">
              <AdminPrimaryButton
                type="submit"
                icon="settings"
                disabled={isSaving}
              >
                {isSaving ? "Saving…" : "Save changes"}
              </AdminPrimaryButton>
            </div>
          </form>
        )}
      </AdminPanel>
    </>
  );
}
