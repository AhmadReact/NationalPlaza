import { createApi } from "@reduxjs/toolkit/query/react";
import { baseQueryWithInterceptor } from "@/lib/store/baseQuery";

export type StoreProfile = {
  companyName: string;
  addressLine1: string;
  city: string;
  country: string;
  email: string;
  phone: string;
  taxId: string;
  currency: string;
  timezone: string;
};

export type StoreProfileResponse = {
  success: boolean;
  message: string;
  data: StoreProfile;
  errors: unknown;
  meta: unknown;
};

export const storeSettingsApi = createApi({
  reducerPath: "storeSettingsApi",
  baseQuery: baseQueryWithInterceptor,
  tagTypes: ["StoreProfile"],
  endpoints: (builder) => ({
    getStoreProfile: builder.query<StoreProfileResponse, void>({
      query: () => ({
        url: "/store-settings",
        method: "GET",
      }),
      extraOptions: { skipErrorToast: true },
      providesTags: [{ type: "StoreProfile", id: "CURRENT" }],
    }),
    updateStoreProfile: builder.mutation<StoreProfileResponse, StoreProfile>({
      query: (body) => ({
        url: "/store-settings",
        method: "PATCH",
        body,
      }),
      invalidatesTags: [{ type: "StoreProfile", id: "CURRENT" }],
    }),
  }),
});

export const { useGetStoreProfileQuery, useUpdateStoreProfileMutation } =
  storeSettingsApi;
